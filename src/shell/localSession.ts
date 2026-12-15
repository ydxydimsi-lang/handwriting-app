// ==========================================
// P1 本機殼 session：假登入（學生／管理員）＋大人專區角色視野
// 見 /workspace/game-design/p1-adult-wire.md §0／§7
// 登入只選學生／管理員；家長／OT／老師改於大人專區揀選（移除重疊）
// ==========================================
import { browserStore, type KeyValueStore } from '../saveData';
import { getOrCreateChildId } from '../childSettings';
import { generateUuid } from '../childSettings';

/** 登入殼可選身份 */
export type LoginRole = 'student' | 'admin';

/** 大人專區視野角色（含管理員） */
export type AdultRole = 'parent' | 'ot' | 'teacher' | 'admin';

/** 大人專區可揀（不含管理員；管理員登入後固定） */
export const ZONE_ADULT_ROLES: readonly Exclude<AdultRole, 'admin'>[] = [
  'parent',
  'ot',
  'teacher',
] as const;

export const LOGIN_ROLES: readonly LoginRole[] = ['student', 'admin'] as const;

/** @deprecated 舊登入四角色；保留供相容／測試權限 */
export const ADULT_ROLES: readonly AdultRole[] = ['parent', 'ot', 'teacher', 'admin'] as const;

export const LOGIN_ROLE_LABELS: Record<LoginRole, string> = {
  student: '學生',
  admin: '管理員',
};

export const LOGIN_ROLE_BLURBS: Record<LoginRole, string> = {
  student: '書寫練習與冒險',
  admin: '測試用・無限金幣・全解鎖',
};

export const ROLE_LABELS: Record<AdultRole, string> = {
  parent: '家長',
  ot: '職業治療師',
  teacher: '老師',
  admin: '管理員',
};

export const ROLE_BLURBS: Record<AdultRole, string> = {
  parent: '管理進度與設定',
  ot: '查看練習紀錄',
  teacher: '課堂練習模式',
  admin: '測試用・無限金幣・全解鎖',
};

/** 相容舊存檔的頭像代碼（學生不可再自選；僅作本機欄位） */
export const AVATAR_OPTIONS = ['🦦', '🐦', '🐰', '⭐', '🌟', '✏️'] as const;
export type AvatarId = (typeof AVATAR_OPTIONS)[number];
/** 固定預設頭像（學生無 emoji 選擇器） */
export const DEFAULT_AVATAR: AvatarId = '🦦';

export interface LocalChildProfile {
  childId: string;
  nickname: string;
  avatar: AvatarId;
}

export interface LocalSession {
  /** 已完成登入殼 */
  entered: boolean;
  /** 登入身份：學生｜管理員 */
  loginRole: LoginRole;
  /**
   * 大人專區視野。學生登入後預設未揀（null），於大人專區揀選後寫入；
   * 管理員固定為 admin。
   */
  adultRole: AdultRole | null;
  child: LocalChildProfile;
  /** 假裝置配對一次性碼 */
  pairingCode: string;
}

export const SESSION_KEY = 'hw-local-session';

const DEFAULT_NICK = '小朋友';

function makePairingCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = () => alphabet[Math.floor(Math.random() * alphabet.length)]!;
  return `${pick()}${pick()}${pick()}${pick()}-${pick()}${pick()}${pick()}${pick()}`;
}

export function defaultSession(store: KeyValueStore = browserStore()): LocalSession {
  const childId = getOrCreateChildId(store);
  return {
    entered: false,
    loginRole: 'student',
    adultRole: null,
    child: { childId, nickname: DEFAULT_NICK, avatar: DEFAULT_AVATAR },
    pairingCode: makePairingCode(),
  };
}

function isAdultRole(v: unknown): v is AdultRole {
  return v === 'parent' || v === 'ot' || v === 'teacher' || v === 'admin';
}

function isLoginRole(v: unknown): v is LoginRole {
  return v === 'student' || v === 'admin';
}

function isAvatar(v: unknown): v is AvatarId {
  return typeof v === 'string' && (AVATAR_OPTIONS as readonly string[]).includes(v);
}

/** 暱稱為 admin（不分大小寫）時視為管理員捷徑 */
export function nicknameRequestsAdmin(nickname: string): boolean {
  return nickname.trim().toLowerCase() === 'admin';
}

export function sanitizeSession(raw: unknown, store: KeyValueStore = browserStore()): LocalSession {
  const d = defaultSession(store);
  if (!raw || typeof raw !== 'object') return d;
  const o = raw as Record<string, unknown>;
  const childRaw = o.child && typeof o.child === 'object' ? (o.child as Record<string, unknown>) : {};
  const childId =
    typeof childRaw.childId === 'string' && childRaw.childId.trim()
      ? childRaw.childId.trim()
      : d.child.childId;
  const nickname =
    typeof childRaw.nickname === 'string' && childRaw.nickname.trim()
      ? childRaw.nickname.trim().slice(0, 12)
      : d.child.nickname;
  const avatar = isAvatar(childRaw.avatar) ? childRaw.avatar : d.child.avatar;

  // 相容舊存檔：只有 adultRole、無 loginRole
  let loginRole: LoginRole = d.loginRole;
  let adultRole: AdultRole | null = null;
  if (isLoginRole(o.loginRole)) {
    loginRole = o.loginRole;
    if (loginRole === 'admin') {
      adultRole = 'admin';
    } else if (o.adultRole === null) {
      adultRole = null;
    } else if (isAdultRole(o.adultRole) && o.adultRole !== 'admin') {
      adultRole = o.adultRole;
    } else {
      adultRole = null;
    }
  } else if (isAdultRole(o.adultRole)) {
    if (o.adultRole === 'admin') {
      loginRole = 'admin';
      adultRole = 'admin';
    } else {
      // 舊：登入即選家長／OT／老師 → 改為學生登入，保留區內視野
      loginRole = 'student';
      adultRole = o.adultRole;
    }
  }

  return {
    entered: o.entered === true,
    loginRole,
    adultRole,
    child: { childId, nickname, avatar },
    pairingCode:
      typeof o.pairingCode === 'string' && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(o.pairingCode)
        ? o.pairingCode
        : d.pairingCode,
  };
}

export function loadSession(store: KeyValueStore = browserStore()): LocalSession {
  try {
    const raw = store.getItem(SESSION_KEY);
    if (!raw) return defaultSession(store);
    return sanitizeSession(JSON.parse(raw) as unknown, store);
  } catch {
    return defaultSession(store);
  }
}

export function writeSession(session: LocalSession, store: KeyValueStore = browserStore()): boolean {
  try {
    store.setItem(SESSION_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function enterSession(
  partial: { loginRole: LoginRole; nickname: string; avatar?: AvatarId },
  store: KeyValueStore = browserStore(),
): LocalSession {
  const prev = loadSession(store);
  const nick = partial.nickname.trim().slice(0, 12);
  const loginRole: LoginRole = nicknameRequestsAdmin(nick) ? 'admin' : partial.loginRole;
  const next: LocalSession = {
    ...prev,
    entered: true,
    loginRole,
    adultRole: loginRole === 'admin' ? 'admin' : null,
    child: {
      childId: prev.child.childId || getOrCreateChildId(store),
      nickname: nick || (loginRole === 'admin' ? '管理員' : DEFAULT_NICK),
      avatar: partial.avatar ?? DEFAULT_AVATAR,
    },
    pairingCode: prev.pairingCode || makePairingCode(),
  };
  writeSession(next, store);
  return next;
}

/** 大人專區揀選家長／OT／老師後寫入（管理員不可改） */
/** 登入畫面選「家長」：沿用學生 session 模型，並寫入現有家長專區視野。不新增帳戶後端。 */
export function enterParentSession(
  partial: { nickname: string; avatar?: AvatarId } = { nickname: '' },
  store: KeyValueStore = browserStore(),
): LocalSession {
  enterSession({ loginRole: 'student', nickname: partial.nickname, avatar: partial.avatar }, store);
  return setAdultZoneRole('parent', store);
}

export function setAdultZoneRole(
  role: Exclude<AdultRole, 'admin'>,
  store: KeyValueStore = browserStore(),
): LocalSession {
  const prev = loadSession(store);
  if (prev.loginRole === 'admin') {
    const admin: LocalSession = { ...prev, adultRole: 'admin' };
    writeSession(admin, store);
    return admin;
  }
  const next: LocalSession = { ...prev, adultRole: role };
  writeSession(next, store);
  return next;
}

export function refreshPairingCode(store: KeyValueStore = browserStore()): LocalSession {
  const prev = loadSession(store);
  const next = { ...prev, pairingCode: makePairingCode() };
  writeSession(next, store);
  return next;
}

export function clearSessionEntered(store: KeyValueStore = browserStore()): LocalSession {
  const next = { ...loadSession(store), entered: false };
  writeSession(next, store);
  return next;
}

export function isAdmin(role: AdultRole | null | undefined): boolean {
  return role === 'admin';
}

export function sessionIsAdmin(session: LocalSession): boolean {
  return session.loginRole === 'admin' || session.adultRole === 'admin';
}

/** 角色視野：家長唔顯示三級評級；管理員同 OT／老師可見 */
export function canSeeTier(role: AdultRole): boolean {
  return role === 'ot' || role === 'teacher' || role === 'admin';
}

/** 老師 MVP 只讀（唔刪、唔改設定）；管理員可改 */
export function isReadOnlyAdult(role: AdultRole): boolean {
  return role === 'teacher';
}

export function canEditSettings(role: AdultRole): boolean {
  return role === 'ot' || role === 'parent' || role === 'admin';
}

/** 測試用：穩定假 UUID（唔經 crypto） */
export function newFakeChildId(): string {
  return generateUuid();
}
