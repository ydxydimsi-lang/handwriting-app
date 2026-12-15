// ==========================================
// RecordStore 記憶體版 (IndexedDB 用唔到 / 未開好 / 測試用)
// 跟 writing-record-interface.md §3：memoryRecordStore(max = 300)，舊嘅自動刪 (dropped + 1)
// ==========================================
import {
  DEFAULT_LIST_LIMIT,
  type RecordExport,
  type RecordOtResult,
  type RecordQuery,
  type RecordReview,
  type RecordStore,
  type StoredRecord,
  type Tombstone,
  type WritingRecord,
} from './types';
import { generateUuid } from '../childSettings';

export const MEMORY_STORE_MAX = 300;

/** 本機時間 + 時區，例如 2026-10-05T12:08:31.123+08:00 (toISOString 只出 Z) */
export function isoWithOffset(d: Date = new Date()): string {
  const pad = (n: number, w = 2) => String(Math.trunc(Math.abs(n))).padStart(w, '0');
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}` +
    `${sign}${pad(off / 60)}:${pad(off % 60)}`
  );
}

/** 一條 StoredRecord 合唔合 query (唔理 limit) */
export function matchesQuery(s: StoredRecord, q: RecordQuery): boolean {
  const r = s.record;
  const t = s.local.createdAtMs;
  if (r.childId !== q.childId) return false;
  if (q.from && t < q.from.getTime()) return false;
  if (q.to && t > q.to.getTime()) return false;
  if (q.beforeMs !== undefined && t >= q.beforeMs) return false;
  if (q.char !== undefined && r.char !== q.char) return false;
  if (q.mode !== undefined && r.mode !== q.mode) return false;
  if (q.difficulty !== undefined && r.difficulty !== q.difficulty) return false;
  return true;
}

/** 新 → 舊排序 + limit */
export function sortAndLimit(rows: StoredRecord[], q: RecordQuery): StoredRecord[] {
  return [...rows].sort((a, b) => b.local.createdAtMs - a.local.createdAtMs).slice(0, q.limit ?? DEFAULT_LIST_LIMIT);
}

export function newStoredRecord(rec: WritingRecord, syncState: 'local_only' | 'pending', nowMs: number = Date.now()): StoredRecord {
  const parsed = Date.parse(rec.createdAt);
  return { record: rec, local: { createdAtMs: Number.isNaN(parsed) ? nowMs : parsed, syncState, uploadTries: 0 } };
}

export const approxBytes = (v: unknown): number => {
  try {
    return JSON.stringify(v).length;
  } catch {
    return 0;
  }
};

export function memoryRecordStore(max: number = MEMORY_STORE_MAX): RecordStore {
  const records = new Map<string, StoredRecord>(); // 插入次序 = 舊 → 新
  const reviews = new Map<string, RecordReview>();
  const ot = new Map<string, RecordOtResult>();
  const tombstones = new Map<string, Tombstone>();
  let dropped = 0;

  const dropRecord = (id: string) => {
    records.delete(id);
    reviews.delete(id);
    ot.delete(id);
  };
  const tomb = (targetId: string, kind: Tombstone['kind']) => {
    const id = generateUuid();
    tombstones.set(id, { id, kind, targetId, deletedAt: isoWithOffset(), synced: false });
  };

  const store: RecordStore = {
    kind: 'memory',
    async add(rec, syncState) {
      if (records.has(rec.id)) return; // idempotent
      records.set(rec.id, newStoredRecord(rec, syncState));
      while (records.size > max) {
        const oldest = records.keys().next().value as string;
        dropRecord(oldest);
        dropped++;
      }
    },
    async get(id) {
      return records.get(id) ?? null;
    },
    async list(q) {
      return sortAndLimit([...records.values()].filter((s) => matchesQuery(s, q)), q);
    },
    async annotate(r) {
      const prev = reviews.get(r.recordId);
      const sr = records.get(r.recordId);
      const next: RecordReview = {
        ...r,
        rev: (prev?.rev ?? 0) + 1,
        syncState: sr && sr.local.syncState !== 'local_only' ? 'pending' : 'local_only',
      };
      reviews.set(r.recordId, next);
      return next;
    },
    async getReview(recordId) {
      return reviews.get(recordId) ?? null;
    },
    async listReviews(childId, from, to) {
      return [...reviews.values()].filter((v) => {
        if (v.childId !== childId) return false;
        const t = Date.parse(v.reviewedAt);
        return (!from || t >= from.getTime()) && (!to || t <= to.getTime());
      });
    },
    async setOtResult(r) {
      const next: RecordOtResult = { ...r, rev: (ot.get(r.recordId)?.rev ?? 0) + 1 };
      ot.set(r.recordId, next);
      return next;
    },
    async getOtResult(recordId) {
      return ot.get(recordId) ?? null;
    },
    async setSyncEligible(childId, eligible) {
      let n = 0;
      for (const s of records.values()) {
        if (s.record.childId !== childId) continue;
        if (eligible && s.local.syncState === 'local_only') {
          s.local.syncState = 'pending';
          n++;
        } else if (!eligible && s.local.syncState === 'pending') {
          s.local.syncState = 'local_only';
          n++;
        }
      }
      return n;
    },
    async pendingSync(lim) {
      const out: StoredRecord[] = [];
      let bytes = 0;
      for (const s of records.values()) {
        if (s.local.syncState !== 'pending') continue;
        const b = approxBytes(s.record);
        if (out.length >= lim.records || (out.length > 0 && bytes + b > lim.bytes)) break;
        out.push(s);
        bytes += b;
      }
      return {
        records: out,
        reviews: [...reviews.values()].filter((v) => v.syncState === 'pending'),
        tombstones: [...tombstones.values()].filter((t) => !t.synced),
      };
    },
    async markSynced(ack, at) {
      for (const id of ack.records ?? []) {
        const s = records.get(id);
        if (s) {
          s.local.syncState = 'synced';
          s.local.syncedAt = at;
        }
      }
      for (const id of ack.rejected ?? []) {
        const s = records.get(id);
        if (s) s.local.syncState = 'rejected';
      }
      for (const a of ack.reviews ?? []) {
        const v = reviews.get(a.recordId);
        if (v && v.rev === a.rev) v.syncState = 'synced';
      }
      for (const id of ack.tombstones ?? []) tombstones.delete(id);
    },
    async deleteRecords(ids, opts) {
      let n = 0;
      for (const id of ids) {
        if (!records.has(id)) continue;
        const wasUploaded = records.get(id)!.local.syncState !== 'local_only';
        dropRecord(id);
        n++;
        if (opts.propagate && wasUploaded) tomb(id, 'record');
      }
      return n;
    },
    async deleteByChild(childId, opts) {
      const ids = [...records.values()].filter((s) => s.record.childId === childId).map((s) => s.record.id);
      for (const id of ids) dropRecord(id);
      for (const [k, v] of reviews) if (v.childId === childId) reviews.delete(k);
      for (const [k, v] of ot) if (v.childId === childId) ot.delete(k);
      if (opts.propagate) tomb(childId, 'child');
      return ids.length;
    },
    async purgeOlderThan(cutoff, opts) {
      const ids = [...records.values()]
        .filter((s) => s.local.createdAtMs < cutoff.getTime() && (!opts?.onlySynced || s.local.syncState === 'synced'))
        .map((s) => s.record.id);
      for (const id of ids) dropRecord(id);
      return ids.length;
    },
    async usage() {
      let b = 0;
      for (const s of records.values()) b += approxBytes(s);
      return { records: records.size, approxBytes: b, persisted: false, dropped };
    },
    async export(q): Promise<RecordExport> {
      const rows = [...records.values()].filter((s) => matchesQuery(s, q)).sort((a, b) => a.local.createdAtMs - b.local.createdAtMs);
      const ids = new Set(rows.map((s) => s.record.id));
      return {
        format: 'hw-records',
        schemaVersion: 1,
        exportedAt: isoWithOffset(),
        records: rows.map((s) => s.record),
        reviews: [...reviews.values()].filter((v) => ids.has(v.recordId)),
        otResults: [...ot.values()].filter((v) => ids.has(v.recordId)),
      };
    },
  };
  return store;
}
