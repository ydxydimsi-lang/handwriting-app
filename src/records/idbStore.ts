// ==========================================
// RecordStore over IndexedDB (DB `hw-records` v1，writing-record-interface.md §3.1–3.3)
//   records    keyPath record.id   index child_time [childId, createdAtMs] / child_char_time [childId, char, createdAtMs] / sync
//   reviews    keyPath recordId    index child / sync
//   tombstones keyPath id          index synced
//   meta       out-of-line key     droppedCount / lastPurgeAt / childServerIds
//   otResults  keyPath recordId    index child   ← 偏差：OT 檢查結果標註 (見 writing-log-schema.md)
// openRecordStore() 一定即刻回傳；DB 閒置時先開，未開好之前 add() 入記憶體 queue (最多 50 條，
// 爆咗丟最舊 + dropped)；開唔到 → memoryRecordStore()。QuotaExceededError：清理一次再試一次，
// 仍然失敗 → 丟咗佢，droppedCount + 1。所有錯誤都唔會拋去小朋友畫面。
// ==========================================
import {
  DEFAULT_LIST_LIMIT,
  LOCAL_KEEP_SYNCED_DAYS,
  LOCAL_RETENTION_DAYS,
  type RecordExport,
  type RecordOtResult,
  type RecordReview,
  type RecordStore,
  type StoredRecord,
  type Tombstone,
  type WritingRecord,
} from './types';
import { approxBytes, isoWithOffset, matchesQuery, memoryRecordStore, MEMORY_STORE_MAX, newStoredRecord } from './memoryStore';
import { generateUuid } from '../childSettings';

export const IDB_NAME = 'hw-records';
export const IDB_VERSION = 1;
export const PRE_OPEN_QUEUE_MAX = 50;
/** 每個 transaction 最多刪幾多條 (§3.2) */
export const DELETE_CHUNK = 200;
const DAY_MS = 86_400_000;

const S = { records: 'records', reviews: 'reviews', tombstones: 'tombstones', meta: 'meta', ot: 'otResults' } as const;

// ---------- 細 helper ----------
function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new DOMException('aborted', 'AbortError'));
    tx.onerror = () => reject(tx.error);
  });
}
export const isQuotaError = (e: unknown): boolean =>
  typeof e === 'object' && e !== null && ((e as { name?: string }).name === 'QuotaExceededError' || (e as { code?: number }).code === 22);

export function openIdb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let r: IDBOpenDBRequest;
    try {
      r = factory.open(IDB_NAME, IDB_VERSION);
    } catch (e) {
      reject(e);
      return;
    }
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains(S.records)) {
        const s = db.createObjectStore(S.records, { keyPath: 'record.id' });
        s.createIndex('child_time', ['record.childId', 'local.createdAtMs']);
        s.createIndex('child_char_time', ['record.childId', 'record.char', 'local.createdAtMs']);
        s.createIndex('sync', 'local.syncState');
      }
      if (!db.objectStoreNames.contains(S.reviews)) {
        const s = db.createObjectStore(S.reviews, { keyPath: 'recordId' });
        s.createIndex('child', 'childId');
        s.createIndex('sync', 'syncState');
      }
      if (!db.objectStoreNames.contains(S.tombstones)) db.createObjectStore(S.tombstones, { keyPath: 'id' }).createIndex('synced', 'synced');
      if (!db.objectStoreNames.contains(S.meta)) db.createObjectStore(S.meta);
      if (!db.objectStoreNames.contains(S.ot)) db.createObjectStore(S.ot, { keyPath: 'recordId' }).createIndex('child', 'childId');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new DOMException('blocked', 'AbortError'));
  });
}

export interface IdbStoreOptions {
  /** navigator.storage (quota / persisted)；測試可以唔畀 */
  storage?: { estimate?: () => Promise<{ quota?: number; usage?: number }>; persisted?: () => Promise<boolean> } | null;
  now?: () => number;
}

export function idbRecordStore(db: IDBDatabase, opts: IdbStoreOptions = {}): RecordStore & { housekeep(force?: boolean): Promise<number> } {
  const now = opts.now ?? (() => Date.now());
  const storage = opts.storage === undefined ? (typeof navigator !== 'undefined' ? navigator.storage : null) : opts.storage;

  const getMeta = async <T>(key: string, fallback: T): Promise<T> => {
    const v = await req(db.transaction(S.meta).objectStore(S.meta).get(key));
    return (v as T | undefined) ?? fallback;
  };
  const setMeta = async (key: string, value: unknown) => {
    const tx = db.transaction(S.meta, 'readwrite');
    tx.objectStore(S.meta).put(value, key);
    await done(tx);
  };
  const bumpDropped = async (n = 1) => {
    try {
      await setMeta('droppedCount', (await getMeta('droppedCount', 0)) + n);
    } catch {
      /* 連 meta 都寫唔到：算 */
    }
  };

  /** 按 id 刪 (連 review / OT 標註)，每個 tx 最多 DELETE_CHUNK 條；propagate → 已上載嘅留 tombstone */
  const deleteIds = async (ids: string[], propagate: boolean): Promise<number> => {
    let n = 0;
    for (let i = 0; i < ids.length; i += DELETE_CHUNK) {
      const chunk = ids.slice(i, i + DELETE_CHUNK);
      const tx = db.transaction([S.records, S.reviews, S.ot, S.tombstones], 'readwrite');
      const rs = tx.objectStore(S.records);
      for (const id of chunk) {
        const g = rs.get(id);
        g.onsuccess = () => {
          const sr = g.result as StoredRecord | undefined;
          if (!sr) return;
          n++;
          rs.delete(id);
          tx.objectStore(S.reviews).delete(id);
          tx.objectStore(S.ot).delete(id);
          if (propagate && sr.local.syncState !== 'local_only') {
            const t: Tombstone = { id: generateUuid(), kind: 'record', targetId: id, deletedAt: isoWithOffset(), synced: false };
            tx.objectStore(S.tombstones).put(t);
          }
        };
      }
      await done(tx);
    }
    return n;
  };

  const allRecords = async (): Promise<StoredRecord[]> => (await req(db.transaction(S.records).objectStore(S.records).getAll())) as StoredRecord[];
  const childRange = (childId: string, lo = -Infinity, hi = Infinity) => IDBKeyRange.bound([childId, lo], [childId, hi]);

  const purge = async (cutoffMs: number, onlySynced: boolean): Promise<number> => {
    const ids = (await allRecords())
      .filter((s) => s.local.createdAtMs < cutoffMs && (!onlySynced || s.local.syncState === 'synced'))
      .map((s) => s.record.id);
    return deleteIds(ids, false);
  };

  /** §3.3：已上載 > 60 日、local_only > 365 日；每日最多一次 (force = 唔理) */
  const housekeep = async (force = false): Promise<number> => {
    const t = now();
    if (!force && t - (await getMeta('lastPurgeAt', 0)) < DAY_MS) return 0;
    const n = (await purge(t - LOCAL_KEEP_SYNCED_DAYS * DAY_MS, true)) + (await purge(t - LOCAL_RETENTION_DAYS * DAY_MS, false));
    await setMeta('lastPurgeAt', t);
    return n;
  };

  /** 空間唔夠：先做日常清理，再刪最舊 DELETE_CHUNK 條已上載 */
  const purgeForQuota = async (): Promise<void> => {
    try {
      await housekeep(true);
      const synced = (await allRecords()).filter((s) => s.local.syncState === 'synced').sort((a, b) => a.local.createdAtMs - b.local.createdAtMs);
      await deleteIds(synced.slice(0, DELETE_CHUNK).map((s) => s.record.id), false);
    } catch {
      /* 清理失敗都照試多次 */
    }
  };

  const putRecord = async (sr: StoredRecord): Promise<void> => {
    const tx = db.transaction(S.records, 'readwrite');
    const r = tx.objectStore(S.records).add(sr);
    r.onerror = (ev) => {
      if (r.error?.name === 'ConstraintError') {
        ev.preventDefault(); // 同一個 id 已經有 → 唔做嘢 (idempotent)
        ev.stopPropagation();
      }
    };
    await done(tx);
  };

  const store: RecordStore & { housekeep(force?: boolean): Promise<number> } = {
    kind: 'indexeddb',
    housekeep,
    async add(rec, syncState) {
      const sr = newStoredRecord(rec, syncState, now());
      try {
        await putRecord(sr);
      } catch (e) {
        if (!isQuotaError(e)) throw e;
        await purgeForQuota();
        try {
          await putRecord(sr);
        } catch {
          await bumpDropped();
        }
      }
    },
    async get(id) {
      return ((await req(db.transaction(S.records).objectStore(S.records).get(id))) as StoredRecord | undefined) ?? null;
    },
    async list(q) {
      const limit = q.limit ?? DEFAULT_LIST_LIMIT;
      let hi = q.to ? q.to.getTime() : Infinity;
      if (q.beforeMs !== undefined) hi = Math.min(hi, q.beforeMs - 0.001);
      const lo = q.from ? q.from.getTime() : -Infinity;
      if (hi < lo) return [];
      const tx = db.transaction(S.records);
      const src = tx.objectStore(S.records);
      const range =
        q.char !== undefined
          ? IDBKeyRange.bound([q.childId, q.char, lo], [q.childId, q.char, hi])
          : childRange(q.childId, lo, hi);
      const index = src.index(q.char !== undefined ? 'child_char_time' : 'child_time');
      const out: StoredRecord[] = [];
      await new Promise<void>((resolve, reject) => {
        const c = index.openCursor(range, 'prev');
        c.onerror = () => reject(c.error);
        c.onsuccess = () => {
          const cur = c.result;
          if (!cur) return resolve();
          const sr = cur.value as StoredRecord;
          if (matchesQuery(sr, q)) out.push(sr);
          if (out.length >= limit) return resolve();
          cur.continue();
        };
      });
      return out;
    },
    async annotate(r) {
      const tx = db.transaction([S.reviews, S.records], 'readwrite');
      const prev = (await req(tx.objectStore(S.reviews).get(r.recordId))) as RecordReview | undefined;
      const sr = (await req(tx.objectStore(S.records).get(r.recordId))) as StoredRecord | undefined;
      const next: RecordReview = { ...r, rev: (prev?.rev ?? 0) + 1, syncState: sr && sr.local.syncState !== 'local_only' ? 'pending' : 'local_only' };
      tx.objectStore(S.reviews).put(next);
      await done(tx);
      return next;
    },
    async getReview(recordId) {
      return ((await req(db.transaction(S.reviews).objectStore(S.reviews).get(recordId))) as RecordReview | undefined) ?? null;
    },
    async listReviews(childId, from, to) {
      const all = (await req(db.transaction(S.reviews).objectStore(S.reviews).index('child').getAll(childId))) as RecordReview[];
      return all.filter((v) => {
        const t = Date.parse(v.reviewedAt);
        return (!from || t >= from.getTime()) && (!to || t <= to.getTime());
      });
    },
    async setOtResult(r) {
      const tx = db.transaction(S.ot, 'readwrite');
      const prev = (await req(tx.objectStore(S.ot).get(r.recordId))) as RecordOtResult | undefined;
      const next: RecordOtResult = { ...r, rev: (prev?.rev ?? 0) + 1 };
      tx.objectStore(S.ot).put(next);
      await done(tx);
      return next;
    },
    async getOtResult(recordId) {
      return ((await req(db.transaction(S.ot).objectStore(S.ot).get(recordId))) as RecordOtResult | undefined) ?? null;
    },
    async setSyncEligible(childId, eligible) {
      const from = eligible ? 'local_only' : 'pending';
      const to = eligible ? 'pending' : 'local_only';
      const tx = db.transaction(S.records, 'readwrite');
      let n = 0;
      await new Promise<void>((resolve, reject) => {
        const c = tx.objectStore(S.records).index('child_time').openCursor(childRange(childId));
        c.onerror = () => reject(c.error);
        c.onsuccess = () => {
          const cur = c.result;
          if (!cur) return resolve();
          const sr = cur.value as StoredRecord;
          if (sr.local.syncState === from) {
            sr.local.syncState = to;
            cur.update(sr);
            n++;
          }
          cur.continue();
        };
      });
      await done(tx);
      return n;
    },
    async pendingSync(lim) {
      const tx = db.transaction([S.records, S.reviews, S.tombstones]);
      const pending = (await req(tx.objectStore(S.records).index('sync').getAll('pending'))) as StoredRecord[];
      pending.sort((a, b) => a.local.createdAtMs - b.local.createdAtMs);
      const out: StoredRecord[] = [];
      let bytes = 0;
      for (const s of pending) {
        const b = approxBytes(s.record);
        if (out.length >= lim.records || (out.length > 0 && bytes + b > lim.bytes)) break;
        out.push(s);
        bytes += b;
      }
      const reviews = (await req(tx.objectStore(S.reviews).index('sync').getAll('pending'))) as RecordReview[];
      const tombs = ((await req(tx.objectStore(S.tombstones).getAll())) as Tombstone[]).filter((t) => !t.synced);
      return { records: out, reviews, tombstones: tombs };
    },
    async markSynced(ack, at) {
      const tx = db.transaction([S.records, S.reviews, S.tombstones], 'readwrite');
      const rs = tx.objectStore(S.records);
      const upd = (id: string, f: (s: StoredRecord) => void) => {
        const g = rs.get(id);
        g.onsuccess = () => {
          const s = g.result as StoredRecord | undefined;
          if (!s) return;
          f(s);
          rs.put(s);
        };
      };
      for (const id of ack.records ?? [])
        upd(id, (s) => {
          s.local.syncState = 'synced';
          s.local.syncedAt = at;
        });
      for (const id of ack.rejected ?? []) upd(id, (s) => (s.local.syncState = 'rejected'));
      const rv = tx.objectStore(S.reviews);
      for (const a of ack.reviews ?? []) {
        const g = rv.get(a.recordId);
        g.onsuccess = () => {
          const v = g.result as RecordReview | undefined;
          if (v && v.rev === a.rev) rv.put({ ...v, syncState: 'synced' });
        };
      }
      for (const id of ack.tombstones ?? []) tx.objectStore(S.tombstones).delete(id);
      await done(tx);
    },
    async deleteRecords(ids, o) {
      return deleteIds(ids, o.propagate);
    },
    async deleteByChild(childId, o) {
      const keys = (await req(db.transaction(S.records).objectStore(S.records).index('child_time').getAllKeys(childRange(childId)))) as string[];
      const n = await deleteIds(keys, false);
      const tx = db.transaction([S.reviews, S.ot, S.tombstones], 'readwrite');
      for (const name of [S.reviews, S.ot] as const) {
        const st = tx.objectStore(name);
        const g = st.index('child').getAllKeys(childId);
        g.onsuccess = () => {
          for (const k of g.result) st.delete(k);
        };
      }
      if (o.propagate) {
        const t: Tombstone = { id: generateUuid(), kind: 'child', targetId: childId, deletedAt: isoWithOffset(), synced: false };
        tx.objectStore(S.tombstones).put(t);
      }
      await done(tx);
      return n;
    },
    async purgeOlderThan(cutoff, o) {
      return purge(cutoff.getTime(), !!o?.onlySynced);
    },
    async usage() {
      const all = await allRecords();
      let est: { quota?: number } = {};
      let persisted = false;
      try {
        if (storage?.estimate) est = await storage.estimate();
        if (storage?.persisted) persisted = await storage.persisted();
      } catch {
        /* ignore */
      }
      return {
        records: all.length,
        approxBytes: all.reduce((a, s) => a + approxBytes(s), 0),
        quota: est.quota,
        persisted,
        dropped: await getMeta('droppedCount', 0),
      };
    },
    async export(q): Promise<RecordExport> {
      const rows = (await allRecords()).filter((s) => matchesQuery(s, q)).sort((a, b) => a.local.createdAtMs - b.local.createdAtMs);
      const ids = new Set(rows.map((s) => s.record.id));
      const tx = db.transaction([S.reviews, S.ot]);
      const reviews = ((await req(tx.objectStore(S.reviews).getAll())) as RecordReview[]).filter((v) => ids.has(v.recordId));
      const otResults = ((await req(tx.objectStore(S.ot).getAll())) as RecordOtResult[]).filter((v) => ids.has(v.recordId));
      return { format: 'hw-records', schemaVersion: 1, exportedAt: isoWithOffset(), records: rows.map((s) => s.record), reviews, otResults };
    },
  };
  return store;
}

// ---------- openRecordStore：即刻回傳，閒置先開 DB ----------
export interface OpenRecordStoreOptions {
  /** null = 冇 IndexedDB (直接用記憶體)；預設 globalThis.indexedDB */
  factory?: IDBFactory | null;
  /** 幾時開 DB；預設 requestIdleCallback (timeout 2s) → setTimeout 0 */
  defer?: (fn: () => void) => void;
  memoryMax?: number;
  idb?: IdbStoreOptions;
}

export type LazyRecordStore = RecordStore & {
  /** 等 DB 開好 (或者退返記憶體)；queue 已經寫入 */
  ready(): Promise<RecordStore>;
};

function defaultDefer(fn: () => void): void {
  const g = globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (typeof g.requestIdleCallback === 'function') g.requestIdleCallback(fn, { timeout: 2000 });
  else setTimeout(fn, 0);
}

/** 讀 window.indexedDB；SecurityError / 封鎖 cookie 等 → null（退返記憶體） */
export function safeIndexedDB(): IDBFactory | null {
  try {
    return (globalThis as { indexedDB?: IDBFactory }).indexedDB ?? null;
  } catch {
    return null;
  }
}

export function openRecordStore(opts: OpenRecordStoreOptions = {}): LazyRecordStore {
  const factory = opts.factory !== undefined ? opts.factory : safeIndexedDB();
  const memMax = opts.memoryMax ?? MEMORY_STORE_MAX;
  let inner: RecordStore | null = null;
  let opening: Promise<RecordStore> | null = null;
  const queue: { rec: WritingRecord; state: 'local_only' | 'pending' }[] = [];
  let queueDropped = 0;

  const ready = (): Promise<RecordStore> => {
    if (!opening) {
      const tryIdb = async (): Promise<RecordStore> => {
        if (!factory) throw new Error('no indexedDB');
        const s = idbRecordStore(await openIdb(factory), opts.idb);
        void s.housekeep().catch(() => {});
        return s;
      };
      opening = tryIdb()
        .catch(() => memoryRecordStore(memMax))
        .then(async (s) => {
          inner = s;
          while (queue.length) {
            const q = queue.shift()!;
            await s.add(q.rec, q.state).catch(() => {});
          }
          return s;
        });
    }
    return opening;
  };

  (opts.defer ?? defaultDefer)(() => void ready());

  const via =
    <K extends keyof RecordStore>(k: K) =>
    async (...args: unknown[]) => {
      const s = await ready();
      return (s[k] as (...a: unknown[]) => unknown)(...args);
    };

  const lazy = {
    get kind() {
      return inner?.kind ?? (factory ? 'indexeddb' : 'memory');
    },
    ready,
    add(rec: WritingRecord, state: 'local_only' | 'pending'): Promise<void> {
      if (inner) return inner.add(rec, state);
      queue.push({ rec, state });
      while (queue.length > PRE_OPEN_QUEUE_MAX) {
        queue.shift();
        queueDropped++;
      }
      return Promise.resolve();
    },
    get: via('get'),
    list: via('list'),
    annotate: via('annotate'),
    getReview: via('getReview'),
    listReviews: via('listReviews'),
    setOtResult: via('setOtResult'),
    getOtResult: via('getOtResult'),
    setSyncEligible: via('setSyncEligible'),
    pendingSync: via('pendingSync'),
    markSynced: via('markSynced'),
    deleteRecords: via('deleteRecords'),
    deleteByChild: via('deleteByChild'),
    purgeOlderThan: via('purgeOlderThan'),
    async usage() {
      const u = await (await ready()).usage();
      return { ...u, dropped: u.dropped + queueDropped };
    },
    export: via('export'),
  } as LazyRecordStore;
  return lazy;
}

/** 測試用：直接清 DB */
export function deleteIdb(factory: IDBFactory): Promise<void> {
  return new Promise((resolve) => {
    const r = factory.deleteDatabase(IDB_NAME);
    r.onsuccess = r.onerror = r.onblocked = () => resolve();
  });
}

