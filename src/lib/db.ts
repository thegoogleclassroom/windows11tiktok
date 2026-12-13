import { collection, doc, getDocs, getDocsFromServer, setDoc, updateDoc, writeBatch, arrayUnion, arrayRemove, getDoc, getDocFromServer, onSnapshot, deleteDoc, deleteField, increment, query, where, orderBy, limit, disableNetwork, enableNetwork } from 'firebase/firestore';
import { db, auth, firebaseRestConfig } from './firebase';
export { db, doc, updateDoc, getDoc };
import { User, Video, Message, AppNotification, Report, Appeal, AuditLog, Comment, Story, FAQCategory, FAQPost, ForumEditRequest, GroupChat, UserStatus, GameData, WatchParty, Announcement, Call, VerificationRequest, AppSuggestion, SneakPeek, CentralProRequest, LiveStream, LiveRtcSignal } from '../types';
import { toFirestoreValue, toFirestoreFields, fromFirestoreFields, sendUpdateLogToGoogleChatHook, GoogleSpaceChangeEntry } from './utils';

export const submitSuggestion = async (suggestion: AppSuggestion) => {
  try {
    const docRef = doc(db, 'app_suggestions', suggestion.id);
    await setDoc(docRef, suggestion);
  } catch (err) {
    console.error("Error submitting suggestion:", err);
  }
};

export const getSuggestions = () => fetchCollection<AppSuggestion>('app_suggestions');

export const subscribeToSuggestions = (callback: (suggestions: AppSuggestion[]) => void) => {
  return onSnapshot(collection(db, 'app_suggestions'), (snapshot) => {
    callback(snapshot.docs.map(doc => doc.data() as AppSuggestion));
  }, (err) => {
    if (!isQuotaError(err)) {
      console.warn("Suggestions subscription permission denied or error:", err);
    }
  });
};

export const getAnnouncements = () => fetchCollection<Announcement>('announcements');

const deepClean = (obj: any): any => {
  if (obj === null || obj === undefined) return null;
  try {
    return JSON.parse(JSON.stringify(obj, (key, value) => {
      if (value === undefined) return null;
      if (value instanceof Blob || value instanceof File || typeof value === 'function') return undefined;
      return value;
    }));
  } catch (e) {
    return {};
  }
};

export const saveAnnouncement = async (announcement: Announcement) => {
  try {
    const cleanedData = deepClean(announcement);
    const docRef = doc(db, 'announcements', announcement.id);
    await setDoc(docRef, cleanedData);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `announcements/${announcement.id}`);
  }
};

export const deleteAnnouncement = async (id: string) => {
  try {
    const docRef = doc(db, 'announcements', id);
    await deleteDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
  }
};

export const voteInPoll = async (announcementId: string, userId: string, optionIndex: number) => {
  try {
    const ref = doc(db, 'announcements', announcementId);
    await updateDoc(ref, {
      [`pollVotes.${userId}`]: optionIndex
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `announcements/${announcementId}`);
  }
};

export const submitVerificationRequest = async (request: VerificationRequest) => {
  try {
    const cleanedData = deepClean(request);
    const docRef = doc(db, 'verification_requests', request.id);
    await setDoc(docRef, cleanedData);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `verification_requests/${request.id}`);
  }
};

export const getVerificationRequests = () => fetchCollection<VerificationRequest>('verification_requests');

export const subscribeToVerificationRequests = (callback: (requests: VerificationRequest[]) => void) => {
  return onSnapshot(collection(db, 'verification_requests'), (snapshot) => {
    callback(snapshot.docs.map(doc => doc.data() as VerificationRequest));
  }, (err) => {
    if (!handleWriteQuotaError(err)) {
      console.warn("Verification requests subscription permission denied or error:", err);
    }
  });
};

export const voteOnVerificationRequest = async (requestId: string, adminId: string, vote: 'approve' | 'reject') => {
  try {
    const ref = doc(db, 'verification_requests', requestId);
    await updateDoc(ref, {
      [`votes.${adminId}`]: vote
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `verification_requests/${requestId}`);
  }
};

export const updateVerificationRequestStatus = async (requestId: string, status: 'approved' | 'rejected' | 'pending') => {
  try {
    const ref = doc(db, 'verification_requests', requestId);
    await updateDoc(ref, { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `verification_requests/${requestId}`);
  }
};

export const updateUserVerificationStatus = async (userId: string, isVerified: boolean) => {
  try {
    const ref = doc(db, 'users', userId);
    await updateDoc(ref, { isVerified });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${userId}`);
  }
};

export const updateUserGhostMode = async (userId: string, isGhostMode: boolean) => {
  try {
    const ref = doc(db, 'users', userId);
    await updateDoc(ref, { isGhostMode });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${userId}`);
  }
};

export const subscribeToAnnouncements = (callback: (announcements: Announcement[]) => void) => {
  if (isReadQuotaBlocked()) {
    callback(getCachedCollection<Announcement>('announcements'));
    return () => {};
  }
  return onSnapshot(collection(db, 'announcements'), (snapshot) => {
    const announcements = snapshot.docs.map(doc => doc.data() as Announcement);
    setCachedCollection('announcements', announcements, true);
    callback(announcements);
  }, (err) => {
    handleWriteQuotaError(err, 'read');
    callback(getCachedCollection<Announcement>('announcements'));
  });
};

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const initDb = async () => {};

// Track last known serialized docs per collection so saveCollection only writes changed/new items
const lastSyncedDocs = new Map<string, Map<string, string>>();
const readCache = new Map<string, { data: any[]; fetchedAt: number }>();
const inflightFetches = new Map<string, Promise<any[]>>();
const scopedFetchTimestamps = new Map<string, number>();

const READ_QUOTA_KEY = 'ct_read_quota_until';
const WRITE_QUOTA_KEY = 'ct_write_quota_until';
const getStoredTimestamp = (key: string): number => {
  try {
    const val = Number(localStorage.getItem(key) || '0');
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
};
const setStoredTimestamp = (key: string, val: number) => {
  try {
    localStorage.setItem(key, String(val));
  } catch {}
};

let readQuotaBlockedUntil = getStoredTimestamp(READ_QUOTA_KEY);
let writeQuotaBlockedUntil = getStoredTimestamp(WRITE_QUOTA_KEY);
let consecutiveReadQuotaHits = 0;

const isBrowserOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

if (typeof window !== 'undefined') {
  if (isBrowserOffline()) {
    void disableNetwork(db).catch(() => {});
  }
  window.addEventListener('offline', () => {
    void disableNetwork(db).catch(() => {});
  });
  window.addEventListener('online', () => {
    // Switching networks (e.g. school WiFi -> home WiFi) should retry Firestore cleanly
    readQuotaBlockedUntil = 0;
    writeQuotaBlockedUntil = 0;
    consecutiveReadQuotaHits = 0;
    try {
      localStorage.removeItem(READ_QUOTA_KEY);
      localStorage.removeItem(WRITE_QUOTA_KEY);
    } catch {}
    void enableNetwork(db).catch(() => {});
  });
}

const COLLECTION_TTL_MS: Record<string, number> = {
  users: 10 * 60_000,
  videos: 10 * 60_000,
  stories: 5 * 60_000,
  announcements: 15 * 60_000,
  faq_categories: 15 * 60_000,
  faq_posts: 10 * 60_000,
  sneak_peeks: 10 * 60_000,
  app_suggestions: 10 * 60_000,
  centralpro_requests: 10 * 60_000,
  reports: 5 * 60_000,
  appeals: 5 * 60_000,
  audit_logs: 5 * 60_000,
  messages: 5 * 60_000,
  notifications: 5 * 60_000,
  group_chats: 5 * 60_000,
  user_statuses: 5 * 60_000,
};

const getCollectionTtl = (collName: string) => COLLECTION_TTL_MS[collName] ?? 120_000;

export const isReadQuotaBlocked = () => {
  if (Date.now() < readQuotaBlockedUntil) return true;
  const stored = getStoredTimestamp(READ_QUOTA_KEY);
  if (stored > readQuotaBlockedUntil) readQuotaBlockedUntil = stored;
  return Date.now() < readQuotaBlockedUntil;
};
export const isWriteQuotaBlocked = () => {
  if (Date.now() < writeQuotaBlockedUntil) return true;
  const stored = getStoredTimestamp(WRITE_QUOTA_KEY);
  if (stored > writeQuotaBlockedUntil) writeQuotaBlockedUntil = stored;
  return Date.now() < writeQuotaBlockedUntil;
};
export const isQuotaBlocked = () => isReadQuotaBlocked() || isWriteQuotaBlocked();

export const isQuotaError = (err: any): boolean => {
  const code = err?.code || '';
  const msg = (err?.message || String(err || '')).toLowerCase();
  return code === 'resource-exhausted' || msg.includes('resource-exhausted') || msg.includes('quota exceeded') || msg.includes('quota limit');
};

export const handleWriteQuotaError = (err: any, operationKind: 'read' | 'write' | 'auto' = 'auto') => {
  if (isQuotaError(err)) {
    const msg = (err?.message || String(err || '')).toLowerCase();
    const isExplicitRead = msg.includes('read units') || msg.includes('read ops');
    const isExplicitWrite = msg.includes('write units') || msg.includes('write ops');

    const blockRead =
      isExplicitRead ||
      (operationKind === 'read' && !isExplicitWrite) ||
      (operationKind === 'auto' && !isExplicitWrite);
    const blockWrite =
      isExplicitWrite ||
      (operationKind === 'write' && !isExplicitRead) ||
      (operationKind === 'auto' && !isExplicitRead);

    if (blockRead) {
      consecutiveReadQuotaHits = Math.min(consecutiveReadQuotaHits + 1, 3);
      const backoffMs = consecutiveReadQuotaHits === 1 ? 60_000 : consecutiveReadQuotaHits === 2 ? 2 * 60_000 : 4 * 60_000;
      readQuotaBlockedUntil = Math.max(readQuotaBlockedUntil, Date.now() + backoffMs);
      setStoredTimestamp(READ_QUOTA_KEY, readQuotaBlockedUntil);
    }
    if (blockWrite) {
      writeQuotaBlockedUntil = Math.max(writeQuotaBlockedUntil, Date.now() + 2 * 60_000);
      setStoredTimestamp(WRITE_QUOTA_KEY, writeQuotaBlockedUntil);
    }

    return true;
  }
  return false;
};

const withTimeout = <T,>(promise: Promise<T>, ms = 8000): Promise<T> => {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Firestore request timed out after ${ms}ms`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
};

const getRestBaseUrl = () => {
  const { projectId, databaseId } = firebaseRestConfig;
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents`;
};

const appendRestKey = (url: string) => {
  const key = firebaseRestConfig.apiKey;
  if (!key) return url;
  return `${url}${url.includes('?') ? '&' : '?'}key=${encodeURIComponent(key)}`;
};

const restFetchWithRetry = async (url: string, init: RequestInit = {}, attempts = 2): Promise<Response> => {
  if (isBrowserOffline()) {
    throw new Error('Browser offline');
  }
  let idToken = '';
  try {
    if (auth?.currentUser?.getIdToken) {
      idToken = await auth.currentUser.getIdToken();
    }
  } catch {}

  let lastErr: any;
  for (let i = 0; i < attempts; i++) {
    if (isBrowserOffline()) {
      throw new Error('Browser offline');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const headers = new Headers(init.headers || {});
      if (idToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${idToken}`);
      }
      const res = await fetch(appendRestKey(url), {
        ...init,
        headers,
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timer);
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (i + 1 < attempts) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  throw lastErr || new Error('Firestore REST request failed');
};

const restGetDoc = async <T>(collName: string, docId: string): Promise<T | null> => {
  const url = `${getRestBaseUrl()}/${encodeURIComponent(collName)}/${encodeURIComponent(docId)}`;
  const res = await restFetchWithRetry(url, { method: 'GET' });
  if (res.status === 404) return null;
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    if (res.status === 429) handleWriteQuotaError({ code: 'resource-exhausted', message: txt }, 'read');
    throw new Error(`REST GET ${collName}/${docId} failed (${res.status})`);
  }
  const body = await res.json();
  if (!body?.fields) return null;
  return fromFirestoreFields<T>(body.fields);
};

const restPatchDoc = async (
  collName: string,
  docId: string,
  data: Record<string, any>,
  updateMaskPaths?: string[]
): Promise<void> => {
  const params = new URLSearchParams();
  if (updateMaskPaths && updateMaskPaths.length > 0) {
    for (const p of updateMaskPaths) {
      params.append('updateMask.fieldPaths', p);
    }
  }
  const qs = params.toString();
  const url = `${getRestBaseUrl()}/${encodeURIComponent(collName)}/${encodeURIComponent(docId)}${qs ? `?${qs}` : ''}`;
  const res = await restFetchWithRetry(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFirestoreFields(data) }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    if (res.status === 429) handleWriteQuotaError({ code: 'resource-exhausted', message: txt }, 'write');
    throw new Error(`REST PATCH ${collName}/${docId} failed (${res.status}): ${txt}`);
  }
};

const restDeleteField = async (collName: string, docId: string, fieldPath: string): Promise<void> => {
  const params = new URLSearchParams();
  params.append('updateMask.fieldPaths', fieldPath);
  const url = `${getRestBaseUrl()}/${encodeURIComponent(collName)}/${encodeURIComponent(docId)}?${params.toString()}`;
  const res = await restFetchWithRetry(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: {} }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    if (res.status === 429) handleWriteQuotaError({ code: 'resource-exhausted', message: txt }, 'write');
    throw new Error(`REST deleteField ${collName}/${docId}.${fieldPath} failed (${res.status})`);
  }
};

const restArrayTransform = async (
  collName: string,
  docId: string,
  fieldPath: string,
  mode: 'union' | 'remove',
  value: unknown,
  extraSetFields?: Record<string, any>
): Promise<void> => {
  const { projectId, databaseId } = firebaseRestConfig;
  const docName = `projects/${projectId}/databases/${databaseId}/documents/${collName}/${docId}`;
  const writes: any[] = [];
  if (extraSetFields && Object.keys(extraSetFields).length > 0) {
    writes.push({
      update: {
        name: docName,
        fields: toFirestoreFields(extraSetFields),
      },
      updateMask: { fieldPaths: Object.keys(extraSetFields) },
    });
  }
  writes.push({
    transform: {
      document: docName,
      fieldTransforms: [
        mode === 'union'
          ? { fieldPath, appendMissingElements: { values: [toFirestoreValue(value)] } }
          : { fieldPath, removeAllFromArray: { values: [toFirestoreValue(value)] } },
      ],
    },
  });
  const url = `${getRestBaseUrl()}:commit`;
  const res = await restFetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    if (res.status === 429) handleWriteQuotaError({ code: 'resource-exhausted', message: txt }, 'write');
    throw new Error(`REST transform ${collName}/${docId} failed (${res.status})`);
  }
};

const restRunQueryEqual = async <T>(collName: string, fieldPath: string, value: string): Promise<T[]> => {
  const url = `${getRestBaseUrl()}:runQuery`;
  const res = await restFetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collName }],
        where: {
          fieldFilter: {
            field: { fieldPath },
            op: 'EQUAL',
            value: { stringValue: value },
          },
        },
      },
    }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    if (res.status === 429) handleWriteQuotaError({ code: 'resource-exhausted', message: txt }, 'read');
    throw new Error(`REST runQuery ${collName} failed (${res.status})`);
  }
  const rows = await res.json();
  if (!Array.isArray(rows)) return [];
  const items: T[] = [];
  for (const row of rows) {
    if (row?.document?.fields) {
      items.push(fromFirestoreFields<T>(row.document.fields));
    }
  }
  return items;
};

const getCachedCollection = <T>(collName: string): T[] => {
  const mem = readCache.get(collName);
  if (mem?.data) return mem.data as T[];
  try {
    const cached = localStorage.getItem(`ct_cache_${collName}`);
    if (cached) {
      const parsed = JSON.parse(cached) as T[];
      const persistedTs = getStoredTimestamp(`ct_cache_ts_${collName}`);
      readCache.set(collName, { data: parsed, fetchedAt: persistedTs });
      recordCollectionSnapshot(collName, parsed as any[]);
      return parsed;
    }
  } catch {}
  return [];
};

const UNSYNCED_MSGS_KEY = 'ct_unsynced_messages';

const getUnsyncedMessages = (): Message[] => {
  try {
    const raw = localStorage.getItem(UNSYNCED_MSGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveUnsyncedMessages = (msgs: Message[]) => {
  try {
    // Keep at most the 30 most recent unsynced messages to fit comfortably within localStorage
    const trimmed = msgs.slice(-30);
    localStorage.setItem(UNSYNCED_MSGS_KEY, JSON.stringify(trimmed));
  } catch {
    // If localStorage is tight, keep fewer items
    try {
      localStorage.setItem(UNSYNCED_MSGS_KEY, JSON.stringify(msgs.slice(-8)));
    } catch {}
  }
};

const mergeWithUnsyncedMessages = <T,>(collName: string, items: T[]): T[] => {
  if (collName !== 'messages') return items;
  const unsynced = getUnsyncedMessages();
  if (unsynced.length === 0) return items;
  const remoteIds = new Set((items as any[]).map(i => i?.id).filter(Boolean));
  // Drop unsynced entries once confirmed in remote snapshot (if remote actually returned items)
  const stillMissing = items.length > 0
    ? unsynced.filter(u => !remoteIds.has(u.id))
    : unsynced;
  if (items.length > 0 && stillMissing.length !== unsynced.length) {
    saveUnsyncedMessages(stillMissing);
  }
  const map = new Map<string, any>();
  for (const item of items as any[]) {
    if (item?.id) map.set(item.id, item);
  }
  for (const u of stillMissing) {
    if (u?.id && !map.has(u.id)) {
      map.set(u.id, u);
    }
  }
  return Array.from(map.values()) as T[];
};

const PRIORITY_CACHE_COLLECTIONS = new Set(['users', 'videos', 'announcements']);
const EVICTABLE_CACHE_KEYS = [
  'ct_cache_reports',
  'ct_cache_audit_logs',
  'ct_cache_stories',
  'ct_cache_faq_posts',
  'ct_cache_sneak_peeks',
  'ct_cache_messages',
  'ct_cache_notifications',
];

const compactCollectionForStorage = <T>(collName: string, items: T[]): T[] => {
  if (collName === 'users' || collName === 'announcements' || collName === 'app_settings') {
    return items;
  }
  return items.map((item: any) => {
    if (!item || typeof item !== 'object') return item;
    const copy: any = { ...item };
    if ('videoData' in copy) delete copy.videoData;
    for (const key of ['mediaUrl', 'imageUrl', 'videoUrl', 'audioUrl']) {
      const val = copy[key];
      if (typeof val === 'string' && val.startsWith('data:') && val.length > 60_000) {
        delete copy[key];
      }
    }
    return copy as T;
  });
};

const setCachedCollection = <T>(collName: string, items: T[], updateTimestamp = true) => {
  const merged = mergeWithUnsyncedMessages(collName, items);
  const prev = readCache.get(collName);
  const nextTs = updateTimestamp ? Date.now() : (prev?.fetchedAt || getStoredTimestamp(`ct_cache_ts_${collName}`));
  readCache.set(collName, { data: merged, fetchedAt: nextTs });
  if (updateTimestamp) {
    setStoredTimestamp(`ct_cache_ts_${collName}`, nextTs);
  }

  const storagePayload = compactCollectionForStorage(collName, merged);
  try {
    localStorage.setItem(`ct_cache_${collName}`, JSON.stringify(storagePayload));
  } catch {
    if (PRIORITY_CACHE_COLLECTIONS.has(collName)) {
      // Reclaim localStorage space from bulky non-critical caches so profiles & videos never vanish
      for (const evictKey of EVICTABLE_CACHE_KEYS) {
        try {
          localStorage.removeItem(evictKey);
          localStorage.setItem(`ct_cache_${collName}`, JSON.stringify(storagePayload));
          return;
        } catch {}
      }
    } else if (collName === 'messages' && storagePayload.length > 30) {
      try {
        localStorage.setItem(`ct_cache_${collName}`, JSON.stringify(storagePayload.slice(-30)));
      } catch {}
    }
  }
};

const upsertCachedCollection = <T extends { id?: string }>(collName: string, incoming: T[], matchReplace?: (item: T) => boolean) => {
  const existing = getCachedCollection<T>(collName);
  const incomingIds = new Set(incoming.map(i => i?.id).filter(Boolean));
  const kept = existing.filter(item => {
    if (item?.id && incomingIds.has(item.id)) return false;
    if (matchReplace && matchReplace(item)) return false;
    return true;
  });
  const combined = [...kept, ...incoming];
  setCachedCollection(collName, combined, false);
  return combined;
};

const recordCollectionSnapshot = <T extends { id?: string }>(collName: string, items: T[]) => {
  let map = lastSyncedDocs.get(collName);
  if (!map) {
    map = new Map<string, string>();
    lastSyncedDocs.set(collName, map);
  }
  items.forEach(item => {
    if (item && typeof item === 'object' && item.id) {
      try {
        map!.set(item.id, JSON.stringify(deepClean(item)));
      } catch {}
    }
  });
};

export const VIDEOS_QUERY_LIMIT = 40;
export const STORIES_QUERY_LIMIT = 30;

const COLLECTION_LIMITS: Record<string, number> = {
  videos: VIDEOS_QUERY_LIMIT,
  stories: STORIES_QUERY_LIMIT,
};

const fetchCollection = async <T>(collName: string): Promise<T[]> => {
  // Hydrate memory cache + persisted timestamp from localStorage before checking TTL
  if (!readCache.has(collName)) {
    getCachedCollection<T>(collName);
  }
  const cachedMem = readCache.get(collName);
  if (cachedMem && cachedMem.fetchedAt > 0 && Date.now() - cachedMem.fetchedAt < getCollectionTtl(collName)) {
    return mergeWithUnsyncedMessages(collName, cachedMem.data as T[]);
  }

  if (isReadQuotaBlocked()) {
    return mergeWithUnsyncedMessages(collName, getCachedCollection<T>(collName));
  }

  const pending = inflightFetches.get(collName);
  if (pending) {
    return pending as Promise<T[]>;
  }

  const req = (async (): Promise<T[]> => {
    try {
      const collLimit = COLLECTION_LIMITS[collName];
      let snapshot;
      if (collLimit) {
        try {
          snapshot = await getDocs(query(collection(db, collName), orderBy('timestamp', 'desc'), limit(collLimit)));
        } catch (orderedErr: any) {
          if (isQuotaError(orderedErr)) throw orderedErr;
          snapshot = await getDocs(query(collection(db, collName), limit(collLimit)));
        }
      } else {
        snapshot = await getDocs(collection(db, collName));
      }
      consecutiveReadQuotaHits = 0;
      const items = snapshot.docs.map(doc => doc.data() as T);
      recordCollectionSnapshot(collName, items as any[]);
      setCachedCollection(collName, items, true);
      return mergeWithUnsyncedMessages(collName, items);
    } catch (err: any) {
      const isQuota = handleWriteQuotaError(err, 'read');
      if (!isQuota) {
        const msg = err?.message || String(err);
        if (!msg.includes('Missing or insufficient permissions') && !msg.includes('permission-denied')) {
          console.warn(`Note on fetching ${collName}:`, msg);
        }
      }
      return mergeWithUnsyncedMessages(collName, getCachedCollection<T>(collName));
    } finally {
      inflightFetches.delete(collName);
    }
  })();

  inflightFetches.set(collName, req);
  return req;
};

const saveCollection = async <T extends { id: string }>(collName: string, items: T[]) => {
  if (!items || items.length === 0) return;
  if (collName === 'users') {
    upsertCachedCollection(collName, items);
  } else {
    setCachedCollection(collName, items, false);
  }
  if (isWriteQuotaBlocked()) return;

  try {
    let knownMap = lastSyncedDocs.get(collName);
    if (!knownMap) {
      knownMap = new Map<string, string>();
      lastSyncedDocs.set(collName, knownMap);
    }

    const dirtyEntries: Array<{ id: string; cleaned: any; serialized: string }> = [];
    for (const item of items) {
      if (!item || typeof item !== 'object' || !item.id) continue;
      try {
        let dataToSave = deepClean(item);
        if (dataToSave && typeof dataToSave === 'object') {
          if ('videoData' in dataToSave) {
            delete (dataToSave as any).videoData;
          }
          const serialized = JSON.stringify(dataToSave);
          if (knownMap.get(item.id) !== serialized) {
            dirtyEntries.push({ id: item.id, cleaned: dataToSave, serialized });
          }
        }
      } catch {}
    }

    if (dirtyEntries.length === 0) return;

    // Firestore batch limit is 500 writes; chunk safely at 400
    for (let i = 0; i < dirtyEntries.length; i += 400) {
      const chunk = dirtyEntries.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const entry of chunk) {
        const docRef = doc(db, collName, entry.id);
        batch.set(docRef, entry.cleaned, { merge: true });
      }
      await batch.commit();
      for (const entry of chunk) {
        knownMap.set(entry.id, entry.serialized);
      }
    }
  } catch (err) {
    handleWriteQuotaError(err, 'write');
  }
};

export const upsertUserInCache = (user: User) => {
  if (!user?.id) return;
  try {
    upsertCachedCollection<User>('users', [user]);
  } catch {}
};

export const getCachedUserById = (id: string): User | null => {
  if (!id) return null;
  return getCachedCollection<User>('users').find(u => u.id === id) || null;
};

export const getUsers = () => fetchCollection<User>('users');

export const getUsersFresh = async (): Promise<User[]> => {
  if (isReadQuotaBlocked()) {
    return getCachedCollection<User>('users');
  }
  try {
    let snapshot;
    try {
      snapshot = await withTimeout(getDocsFromServer(collection(db, 'users')), 6000);
    } catch (serverErr: any) {
      if (isQuotaError(serverErr)) throw serverErr;
      snapshot = await withTimeout(getDocs(collection(db, 'users')), 5000);
    }
    consecutiveReadQuotaHits = 0;
    const items = snapshot.docs.map(d => d.data() as User);
    recordCollectionSnapshot('users', items as any[]);
    setCachedCollection('users', items, true);
    return items;
  } catch (err: any) {
    handleWriteQuotaError(err, 'read');
    return getCachedCollection<User>('users');
  }
};

export const getSuggestedUsers = async (maxCount = 4): Promise<User[]> => {
  const cached = getCachedCollection<User>('users');
  if (cached.length > 0) {
    return cached.slice(0, maxCount);
  }
  if (isReadQuotaBlocked()) return [];
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(maxCount)));
    const items = snap.docs.map(d => d.data() as User);
    if (items.length > 0) upsertCachedCollection('users', items);
    return items.slice(0, maxCount);
  } catch (err) {
    handleWriteQuotaError(err, 'read');
    return [];
  }
};

export const getUser = async (id: string): Promise<User | null> => {
  const cachedMem = readCache.get('users');
  if (cachedMem && (isReadQuotaBlocked() || Date.now() - cachedMem.fetchedAt < getCollectionTtl('users'))) {
    const found = (cachedMem.data as User[]).find(u => u.id === id);
    if (found || isReadQuotaBlocked()) return found || null;
  }
  if (isReadQuotaBlocked()) {
    return getCachedCollection<User>('users').find(u => u.id === id) || null;
  }
  try {
    const docRef = doc(db, 'users', id);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const userData = snap.data() as User;
      upsertUserInCache(userData);
      return userData;
    }
    return null;
  } catch (err) {
    handleWriteQuotaError(err, 'read');
    return getCachedCollection<User>('users').find(u => u.id === id) || null;
  }
};
export const getUserFresh = async (id: string): Promise<User | null> => {
  if (!id) return null;
  if (isReadQuotaBlocked()) {
    return getCachedCollection<User>('users').find(u => u.id === id) || null;
  }
  try {
    const ref = doc(db, 'users', id);
    let userData: User | null = null;
    try {
      const snap = await withTimeout(getDocFromServer(ref), 5000);
      if (snap.exists()) userData = snap.data() as User;
    } catch (serverErr: any) {
      if (isQuotaError(serverErr)) throw serverErr;
      try {
        userData = await restGetDoc<User>('users', id);
      } catch {
        const snap = await withTimeout(getDoc(ref), 4000);
        if (snap.exists()) userData = snap.data() as User;
      }
    }
    if (userData) {
      upsertUserInCache(userData);
      return userData;
    }
    return null;
  } catch (err) {
    handleWriteQuotaError(err, 'read');
    return getCachedCollection<User>('users').find(u => u.id === id) || null;
  }
};
export const getUserByHandle = async (handle: string): Promise<User | null> => {
  if (!handle) return null;
  const target = handle.trim().toLowerCase();
  const cachedMatch = getCachedCollection<User>('users').find(
    u => u.handle?.toLowerCase() === target
  );
  if (isReadQuotaBlocked()) {
    return cachedMatch || null;
  }
  try {
    let snap = await getDocs(query(collection(db, 'users'), where('handle', '==', handle.trim())));
    if (snap.empty && handle.trim() !== target) {
      snap = await getDocs(query(collection(db, 'users'), where('handle', '==', target)));
    }
    if (!snap.empty) {
      const userData = snap.docs[0].data() as User;
      upsertUserInCache(userData);
      return userData;
    }
    return cachedMatch || null;
  } catch (err) {
    handleWriteQuotaError(err, 'read');
    return cachedMatch || null;
  }
};
export const getUserByEmail = async (email: string): Promise<User | null> => {
  if (!email) return null;
  const target = email.trim().toLowerCase();
  const cachedMatch = getCachedCollection<User>('users').find(
    u => u.email?.toLowerCase() === target
  );
  if (isReadQuotaBlocked()) {
    return cachedMatch || null;
  }
  try {
    let snap = await getDocs(query(collection(db, 'users'), where('email', '==', email.trim())));
    if (snap.empty && email.trim() !== target) {
      snap = await getDocs(query(collection(db, 'users'), where('email', '==', target)));
    }
    if (!snap.empty) {
      const userData = snap.docs[0].data() as User;
      upsertUserInCache(userData);
      return userData;
    }
    return cachedMatch || null;
  } catch (err) {
    handleWriteQuotaError(err, 'read');
    return cachedMatch || null;
  }
};
export const getBannedUserByDeviceId = async (deviceId: string): Promise<User | null> => {
  if (!deviceId) return null;
  const cachedMatch = getCachedCollection<User>('users').find(
    u => u.deviceId === deviceId && Boolean(u.banStatus)
  );
  if (cachedMatch || isReadQuotaBlocked()) {
    return cachedMatch || null;
  }
  try {
    const snap = await getDocs(query(collection(db, 'users'), where('deviceId', '==', deviceId), limit(5)));
    const usersOnDevice = snap.docs.map(d => d.data() as User);
    if (usersOnDevice.length > 0) upsertCachedCollection('users', usersOnDevice);
    return usersOnDevice.find(u => Boolean(u.banStatus)) || null;
  } catch (err) {
    handleWriteQuotaError(err, 'read');
    return cachedMatch || null;
  }
};
export const saveUsers = (users: User[]) => saveCollection('users', users);

export const updateUser = async (userId: string, data: Partial<User>) => {
  const prevUser = getCachedCollection<User>('users').find(u => u.id === userId);
  const noisyKeys = new Set(['lastActive', 'lastActiveAction', 'listeningState', 'deviceIds']);
  const meaningfulChanges: GoogleSpaceChangeEntry[] = [];
  for (const [k, nextVal] of Object.entries(data || {})) {
    if (noisyKeys.has(k)) continue;
    const prevVal = prevUser ? (prevUser as any)[k] : undefined;
    if (JSON.stringify(prevVal) !== JSON.stringify(nextVal)) {
      meaningfulChanges.push({
        field: k,
        before: k === 'password' ? '(redacted)' : prevVal,
        after: k === 'password' ? '(updated)' : nextVal,
      });
    }
  }
  try {
    const cached = getCachedCollection<User>('users');
    if (cached.length > 0) {
      setCachedCollection('users', cached.map(u => u.id === userId ? { ...u, ...data } : u), false);
    }
  } catch {}
  if (isWriteQuotaBlocked()) return;
  try {
    const docRef = doc(db, 'users', userId);
    const updateData = deepClean(data);
    await setDoc(docRef, updateData, { merge: true });
    if (meaningfulChanges.length > 0) {
      void sendUpdateLogToGoogleChatHook({
        title: `User Updated (@${prevUser?.handle || userId})`,
        category: 'Account Update',
        action: 'update_user',
        targetId: userId,
        updatedBy: prevUser?.username || prevUser?.handle || userId,
        summary: `Updated ${meaningfulChanges.length} field(s) on user ${prevUser?.handle || userId}.`,
        changes: meaningfulChanges,
      });
    }
  } catch (err) {
    if (!handleWriteQuotaError(err, 'write')) {
      console.error("Error updating user:", userId, err);
      throw err;
    }
  }
};

export const banUserStrict = async (userId: string, banStatus: NonNullable<User['banStatus']>) => {
  if (!userId) throw new Error('Invalid user ID.');
  const cleanedBan = deepClean(banStatus);
  try {
    await withTimeout(setDoc(doc(db, 'users', userId), { banStatus: cleanedBan }, { merge: true }), 5000);
  } catch (err: any) {
    if (isQuotaError(err)) {
      handleWriteQuotaError(err, 'write');
      throw new Error('Firestore daily quota exceeded. Wait for the daily reset or upgrade the Firebase plan before banning.');
    }
    await restPatchDoc('users', userId, { banStatus: cleanedBan }, ['banStatus']);
  }
  try {
    const cached = getCachedCollection<User>('users');
    if (cached.length > 0) {
      const next = cached.map(u => (u.id === userId ? { ...u, banStatus: cleanedBan } : u));
      setCachedCollection('users', next, false);
      recordCollectionSnapshot('users', next);
    }
  } catch {}
};

export const unbanUserStrict = async (userId: string, stillBannedReason?: string) => {
  if (!userId) throw new Error('Invalid user ID.');
  const ref = doc(db, 'users', userId);
  if (stillBannedReason !== undefined) {
    try {
      await withTimeout(updateDoc(ref, { 'banStatus.stillBannedReason': stillBannedReason }), 5000);
    } catch (err: any) {
      if (isQuotaError(err)) throw err;
      await restPatchDoc('users', userId, { banStatus: { stillBannedReason } }, ['banStatus.stillBannedReason']);
    }
  } else {
    try {
      await withTimeout(updateDoc(ref, { banStatus: deleteField() }), 5000);
    } catch (err: any) {
      if (isQuotaError(err)) throw err;
      await restDeleteField('users', userId, 'banStatus');
    }
  }
  try {
    const cached = getCachedCollection<User>('users');
    if (cached.length > 0) {
      const next = cached.map(u => {
        if (u.id !== userId) return u;
        if (stillBannedReason !== undefined && u.banStatus) {
          return { ...u, banStatus: { ...u.banStatus, stillBannedReason } };
        }
        const copy = { ...u };
        delete copy.banStatus;
        return copy;
      });
      setCachedCollection('users', next, false);
      recordCollectionSnapshot('users', next);
    }
  } catch {}
};

export const updateUserListeningState = async (userId: string, listeningState: User['listeningState']) => {
  if (!userId) return;
  const cleaned = listeningState ? deepClean(listeningState) : null;
  try {
    const cached = getCachedCollection<User>('users');
    if (cached.length > 0) {
      const nextUsers = cached.map(u => u.id === userId ? { ...u, listeningState: cleaned || undefined } : u);
      const prevMem = readCache.get('users');
      readCache.set('users', { data: nextUsers, fetchedAt: prevMem?.fetchedAt || 0 });
      setTimeout(() => {
        try {
          localStorage.setItem('ct_cache_users', JSON.stringify(nextUsers));
        } catch {}
      }, 0);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ct-user-listening-updated', { detail: { userId, listeningState: cleaned } }));
    }
  } catch {}
  if (isQuotaBlocked()) return;
  try {
    await setDoc(doc(db, 'users', userId), {
      listeningState: cleaned
    }, { merge: true });
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const subscribeToUserDoc = (userId: string, callback: (user: User | null) => void) => {
  if (!userId) return () => {};
  return onSnapshot(doc(db, 'users', userId), (snap) => {
    if (snap.exists()) {
      const userData = snap.data() as User;
      upsertUserInCache(userData);
      callback(userData);
    } else {
      callback(null);
    }
  }, (err) => {
    handleWriteQuotaError(err, 'read');
  });
};

export const updateUserGame = async (userId: string, gameTitle: string | null) => {
  return updateUser(userId, {
    currentGame: gameTitle,
    lastActive: Date.now(),
    lastAction: gameTitle ? `Playing ${gameTitle}` : 'Exited Games & Apps',
  });
};

export const updateUserActivity = async (userId: string, lastActive: number = Date.now(), lastAction?: string) => {
  if (!userId) return;
  const patch: Partial<User> = { lastActive };
  if (lastAction) patch.lastAction = lastAction;
  try {
    const cached = getCachedCollection<User>('users');
    if (cached.length > 0) {
      const nextUsers = cached.map(u => (u.id === userId ? { ...u, ...patch } : u));
      const prevMem = readCache.get('users');
      readCache.set('users', { data: nextUsers, fetchedAt: prevMem?.fetchedAt || 0 });
      setTimeout(() => {
        try {
          localStorage.setItem('ct_cache_users', JSON.stringify(nextUsers));
        } catch {}
      }, 0);
    }
  } catch {}
  if (isQuotaBlocked() || isBrowserOffline()) return;
  const cleanedPatch = deepClean(patch);
  try {
    await withTimeout(setDoc(doc(db, 'users', userId), cleanedPatch, { merge: true }), 4500);
  } catch (err: any) {
    if (!handleWriteQuotaError(err, 'write')) {
      try {
        await restPatchDoc('users', userId, cleanedPatch, Object.keys(patch));
      } catch (restErr) {
        handleWriteQuotaError(restErr, 'write');
      }
    }
  }
};

export const wipeUserFromSystem = async (userId: string, reason?: string, bannedBy?: string) => {
  try {
    const finalReason = reason && reason.trim()
      ? reason.trim()
      : 'SYSTEM WIPE: Removed from the system permanently.';
    const wipePatch = deepClean({
      isSystemWiped: true,
      username: 'Account Deleted',
      handle: `deleted_${userId.slice(-6)}`,
      avatarUrl: '',
      bio: 'This account has been completely wiped from the system.',
      banStatus: {
        type: 'perm',
        reason: finalReason,
        ...(bannedBy ? { bannedBy } : {}),
        bannedAt: Date.now()
      }
    });

    // 1. Mark user as completely wiped in users collection so search & profile reflect deleted state
    const docRef = doc(db, 'users', userId);
    try {
      await withTimeout(updateDoc(docRef, wipePatch), 5000);
    } catch (err: any) {
      if (isQuotaError(err)) {
        handleWriteQuotaError(err, 'write');
        throw new Error('Firestore daily quota exceeded. Wait for the daily reset or upgrade the Firebase plan before wiping.');
      }
      await restPatchDoc('users', userId, wipePatch, Object.keys(wipePatch));
    }

    try {
      const cached = getCachedCollection<User>('users');
      if (cached.length > 0) {
        const next = cached.map(u => (u.id === userId ? { ...u, ...wipePatch } : u));
        setCachedCollection('users', next, false);
        recordCollectionSnapshot('users', next);
      }
    } catch {}

    // 2. Also remove their videos
    const videos = await getVideos();
    const userVideos = videos.filter(v => v.userId === userId);
    for (const v of userVideos) {
      try {
        await deleteDoc(doc(db, 'videos', v.id));
      } catch (e) {
        console.warn("Error deleting video during wipe:", e);
      }
    }
  } catch (err) {
    console.error("Error wiping user from system:", err);
    throw err;
  }
};

export const getVideos = () => fetchCollection<Video>('videos');
export const saveVideos = (videos: Video[]) => saveCollection('videos', videos);
export const addVideo = async (video: Video) => {
  const existing = getCachedCollection<Video>('videos').filter(v => v.id !== video.id);
  setCachedCollection('videos', [video, ...existing].slice(0, VIDEOS_QUERY_LIMIT), false);
  if (isWriteQuotaBlocked()) return;
  try {
    let dbVideo = { ...video };
    delete dbVideo.videoData;
    dbVideo = deepClean(dbVideo);
    await setDoc(doc(db, 'videos', video.id), dbVideo);
    recordCollectionSnapshot('videos', [dbVideo]);
  } catch (err) {
    handleWriteQuotaError(err, 'write');
  }
};

export const subscribeToVideo = (videoId: string, callback: (video: Video) => void) => {
  return onSnapshot(doc(db, 'videos', videoId), (docSnap) => {
    if (docSnap.exists()) {
      callback(docSnap.data() as Video);
    }
  }, (err) => {
    // Ignore errors for non-existent documents or missing permissions gracefully
  });
};

export const ensureVideoInDB = async (video: Video) => {
  if (isQuotaBlocked()) return;
  try {
    const docRef = doc(db, 'videos', video.id);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      let dbVideo = { ...video };
      delete dbVideo.videoData;
      dbVideo = deepClean(dbVideo);
      await setDoc(docRef, dbVideo);
    }
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const incrementVideoView = async (id: string, viewerId: string | null) => {
  if (isQuotaBlocked()) return;
  try {
    const docRef = doc(db, 'videos', id);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const video = snap.data() as Video;
      const viewedBy = video.viewedBy || [];
      if (viewerId && (viewedBy || []).includes(viewerId)) return;
      
      await updateDoc(docRef, {
        views: (video.views || 0) + 1,
        viewedBy: viewerId ? arrayUnion(viewerId) : (video.viewedBy || [])
      });
    }
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const addCommentToVideo = async (videoId: string, comment: Comment) => {
  try {
    const docRef = doc(db, 'videos', videoId);
    await updateDoc(docRef, {
      comments: arrayUnion(comment)
    });
  } catch(err) {
    console.error(err);
  }
};

export const updateVideo = async (videoId: string, update: (video: Video) => Video) => {
  try {
    const docRef = doc(db, 'videos', videoId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      let newVideo = update(snap.data() as Video);
      delete newVideo.videoData;
      newVideo = JSON.parse(JSON.stringify(newVideo));
      await setDoc(docRef, newVideo);
    }
  } catch(err) {
    console.error(err);
  }
};

export const getMessages = () => fetchCollection<Message>('messages');
export const saveMessages = (messages: Message[]) => saveCollection('messages', messages);

export const addMessage = async (msg: Message): Promise<{ synced: boolean; localOnly?: boolean }> => {
  // Always persist optimistically in unsynced queue + local cache so sent photos/audio NEVER disappear
  try {
    const unsynced = getUnsyncedMessages().filter(m => m.id !== msg.id);
    saveUnsyncedMessages([...unsynced, msg]);
    const cached = getCachedCollection<Message>('messages').filter(m => m.id !== msg.id);
    setCachedCollection('messages', [...cached, msg], false);
  } catch {}
  if (isQuotaBlocked()) return { synced: false, localOnly: true };
  try {
    const cleaned = deepClean(msg);
    const serialized = JSON.stringify(cleaned);
    // Firestore single document hard limit is ~1MB (1,048,576 bytes)
    if (serialized.length > 980_000) {
      console.warn('Message payload near/exceeding 1MB Firestore limit, keeping in local cache:', msg.id);
      return { synced: false, localOnly: true };
    }
    const docRef = doc(db, 'messages', msg.id);
    await setDoc(docRef, cleaned, { merge: true });
    let knownMap = lastSyncedDocs.get('messages');
    if (!knownMap) {
      knownMap = new Map<string, string>();
      lastSyncedDocs.set('messages', knownMap);
    }
    knownMap.set(msg.id, serialized);
    saveUnsyncedMessages(getUnsyncedMessages().filter(m => m.id !== msg.id));
    return { synced: true };
  } catch (err) {
    handleWriteQuotaError(err);
    return { synced: false, localOnly: true };
  }
};

export const markMessagesSeen = async (messageIds: string[], userId: string) => {
  if (!messageIds.length || !userId) return;
  try {
    const cached = getCachedCollection<Message>('messages');
    if (cached.length > 0) {
      const idSet = new Set(messageIds);
      const updated = cached.map(m =>
        idSet.has(m.id)
          ? { ...m, read: true, seenBy: Array.from(new Set([...(m.seenBy || []), userId])) }
          : m
      );
      setCachedCollection('messages', updated, false);
    }
  } catch {}
  if (isQuotaBlocked()) return;
  try {
    for (let i = 0; i < messageIds.length; i += 400) {
      const chunk = messageIds.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.update(doc(db, 'messages', id), {
          read: true,
          seenBy: arrayUnion(userId)
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const getMessagesForUser = async (userId: string, groupIds: string[] = []): Promise<Message[]> => {
  const filterForUser = (all: Message[]) => {
    const gSet = new Set(groupIds);
    return all.filter(
      m => m.fromUserId === userId || m.toUserId === userId || (m.groupId && gSet.has(m.groupId))
    );
  };
  if (!userId) return [];
  const scopeKey = `messages:user:${userId}:${groupIds.slice().sort().join(',')}`;
  const lastFetched = scopedFetchTimestamps.get(scopeKey) || 0;
  if (isReadQuotaBlocked() || Date.now() - lastFetched < 90_000) {
    const cached = mergeWithUnsyncedMessages('messages', getCachedCollection<Message>('messages'));
    return filterForUser(cached);
  }
  try {
    const queries = [
      getDocs(query(collection(db, 'messages'), where('toUserId', '==', userId))),
      getDocs(query(collection(db, 'messages'), where('fromUserId', '==', userId))),
    ];
    for (let i = 0; i < groupIds.length; i += 10) {
      const chunk = groupIds.slice(i, i + 10);
      if (chunk.length > 0) {
        queries.push(getDocs(query(collection(db, 'messages'), where('groupId', 'in', chunk))));
      }
    }
    const snaps = await Promise.all(queries);
    const collected = new Map<string, Message>();
    for (const snap of snaps) {
      for (const d of snap.docs) {
        const msg = d.data() as Message;
        if (msg?.id) collected.set(msg.id, msg);
      }
    }
    const incoming = Array.from(collected.values());
    recordCollectionSnapshot('messages', incoming);
    upsertCachedCollection('messages', incoming);
    scopedFetchTimestamps.set(scopeKey, Date.now());
    const merged = mergeWithUnsyncedMessages('messages', getCachedCollection<Message>('messages'));
    return filterForUser(merged);
  } catch (err) {
    handleWriteQuotaError(err, 'read');
    const cached = mergeWithUnsyncedMessages('messages', getCachedCollection<Message>('messages'));
    return filterForUser(cached);
  }
};

export const subscribeToDirectMessages = (
  userIdA: string,
  userIdB: string,
  callback: (messages: Message[]) => void
) => {
  if (!userIdA && !userIdB) return () => {};
  const matchesPair = (m: Message) => {
    if (m.groupId) return false;
    if (userIdA && userIdB) {
      return (
        (m.fromUserId === userIdA && m.toUserId === userIdB) ||
        (m.fromUserId === userIdB && m.toUserId === userIdA)
      );
    }
    const sole = userIdA || userIdB;
    return m.fromUserId === sole || m.toUserId === sole;
  };
  const emitCached = () => {
    const cached = mergeWithUnsyncedMessages('messages', getCachedCollection<Message>('messages'));
    callback(cached.filter(matchesPair).sort((a, b) => a.timestamp - b.timestamp));
  };

  emitCached();
  if (isQuotaBlocked()) {
    return () => {};
  }

  const mapA = new Map<string, Message>();
  const mapB = new Map<string, Message>();
  const emitMerged = () => {
    const combined = new Map<string, Message>();
    mapA.forEach((v, k) => combined.set(k, v));
    mapB.forEach((v, k) => combined.set(k, v));
    const list = Array.from(combined.values()).filter(matchesPair);
    if (list.length > 0) {
      recordCollectionSnapshot('messages', list);
      upsertCachedCollection('messages', list);
    }
    const unsynced = getUnsyncedMessages().filter(m => matchesPair(m) && !combined.has(m.id));
    callback([...list, ...unsynced].sort((a, b) => a.timestamp - b.timestamp));
  };

  const unsubs: Array<() => void> = [];
  if (userIdA) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'messages'), where('toUserId', '==', userIdA)),
        (snap) => {
          mapA.clear();
          snap.docs.forEach(d => {
            const m = d.data() as Message;
            if (matchesPair(m)) mapA.set(m.id, m);
          });
          emitMerged();
        },
        (err) => { handleWriteQuotaError(err, 'read'); }
      )
    );
  }
  if (userIdB && userIdB !== userIdA) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'messages'), where('toUserId', '==', userIdB)),
        (snap) => {
          mapB.clear();
          snap.docs.forEach(d => {
            const m = d.data() as Message;
            if (matchesPair(m)) mapB.set(m.id, m);
          });
          emitMerged();
        },
        (err) => { handleWriteQuotaError(err, 'read'); }
      )
    );
  }
  return () => {
    unsubs.forEach(u => {
      try { u(); } catch {}
    });
  };
};

export const subscribeToMessages = (callback: (messages: Message[]) => void, targetUserId?: string) => {
  if (isQuotaBlocked()) {
    const cached = getCachedCollection<Message>('messages');
    callback(targetUserId ? cached.filter(m => m.toUserId === targetUserId) : cached);
    return () => {};
  }
  const q = targetUserId
    ? query(collection(db, 'messages'), where('toUserId', '==', targetUserId))
    : collection(db, 'messages');
  return onSnapshot(q, (snapshot) => {
    const msgs = snapshot.docs.map(d => d.data() as Message);
    recordCollectionSnapshot('messages', msgs);
    if (targetUserId) {
      upsertCachedCollection('messages', msgs, (m) => m.toUserId === targetUserId);
      callback(mergeWithUnsyncedMessages('messages', msgs).filter(m => m.toUserId === targetUserId));
    } else {
      setCachedCollection('messages', msgs, true);
      callback(mergeWithUnsyncedMessages('messages', msgs));
    }
  }, (err) => {
    if (!handleWriteQuotaError(err)) {
      console.warn("Messages subscription error:", err);
    }
  });
};

export const subscribeToChannelMessages = (channelId: string, callback: (messages: Message[]) => void) => {
  if (!channelId) return () => {};
  if (isQuotaBlocked()) {
    const cached = mergeWithUnsyncedMessages('messages', getCachedCollection<Message>('messages'));
    callback(cached.filter(m => m.groupId === channelId).sort((a, b) => a.timestamp - b.timestamp));
    return () => {};
  }
  const q = query(collection(db, 'messages'), where('groupId', '==', channelId));
  return onSnapshot(q, (snapshot) => {
    const chanMsgs = snapshot.docs.map(d => d.data() as Message);
    recordCollectionSnapshot('messages', chanMsgs);
    upsertCachedCollection('messages', chanMsgs, (m) => m.groupId === channelId);
    const unsynced = getUnsyncedMessages().filter(m => m.groupId === channelId && !chanMsgs.some(r => r.id === m.id));
    const filtered = [...chanMsgs, ...unsynced].sort((a, b) => a.timestamp - b.timestamp);
    callback(filtered);
  }, (err) => {
    handleWriteQuotaError(err);
  });
};
export const deleteMessage = async (messageId: string) => {
  try {
    saveUnsyncedMessages(getUnsyncedMessages().filter(m => m.id !== messageId));
    const cached = getCachedCollection<Message>('messages');
    setCachedCollection('messages', cached.filter(m => m.id !== messageId), false);
    lastSyncedDocs.get('messages')?.delete(messageId);
  } catch {}
  if (isQuotaBlocked()) return;
  try {
    await deleteDoc(doc(db, 'messages', messageId));
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const toggleMessageReaction = async (messageId: string, emoji: string, userId: string): Promise<Record<string, string[]> | undefined> => {
  let nextReactions: Record<string, string[]> | undefined;
  try {
    const cached = getCachedCollection<Message>('messages');
    const target = cached.find(m => m.id === messageId);
    if (target) {
      const current = { ...(target.reactions || {}) };
      const list = [...(current[emoji] || [])];
      if (list.includes(userId)) {
        const filtered = list.filter(id => id !== userId);
        if (filtered.length === 0) delete current[emoji];
        else current[emoji] = filtered;
      } else {
        current[emoji] = [...list, userId];
      }
      nextReactions = current;
      setCachedCollection('messages', cached.map(m => m.id === messageId ? { ...m, reactions: current } : m), false);
    }
  } catch {}
  if (isQuotaBlocked()) return nextReactions;
  try {
    const docRef = doc(db, 'messages', messageId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const msg = snap.data() as Message;
      const current = { ...(msg.reactions || {}) };
      const list = [...(current[emoji] || [])];
      if (list.includes(userId)) {
        const filtered = list.filter(id => id !== userId);
        if (filtered.length === 0) delete current[emoji];
        else current[emoji] = filtered;
      } else {
        current[emoji] = [...list, userId];
      }
      nextReactions = current;
      await updateDoc(docRef, { reactions: current });
    }
  } catch (err) {
    handleWriteQuotaError(err);
  }
  return nextReactions;
};

export const getGroupChats = () => fetchCollection<GroupChat>('group_chats');
export const getGroupChatsForUser = async (userId: string): Promise<GroupChat[]> => {
  if (!userId) return [];
  const scopeKey = `group_chats:user:${userId}`;
  const lastFetched = scopedFetchTimestamps.get(scopeKey) || 0;
  const cached = getCachedCollection<GroupChat>('group_chats').filter(g => (g.members || []).includes(userId));
  if (isReadQuotaBlocked() || (cached.length > 0 && Date.now() - lastFetched < 3 * 60_000)) {
    return cached;
  }
  try {
    const snap = await getDocs(query(collection(db, 'group_chats'), where('members', 'array-contains', userId)));
    const items = snap.docs.map(d => d.data() as GroupChat);
    upsertCachedCollection('group_chats', items);
    scopedFetchTimestamps.set(scopeKey, Date.now());
    return items;
  } catch (err) {
    handleWriteQuotaError(err, 'read');
    return cached;
  }
};
export const getGroupChatById = async (groupId: string): Promise<GroupChat | null> => {
  if (!groupId) return null;
  const cached = getCachedCollection<GroupChat>('group_chats').find(g => g.id === groupId) || null;
  if (cached || isReadQuotaBlocked()) return cached;
  try {
    const snap = await getDoc(doc(db, 'group_chats', groupId));
    if (snap.exists()) {
      const group = snap.data() as GroupChat;
      upsertCachedCollection('group_chats', [group]);
      return group;
    }
    return null;
  } catch (err) {
    handleWriteQuotaError(err, 'read');
    return cached;
  }
};
export const saveGroupChats = (groups: GroupChat[]) => saveCollection('group_chats', groups);

export const updateGroupChat = async (groupId: string, data: any) => {
  try {
    const docRef = doc(db, 'group_chats', groupId);
    await updateDoc(docRef, data);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `group_chats/${groupId}`);
  }
};

export const addGroupMember = async (groupId: string, userId: string) => {
  return updateGroupChat(groupId, {
    members: arrayUnion(userId)
  });
};

export const removeGroupMember = async (groupId: string, userId: string) => {
  try {
    const docRef = doc(db, 'group_chats', groupId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    const group = snap.data() as GroupChat;
    await updateDoc(docRef, {
      members: group.members.filter(id => id !== userId),
      admins: group.admins.filter(id => id !== userId)
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `group_chats/${groupId}`);
  }
};

export const toggleGroupAdmin = async (groupId: string, userId: string) => {
  try {
    const docRef = doc(db, 'group_chats', groupId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    const group = snap.data() as GroupChat;
    const isAdmin = (group.admins || []).includes(userId);
    await updateDoc(docRef, {
      admins: isAdmin ? group.admins.filter(id => id !== userId) : arrayUnion(userId)
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `group_chats/${groupId}`);
  }
};

export const subscribeToGroupChat = (groupId: string, callback: (group: GroupChat | null) => void) => {
  if (!groupId) return () => {};
  return onSnapshot(doc(db, 'group_chats', groupId), (snap) => {
    if (snap.exists()) {
      callback(snap.data() as GroupChat);
    } else {
      callback(null);
    }
  }, () => {});
};

export const joinVoiceChannel = async (groupId: string, userId: string) => {
  if (isQuotaBlocked()) return;
  try {
    const docRef = doc(db, 'group_chats', groupId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    const group = snap.data() as GroupChat;
    const voiceChannel = group.voiceChannel || { active: true, participants: [], mutedUsers: [] };
    const participants = Array.from(new Set([...(voiceChannel.participants || []), userId]));
    const mutedUsers = (voiceChannel.mutedUsers || []).filter(id => id !== userId);
    await updateDoc(docRef, {
      voiceChannel: { active: true, participants, mutedUsers }
    });
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const leaveVoiceChannel = async (groupId: string, userId: string) => {
  if (isQuotaBlocked()) return;
  try {
    const docRef = doc(db, 'group_chats', groupId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    const group = snap.data() as GroupChat;
    if (group.voiceChannel) {
      const participants = (group.voiceChannel.participants || []).filter(id => id !== userId);
      const mutedUsers = (group.voiceChannel.mutedUsers || []).filter(id => id !== userId);
      await updateDoc(docRef, {
        voiceChannel: {
          active: participants.length > 0,
          participants,
          mutedUsers
        }
      });
    }
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const toggleVoiceChannelMute = async (groupId: string, userId: string, isMuted: boolean) => {
  if (isQuotaBlocked()) return;
  try {
    const docRef = doc(db, 'group_chats', groupId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    const group = snap.data() as GroupChat;
    const voiceChannel = group.voiceChannel || { active: true, participants: [userId], mutedUsers: [] };
    const mutedUsers = isMuted
      ? Array.from(new Set([...(voiceChannel.mutedUsers || []), userId]))
      : (voiceChannel.mutedUsers || []).filter(id => id !== userId);
    await updateDoc(docRef, {
      voiceChannel: { ...voiceChannel, mutedUsers }
    });
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

const getGroupVoiceDocId = (groupId: string, idA: string, idB: string) => {
  const [minId, maxId] = [idA, idB].sort();
  return `gv_${groupId}__${minId}__${maxId}`;
};

export const subscribeToGroupVoiceSignals = (groupId: string, userId: string, callback: (signals: any[]) => void) => {
  if (!groupId || !userId || isQuotaBlocked()) return () => {};
  const q = query(collection(db, 'calls'), where('groupId', '==', groupId));
  return onSnapshot(q, (snap) => {
    const signals = snap.docs
      .map(d => d.data())
      .filter((d: any) => d.status === 'group_voice' && d.groupId === groupId && (d.offererId === userId || d.answererId === userId));
    callback(signals);
  }, (err) => {
    handleWriteQuotaError(err);
  });
};

export const sendGroupVoiceOffer = async (groupId: string, offererId: string, answererId: string, offer: any) => {
  if (isQuotaBlocked()) return;
  try {
    const docId = getGroupVoiceDocId(groupId, offererId, answererId);
    await setDoc(doc(db, 'calls', docId), {
      id: docId,
      status: 'group_voice',
      groupId,
      offererId,
      answererId,
      offer,
      answer: null,
      callerCandidates: [],
      receiverCandidates: [],
      updatedAt: Date.now()
    });
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const sendGroupVoiceAnswer = async (groupId: string, offererId: string, answererId: string, answer: any) => {
  if (isQuotaBlocked()) return;
  try {
    const docId = getGroupVoiceDocId(groupId, offererId, answererId);
    await updateDoc(doc(db, 'calls', docId), {
      answer,
      updatedAt: Date.now()
    });
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const addGroupVoiceCandidate = async (groupId: string, idA: string, idB: string, side: 'caller' | 'receiver', candidate: any) => {
  if (isQuotaBlocked()) return;
  try {
    const docId = getGroupVoiceDocId(groupId, idA, idB);
    await updateDoc(doc(db, 'calls', docId), {
      [`${side}Candidates`]: arrayUnion(candidate)
    });
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const cleanupGroupVoiceSignals = async (groupId: string, userId: string) => {
  if (isQuotaBlocked()) return;
  try {
    const snap = await getDocs(query(collection(db, 'calls'), where('groupId', '==', groupId)));
    const toDelete = snap.docs.filter(d => {
      const data: any = d.data();
      return data.status === 'group_voice' && data.groupId === groupId && (data.offererId === userId || data.answererId === userId);
    });
    for (const d of toDelete) {
      await deleteDoc(doc(db, 'calls', d.id));
    }
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const getUserStatuses = () => fetchCollection<UserStatus>('user_statuses');
export const saveUserStatuses = (statuses: UserStatus[]) => saveCollection('user_statuses', statuses);

export const subscribeToUserStatus = (userId: string, callback: (status: UserStatus | null) => void) => {
  if (!userId || isQuotaBlocked()) return () => {};
  return onSnapshot(doc(db, 'user_statuses', userId), (snap) => {
    callback(snap.exists() ? (snap.data() as UserStatus) : null);
  }, (err) => {
    handleWriteQuotaError(err, 'read');
  });
};

export const subscribeToTypingIn = (channelId: string, callback: (statuses: UserStatus[]) => void) => {
  if (!channelId || isQuotaBlocked()) return () => {};
  return onSnapshot(
    query(collection(db, 'user_statuses'), where('typingIn', '==', channelId)),
    (snap) => {
      callback(snap.docs.map(d => d.data() as UserStatus));
    },
    (err) => {
      handleWriteQuotaError(err, 'read');
    }
  );
};

export const updateTypingStatus = async (userId: string, isTyping: boolean, typingIn?: string) => {
  if (isQuotaBlocked()) return;
  try {
    const docRef = doc(db, 'user_statuses', userId);
    await setDoc(docRef, {
      id: userId,
      userId,
      isTyping,
      typingIn: typingIn || null,
      lastActive: Date.now()
    }, { merge: true });
  } catch (err) {
    if (!handleWriteQuotaError(err)) {
      console.error("Error updating typing status:", err);
    }
  }
};

export const markMessagesFromUserAsRead = async (currentUserId: string, otherUserId: string) => {
  try {
    const userMsgs = await getMessagesForUser(currentUserId);
    const unreadIds = userMsgs
      .filter(m => m.fromUserId === otherUserId && m.toUserId === currentUserId && !m.read)
      .map(m => m.id);
    if (unreadIds.length > 0) {
      await markMessagesSeen(unreadIds, currentUserId);
    }
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const getNotifications = () => fetchCollection<AppNotification>('notifications');
export const getNotificationsForUser = async (userId: string): Promise<AppNotification[]> => {
  if (!userId) return [];
  const scopeKey = `notifications:user:${userId}`;
  const lastFetched = scopedFetchTimestamps.get(scopeKey) || 0;
  const cached = getCachedCollection<AppNotification>('notifications').filter(n => n.userId === userId);
  if (isReadQuotaBlocked() || (cached.length > 0 && Date.now() - lastFetched < 2 * 60_000)) {
    return cached;
  }
  try {
    const snap = await getDocs(query(collection(db, 'notifications'), where('userId', '==', userId)));
    const items = snap.docs.map(d => d.data() as AppNotification);
    upsertCachedCollection('notifications', items, (n) => n.userId === userId);
    scopedFetchTimestamps.set(scopeKey, Date.now());
    return items;
  } catch (err) {
    handleWriteQuotaError(err, 'read');
    return cached;
  }
};
export const saveNotifications = (notifications: AppNotification[]) => saveCollection('notifications', notifications);

export const addNotifications = async (newNotifs: AppNotification[]) => {
  if (!newNotifs.length) return;
  try {
    const cached = getCachedCollection<AppNotification>('notifications');
    setCachedCollection('notifications', [...cached, ...newNotifs], false);
  } catch {}
  if (isQuotaBlocked()) return;
  try {
    let knownMap = lastSyncedDocs.get('notifications');
    if (!knownMap) {
      knownMap = new Map<string, string>();
      lastSyncedDocs.set('notifications', knownMap);
    }
    for (let i = 0; i < newNotifs.length; i += 400) {
      const chunk = newNotifs.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const n of chunk) {
        const cleaned = deepClean(n);
        batch.set(doc(db, 'notifications', n.id), cleaned, { merge: true });
        knownMap.set(n.id, JSON.stringify(cleaned));
      }
      await batch.commit();
    }
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const markNotificationAsRead = async (notificationId: string) => {
  if (isQuotaBlocked()) return;
  try {
    const docRef = doc(db, 'notifications', notificationId);
    await updateDoc(docRef, { read: true });
  } catch (err) {
    if (!handleWriteQuotaError(err)) {
      console.error("Error marking notification as read:", err);
    }
  }
};

export const subscribeToNotifications = (userId: string, callback: (notifications: AppNotification[]) => void) => {
  if (!userId) return () => {};
  if (isQuotaBlocked()) {
    callback(getCachedCollection<AppNotification>('notifications').filter(n => n.userId === userId));
    return () => {};
  }
  const q = query(collection(db, 'notifications'), where('userId', '==', userId));
  return onSnapshot(q, (snapshot) => {
    const userNotifs = snapshot.docs.map(d => d.data() as AppNotification);
    upsertCachedCollection('notifications', userNotifs, (n) => n.userId === userId);
    callback(userNotifs);
  }, (err) => {
    if (!handleWriteQuotaError(err)) {
      console.warn("Notification subscription error:", err);
    }
  });
};

// Forums have moved to Discord to save Firebase quota. Flip to true when restoring Forums.
export const FORUMS_ENABLED = false;

export const announceForumPostToEveryone = async (post: FAQPost, author: User) => {
  if (!FORUMS_ENABLED) return;
  try {
    const allUsers = await getUsers();
    const newNotifs: AppNotification[] = allUsers.map(user => ({
      id: `notif_forum_${post.id}_${user.id}`,
      userId: user.id,
      type: 'forum_announcement',
      fromUserId: author.id,
      forumPostId: post.id,
      title: post.title,
      message: `📢 New Forum Announcement: "${post.title}"`,
      read: false,
      timestamp: Date.now()
    }));
    await addNotifications(newNotifs);
  } catch (err) {
    console.error("Error announcing forum post to everyone:", err);
  }
};

export const getReports = () => fetchCollection<Report>('reports');
export const getReportsForUser = async (userId: string): Promise<Report[]> => {
  if (!userId) return [];
  const scopeKey = `reports:user:${userId}`;
  const lastFetched = scopedFetchTimestamps.get(scopeKey) || 0;
  const cached = getCachedCollection<Report>('reports').filter(r => r.reporterId === userId);
  if (isReadQuotaBlocked() || (cached.length > 0 && Date.now() - lastFetched < 2 * 60_000)) {
    return cached;
  }
  try {
    const snap = await getDocs(query(collection(db, 'reports'), where('reporterId', '==', userId)));
    const items = snap.docs.map(d => d.data() as Report);
    upsertCachedCollection('reports', items, (r) => r.reporterId === userId);
    scopedFetchTimestamps.set(scopeKey, Date.now());
    return items;
  } catch (err) {
    handleWriteQuotaError(err, 'read');
    return cached;
  }
};
export const saveReports = (reports: Report[]) => saveCollection('reports', reports);

export const addReport = async (report: Omit<Report, 'id'>) => {
  const id = `report_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const fullReport: Report = { ...report, id };
  try {
    const cached = getCachedCollection<Report>('reports');
    setCachedCollection('reports', [...cached, fullReport], false);
  } catch {}
  if (isQuotaBlocked()) return id;
  try {
    const docRef = doc(db, 'reports', id);
    await withTimeout(setDoc(docRef, deepClean(fullReport)), 8000);
    recordCollectionSnapshot('reports', [fullReport]);
    return id;
  } catch (err) {
    handleWriteQuotaError(err);
    console.warn("Report saved locally; remote sync deferred:", err);
    return id;
  }
};

export const resolveReport = async (
  reportId: string,
  adminId: string,
  adminUsername: string,
  notes?: string,
  resolutionStatus: 'resolved' | 'accepted' | 'rejected' = 'resolved',
  reportFallback?: Report
) => {
  let targetReport: Report | undefined = reportFallback;
  try {
    const cached = getCachedCollection<Report>('reports');
    const found = cached.find(r => r.id === reportId);
    if (found) targetReport = { ...found, ...targetReport };
    if (targetReport) {
      const updatedReport: Report = {
        ...targetReport,
        status: resolutionStatus,
        resolvedBy: adminId,
        adminNotes: notes || ''
      };
      const nextList = cached.some(r => r.id === reportId)
        ? cached.map(r => (r.id === reportId ? updatedReport : r))
        : [...cached, updatedReport];
      setCachedCollection('reports', nextList, false);
      recordCollectionSnapshot('reports', [updatedReport]);
    }
  } catch {}

  if (isQuotaBlocked()) return;

  try {
    const docRef = doc(db, 'reports', reportId);
    let existingReport = targetReport;
    if (!existingReport) {
      try {
        const snap = await withTimeout(getDoc(docRef), 5000);
        if (snap && snap.exists()) existingReport = snap.data() as Report;
      } catch {}
    }

    const payload = deepClean({
      ...(existingReport || { id: reportId }),
      status: resolutionStatus,
      resolvedBy: adminId,
      adminNotes: notes || ''
    });

    await withTimeout(setDoc(docRef, payload, { merge: true }), 8000);
    if (payload?.id) {
      recordCollectionSnapshot('reports', [payload]);
    }

    const reporterId = existingReport?.reporterId;
    if (reporterId && reporterId !== 'anonymous') {
      const notifId = `notif_resolved_${reportId}`;
      const notification: AppNotification = {
        id: notifId,
        userId: reporterId,
        type: 'support_resolved',
        fromUserId: adminId,
        title: resolutionStatus === 'rejected' ? 'Report / Support Dismissed' : 'Support Resolved',
        message: resolutionStatus === 'rejected'
          ? `Your report was reviewed by ${adminUsername}.${notes ? ` Moderator Note: ${notes}` : ''}`
          : `Your issue/support has been solved. Solved by: ${adminUsername}.${notes ? ` Moderator Note: ${notes}` : ''}`,
        read: false,
        timestamp: Date.now()
      };
      await withTimeout(addNotifications([notification]), 6000);
    }
  } catch (err) {
    handleWriteQuotaError(err);
    console.warn("Report resolved in local cache; remote Firestore sync deferred:", err);
  }
};

export const getReportById = async (reportId: string): Promise<Report | null> => {
  if (!reportId) return null;
  try {
    const cached = getCachedCollection<Report>('reports');
    const found = cached.find(r => r.id === reportId);
    if (isQuotaBlocked()) return found || null;
    const snap = await withTimeout(getDoc(doc(db, 'reports', reportId)), 5000);
    if (snap.exists()) {
      const r = snap.data() as Report;
      const next = found ? cached.map(x => x.id === reportId ? r : x) : [...cached, r];
      setCachedCollection('reports', next, false);
      return r;
    }
    return found || null;
  } catch (err) {
    handleWriteQuotaError(err);
    return getCachedCollection<Report>('reports').find(r => r.id === reportId) || null;
  }
};

export const subscribeToReport = (reportId: string, callback: (report: Report | null) => void) => {
  if (!reportId) return () => {};
  return onSnapshot(doc(db, 'reports', reportId), (snap) => {
    if (snap.exists()) {
      const rep = snap.data() as Report;
      try {
        const cached = getCachedCollection<Report>('reports');
        const exists = cached.some(r => r.id === reportId);
        setCachedCollection('reports', exists ? cached.map(r => r.id === reportId ? rep : r) : [...cached, rep], false);
      } catch {}
      callback(rep);
    } else {
      callback(null);
    }
  }, (err) => {
    handleWriteQuotaError(err);
  });
};

export const updateReportIntercom = async (
  report: Report,
  staffUser: User,
  updates: { intercomStatus?: 'open' | 'closed'; intercomMuted?: boolean },
  systemContent?: string
): Promise<Report> => {
  const now = Date.now();
  const nextReport: Report = {
    ...report,
    ...updates,
    intercomStaffId: staffUser.id,
    intercomStaffName: staffUser.username || staffUser.handle,
    intercomUpdatedAt: now
  };

  try {
    const cached = getCachedCollection<Report>('reports');
    const exists = cached.some(r => r.id === report.id);
    setCachedCollection('reports', exists ? cached.map(r => r.id === report.id ? nextReport : r) : [...cached, nextReport], false);
    recordCollectionSnapshot('reports', [nextReport]);
  } catch {}

  if (!isQuotaBlocked()) {
    try {
      await withTimeout(setDoc(doc(db, 'reports', report.id), deepClean(nextReport), { merge: true }), 8000);
    } catch (err) {
      handleWriteQuotaError(err);
    }
  }

  if (systemContent) {
    await addMessage({
      id: `sys_ic_${now}_${Math.random().toString(36).slice(2, 6)}`,
      fromUserId: 'system',
      groupId: `intercom_${report.id}`,
      content: systemContent,
      timestamp: now,
      seenBy: [staffUser.id]
    });
  }

  if (updates.intercomStatus === 'open' && report.reporterId && report.reporterId !== 'anonymous' && report.reporterId !== staffUser.id) {
    await addNotifications([{
      id: `notif_intercom_${report.id}_${now}`,
      userId: report.reporterId,
      type: 'intercom',
      fromUserId: staffUser.id,
      reportId: report.id,
      title: 'Staff Intercom Opened',
      message: `${staffUser.username || '@' + staffUser.handle} opened an Intercom DM with you regarding your report.`,
      read: false,
      timestamp: now,
      isImportant: true
    }]);
  }

  return nextReport;
};

export const getAppeals = () => fetchCollection<Appeal>('appeals');
export const saveAppeals = (appeals: Appeal[]) => saveCollection('appeals', appeals);

export const getAuditLogs = () => fetchCollection<AuditLog>('audit_logs');
export const saveAuditLogs = (logs: AuditLog[]) => saveCollection('audit_logs', logs);
export const addAuditLog = async (log: AuditLog) => {
  try {
    const cached = getCachedCollection<AuditLog>('audit_logs').filter(l => l.id !== log.id);
    setCachedCollection('audit_logs', [...cached, log], false);
  } catch {}
  const adminUser = getCachedUserById(log.adminId);
  void sendUpdateLogToGoogleChatHook({
    title: `Audit Log: ${log.action}`,
    category: 'Admin & Moderation Update',
    action: log.action,
    targetId: log.targetId,
    updatedBy: adminUser ? `${adminUser.username} (@${adminUser.handle})` : log.adminId,
    summary: log.details,
    changes: [
      `Action: ${log.action}`,
      `Target ID: ${log.targetId}`,
      `Details: ${log.details}`,
    ],
  });
  if (isQuotaBlocked()) return;
  try {
    const cleaned = deepClean(log);
    await withTimeout(setDoc(doc(db, 'audit_logs', log.id), cleaned, { merge: true }), 6000);
    recordCollectionSnapshot('audit_logs', [log]);
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const deleteVideoFromDB = async (videoId: string) => {
  try {
    const cached = getCachedCollection<Video>('videos');
    if (cached.length > 0) {
      setCachedCollection('videos', cached.filter(v => v.id !== videoId), false);
    }
    const docRef = doc(db, 'videos', videoId);
    await deleteDoc(docRef);
    void sendUpdateLogToGoogleChatHook({
      title: 'Video Deleted',
      category: 'Content Update',
      action: 'delete_video',
      targetId: videoId,
      summary: `Video ${videoId} was permanently deleted.`,
      changes: [`[Deleted] Video ID: ${videoId}`],
    });
  } catch (err) {
    console.error("Error deleting video:", err);
  }
};

export const getStories = () => fetchCollection<Story>('stories');
export const saveStories = (stories: Story[]) => saveCollection('stories', stories);
export const addStory = async (story: Story) => {
  const existing = getCachedCollection<Story>('stories').filter(s => s.id !== story.id);
  setCachedCollection('stories', [story, ...existing].slice(0, STORIES_QUERY_LIMIT), false);
  if (isWriteQuotaBlocked()) return;
  try {
    const dbStory = deepClean(story);
    await setDoc(doc(db, 'stories', story.id), dbStory);
    recordCollectionSnapshot('stories', [dbStory]);
  } catch (err) {
    handleWriteQuotaError(err, 'write');
  }
};
export const markStoryViewed = async (storyId: string, userId: string) => {
  if (isQuotaBlocked()) return;
  try {
    await updateDoc(doc(db, 'stories', storyId), {
      viewers: arrayUnion(userId)
    });
  } catch (err) {
    handleWriteQuotaError(err);
  }
};
export const deleteStoryFromDB = async (storyId: string) => {
  try {
    const cached = getCachedCollection<Story>('stories');
    if (cached.length > 0) {
      setCachedCollection('stories', cached.filter(s => s.id !== storyId), false);
    }
    const docRef = doc(db, 'stories', storyId);
    await deleteDoc(docRef);
  } catch (err) {
    console.error("Error deleting story:", err);
  }
};

export const getFAQCategories = (): Promise<FAQCategory[]> =>
  FORUMS_ENABLED ? fetchCollection<FAQCategory>('faq_categories') : Promise.resolve([]);
export const saveFAQCategories = (cats: FAQCategory[]) =>
  FORUMS_ENABLED ? saveCollection('faq_categories', cats) : Promise.resolve();

export const getFAQPosts = (): Promise<FAQPost[]> =>
  FORUMS_ENABLED ? fetchCollection<FAQPost>('faq_posts') : Promise.resolve([]);
export const saveFAQPosts = (posts: FAQPost[]) =>
  FORUMS_ENABLED ? saveCollection('faq_posts', posts) : Promise.resolve();
export const deleteFAQPostFromDB = async (postId: string) => {
  if (!FORUMS_ENABLED) return;
  try {
    const docRef = doc(db, 'faq_posts', postId);
    await deleteDoc(docRef);
  } catch (err) {
    console.error("Error deleting FAQ post:", err);
  }
};

export const getForumEditRequests = (): Promise<ForumEditRequest[]> =>
  FORUMS_ENABLED ? fetchCollection<ForumEditRequest>('forum_edit_requests') : Promise.resolve([]);
export const saveForumEditRequests = (reqs: ForumEditRequest[]) =>
  FORUMS_ENABLED ? saveCollection('forum_edit_requests', reqs) : Promise.resolve();
export const deleteForumEditRequestFromDB = async (reqId: string) => {
  if (!FORUMS_ENABLED) return;
  try {
    const docRef = doc(db, 'forum_edit_requests', reqId);
    await deleteDoc(docRef);
  } catch (err) {
    console.error("Error deleting forum edit request:", err);
  }
};

export const getCentralProRequests = async (): Promise<CentralProRequest[]> => {
  let reqs: CentralProRequest[] = [];
  
  // 1. Fetch via cached collection helper (honors 10m TTL & quota guard)
  try {
    reqs = [...(await fetchCollection<CentralProRequest>('centralpro_requests'))];
    if (reqs.length > 0) {
      try {
        localStorage.setItem('centralpro_all_requests', JSON.stringify(reqs));
      } catch {}
    }
  } catch (err: any) {
    // Firestore might be restricted or offline
  }

  // 2. Load from localStorage cache
  try {
    const cached = localStorage.getItem('centralpro_all_requests');
    if (cached) {
      const parsed: CentralProRequest[] = JSON.parse(cached);
      parsed.forEach(p => {
        const idx = reqs.findIndex(r => r.id === p.id || r.userId === p.userId);
        if (idx === -1) {
          reqs.push(p);
        } else if (p.status !== 'pending' && reqs[idx].status === 'pending') {
          reqs[idx] = p;
        }
      });
    }
  } catch {}

  // 3. Cross-reference with ALL users from getUsers()!
  // If ANY user has centralProStatus === 'pending', they MUST appear in the CentralPro requests list
  try {
    const users = await getUsers();
    users.forEach(u => {
      if (u.centralProStatus === 'pending') {
        const existing = reqs.find(r => r.userId === u.id);
        if (!existing) {
          const synthesized: CentralProRequest = {
            id: `cp_req_sync_${u.id}`,
            userId: u.id,
            username: u.username,
            handle: u.handle,
            userAvatar: u.avatarUrl,
            plan: u.centralProPlan || 'forever',
            status: 'pending',
            timestamp: Date.now()
          };
          reqs.unshift(synthesized);
        }
      } else if (u.isCentralPro || u.centralProStatus === 'active') {
        const existing = reqs.find(r => r.userId === u.id);
        if (!existing) {
          reqs.push({
            id: `cp_req_sync_${u.id}`,
            userId: u.id,
            username: u.username,
            handle: u.handle,
            userAvatar: u.avatarUrl,
            plan: u.centralProPlan || 'forever',
            status: 'accepted',
            timestamp: Date.now() - 3600000
          });
        }
      }
    });
  } catch {}

  // Sort: pending first, then by timestamp descending
  return reqs.sort((a, b) => {
    if (a.status === 'pending' && b.status !== 'pending') return -1;
    if (b.status === 'pending' && a.status !== 'pending') return 1;
    return (b.timestamp || 0) - (a.timestamp || 0);
  });
};

export const saveCentralProRequests = async (reqs: CentralProRequest[]) => {
  try {
    localStorage.setItem('centralpro_all_requests', JSON.stringify(reqs));
  } catch {}
  await saveCollection('centralpro_requests', reqs);
};

export const requestCentralProVerification = async (user: User, plan: 'monthly' | 'forever') => {
  try {
    const reqId = `cp_req_${Date.now()}_${user.id}`;
    const newReq: CentralProRequest = {
      id: reqId,
      userId: user.id,
      username: user.username,
      handle: user.handle,
      userAvatar: user.avatarUrl,
      plan,
      status: 'pending',
      timestamp: Date.now()
    };

    const existingReqs = await getCentralProRequests();
    const updatedReqs = [newReq, ...existingReqs.filter(r => r.userId !== user.id)];
    await saveCentralProRequests(updatedReqs);

    try {
      // Update user status in Firestore and locally
      await updateUser(user.id, {
        centralProStatus: 'pending',
        centralProPlan: plan
      });
    } catch (userErr) {
      console.warn("Note updating user centralProStatus in Firestore:", userErr);
    }

    try {
      // Notify all staff and owners for priority support
      const allUsers = await getUsers();
      const admins = allUsers.filter(u => u.role === 'owner' || u.role === 'staff');
      const notifs = await getNotifications();

      admins.forEach(admin => {
        notifs.push({
          id: `notif_cp_pri_${Date.now()}_${admin.id}`,
          userId: admin.id,
          type: 'centralpro_update',
          fromUserId: user.id,
          title: '🚨 Priority Support: GalaxyPro Payment Verification',
          message: `@${user.handle} submitted confirmation for ${plan === 'forever' ? '$1 Forever' : '$0.50 Monthly'}. Check Cash App $ZaelLac and verify note @${user.handle}.`,
          read: false,
          timestamp: Date.now(),
          isImportant: true,
          actionButton: {
            text: 'Review in Moderation',
            action: 'open_admin_centralpro'
          }
        });
      });

      await saveNotifications(notifs);
    } catch (notifErr) {
      console.warn("Note dispatching priority support notification:", notifErr);
    }

    return newReq;
  } catch (err) {
    console.error("Error requesting GalaxyPro verification:", err);
    throw err;
  }
};

export const approveCentralProPayment = async (requestId: string, adminUser: User) => {
  try {
    const reqs = await getCentralProRequests();
    const req = reqs.find(r => r.id === requestId);
    if (!req) return;

    req.status = 'accepted';
    req.reviewedBy = adminUser.id;
    req.reviewedAt = Date.now();
    await saveCentralProRequests(reqs);

    // Update user in Firestore
    await updateUser(req.userId, {
      isCentralPro: true,
      centralProStatus: 'active',
      centralProPlan: req.plan
    });

    // Notify user with welcome message and perks
    const notifs = await getNotifications();
    notifs.push({
      id: `notif_cp_welcome_${Date.now()}_${req.userId}`,
      userId: req.userId,
      type: 'centralpro_update',
      fromUserId: adminUser.id,
      title: '🚀 GalaxyPro Activated!',
      message: 'You are part of the GalaxyPro Community — Welcome!! Here are your perks: Custom Profile Banner, Multiple Display Name Fonts, All Verified Perks, and the Cosmic GalaxyPro Rocket Badge!',
      read: false,
      timestamp: Date.now(),
      isImportant: true
    });
    await saveNotifications(notifs);
  } catch (err) {
    console.error("Error approving GalaxyPro payment:", err);
    throw err;
  }
};

export const declineCentralProPayment = async (requestId: string, adminUser: User) => {
  try {
    const reqs = await getCentralProRequests();
    const req = reqs.find(r => r.id === requestId);
    if (!req) return;

    req.status = 'declined';
    req.reviewedBy = adminUser.id;
    req.reviewedAt = Date.now();
    await saveCentralProRequests(reqs);

    // Update user status
    await updateUser(req.userId, {
      centralProStatus: 'declined'
    });

    // Notify user that payment was declined
    const notifs = await getNotifications();
    notifs.push({
      id: `notif_cp_declined_${Date.now()}_${req.userId}`,
      userId: req.userId,
      type: 'centralpro_update',
      fromUserId: adminUser.id,
      title: '⚠️ GalaxyPro Payment Declined',
      message: 'Your GalaxyPro payment was declined. We could not verify your Cash App payment. Please ensure you put your username in the note or contact support.',
      read: false,
      timestamp: Date.now(),
      isImportant: true
    });
    await saveNotifications(notifs);
  } catch (err) {
    console.error("Error declining GalaxyPro payment:", err);
    throw err;
  }
};

export const getSneakPeeks = (): Promise<SneakPeek[]> =>
  FORUMS_ENABLED ? fetchCollection<SneakPeek>('sneak_peeks') : Promise.resolve([]);

export const saveSneakPeek = async (peek: SneakPeek) => {
  if (!FORUMS_ENABLED) return;
  try {
    const cleaned = deepClean(peek);
    const docRef = doc(db, 'sneak_peeks', peek.id);
    await setDoc(docRef, cleaned);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `sneak_peeks/${peek.id}`);
  }
};

export const saveSneakPeeks = async (peeks: SneakPeek[]) => {
  if (!FORUMS_ENABLED || peeks.length === 0) return;
  await saveCollection('sneak_peeks', peeks);
};

export const deleteSneakPeekFromDB = async (peekId: string) => {
  if (!FORUMS_ENABLED) return;
  try {
    const docRef = doc(db, 'sneak_peeks', peekId);
    await deleteDoc(docRef);
  } catch (err) {
    console.error("Error deleting sneak peek:", err);
    handleFirestoreError(err, OperationType.DELETE, `sneak_peeks/${peekId}`);
  }
};
export const subscribeToSneakPeeks = (callback: (peeks: SneakPeek[]) => void) => {
  if (!FORUMS_ENABLED) {
    callback([]);
    return () => {};
  }
  return onSnapshot(collection(db, 'sneak_peeks'), (snapshot) => {
    callback(snapshot.docs.map(doc => doc.data() as SneakPeek));
  }, (err) => {
    if (!handleWriteQuotaError(err)) {
      console.warn("Sneak peeks subscription warning:", err);
    }
  });
};

const APP_SETTINGS_CACHE_KEY = 'ct_cache_app_settings';

export type FirebaseFeatureKey =
  | 'chat'
  | 'voice_video_calls'
  | 'live_streams'
  | 'video_uploads_stories'
  | 'video_comments_likes'
  | 'profiles_follow'
  | 'forums_announcements'
  | 'support_reports'
  | 'explore_search';

export const FIREBASE_OUTAGE_MESSAGE =
  'Server has an outage/overflow data-usage, Please atleast wait until the staff fixes this, may take 24 hours';

export const FIREBASE_FEATURE_PARTS: Array<{
  key: FirebaseFeatureKey;
  label: string;
  pathHint: string;
  description: string;
}> = [
  {
    key: 'chat',
    label: 'Chat & Direct Messages',
    pathHint: '/messages/:handle, Group Chats & Intercom DMs',
    description: 'Pressing Send shows a red outage message visible only to the sender and skips delivery.'
  },
  {
    key: 'voice_video_calls',
    label: 'Voice & Video Calls',
    pathHint: '1-on-1 Calls & Group Voice Rooms',
    description: 'Blocks starting voice/video calls or joining group voice rooms.'
  },
  {
    key: 'live_streams',
    label: 'LIVE Streams & Live Chat',
    pathHint: '/live & /live/:streamId',
    description: 'Blocks starting broadcasts, live chat messages, reactions, and live polls.'
  },
  {
    key: 'video_uploads_stories',
    label: 'Video Uploads & 24h Stories',
    pathHint: '/upload & Stories Bar',
    description: 'Blocks publishing new feed videos, images, and 24-hour stories.'
  },
  {
    key: 'video_comments_likes',
    label: 'Video Comments, Likes & Bookmarks',
    pathHint: 'For You / Following Feed Actions',
    description: 'Blocks posting comments, toggling likes, and saving bookmarks.'
  },
  {
    key: 'profiles_follow',
    label: 'Profiles, Edits & Following',
    pathHint: '/profile/:handle',
    description: 'Blocks following/unfollowing users, editing profiles, and submitting appeals.'
  },
  {
    key: 'support_reports',
    label: 'Support & Bug Reports',
    pathHint: 'Support Modal & Video Report Modal',
    description: 'Blocks submitting new support tickets and bug/video reports.'
  },
  {
    key: 'explore_search',
    label: 'Explore & Live Search',
    pathHint: '/explore',
    description: 'Blocks Explore search queries and live creator discovery.'
  }
];

export interface GlobalAppSettings {
  useCache: boolean;
  youtubeApiKeyIndex: number;
  serverCrashed: boolean;
  gamesAppsCrashed: boolean;
  siteShutdownMode?: 'off' | 'invited' | 'full';
  siteShutdownPin?: string;
  siteShutdownAt?: number;
  windows11Mode?: boolean;
  windows11UpdatedAt?: number;
  firebaseShutdownEnabled?: boolean;
  firebaseDisabledParts?: Partial<Record<FirebaseFeatureKey, boolean>>;
}

const getDefaultAppSettings = (): GlobalAppSettings => ({
  useCache: true,
  youtubeApiKeyIndex: 0,
  serverCrashed: false,
  gamesAppsCrashed: false,
  siteShutdownMode: 'off',
  siteShutdownPin: '',
  siteShutdownAt: 0,
  windows11Mode: false,
  windows11UpdatedAt: 0,
  firebaseShutdownEnabled: false,
  firebaseDisabledParts: {}
});

export const getCachedAppSettings = (): GlobalAppSettings => {
  try {
    const raw = localStorage.getItem(APP_SETTINGS_CACHE_KEY);
    if (raw) {
      return { ...getDefaultAppSettings(), ...JSON.parse(raw) };
    }
  } catch {}
  return getDefaultAppSettings();
};

export const isFirebasePartShutDown = (
  settings: GlobalAppSettings | null | undefined,
  part: FirebaseFeatureKey
): boolean => {
  return Boolean(settings?.firebaseShutdownEnabled && settings?.firebaseDisabledParts?.[part]);
};

export const isFirebasePartDisabledNow = (part: FirebaseFeatureKey): boolean => {
  return isFirebasePartShutDown(getCachedAppSettings(), part);
};

const APP_SETTINGS_TS_KEY = 'ct_app_settings_ts';

const setCachedAppSettings = (settings: GlobalAppSettings, updateTimestamp = true) => {
  try {
    localStorage.setItem(APP_SETTINGS_CACHE_KEY, JSON.stringify(settings));
    if (updateTimestamp) {
      setStoredTimestamp(APP_SETTINGS_TS_KEY, Date.now());
    }
  } catch {}
};

export const getAppSettings = async (): Promise<GlobalAppSettings> => {
  const fallback = getCachedAppSettings();
  const lastFetched = getStoredTimestamp(APP_SETTINGS_TS_KEY);
  if (isReadQuotaBlocked() || (lastFetched > 0 && Date.now() - lastFetched < 10 * 60_000)) {
    return fallback;
  }
  try {
    const docRef = doc(db, 'app_settings', 'global');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const merged = { ...getDefaultAppSettings(), ...snap.data() } as GlobalAppSettings;
      setCachedAppSettings(merged, true);
      return merged;
    }
    return fallback;
  } catch (err) {
    if (!handleWriteQuotaError(err, 'read')) {
      console.error("Error fetching app settings:", err);
    }
    return fallback;
  }
};

export const saveAppSettings = async (settings: Partial<GlobalAppSettings> & { useCache: boolean }) => {
  const previous = getCachedAppSettings();
  const merged: GlobalAppSettings = {
    ...previous,
    ...settings
  };

  const settingChanges: GoogleSpaceChangeEntry[] = [];
  const topKeys: (keyof GlobalAppSettings)[] = [
    'useCache',
    'youtubeApiKeyIndex',
    'serverCrashed',
    'gamesAppsCrashed',
    'siteShutdownMode',
    'siteShutdownPin',
    'windows11Mode',
    'firebaseShutdownEnabled',
  ];
  for (const key of topKeys) {
    if (previous[key] !== merged[key]) {
      settingChanges.push({
        field: String(key),
        before: key === 'siteShutdownPin' ? (previous[key] ? '(set)' : '(empty)') : previous[key],
        after: key === 'siteShutdownPin' ? (merged[key] ? '(updated)' : '(cleared)') : merged[key],
      });
    }
  }
  const prevParts = previous.firebaseDisabledParts || {};
  const nextParts = merged.firebaseDisabledParts || {};
  const allPartKeys = new Set([...Object.keys(prevParts), ...Object.keys(nextParts)]) as Set<FirebaseFeatureKey>;
  for (const partKey of allPartKeys) {
    if (Boolean(prevParts[partKey]) !== Boolean(nextParts[partKey])) {
      settingChanges.push({
        field: `firebaseDisabledParts.${partKey}`,
        before: Boolean(prevParts[partKey]),
        after: Boolean(nextParts[partKey]),
      });
    }
  }

  setCachedAppSettings(merged);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ct-app-settings-updated', { detail: merged }));
  }

  if (settingChanges.length > 0) {
    const publicStatusItems: string[] = [];
    if (previous.siteShutdownMode !== merged.siteShutdownMode) {
      publicStatusItems.push(
        merged.siteShutdownMode
          ? 'GalaxyTok is temporarily closed for scheduled maintenance.'
          : 'GalaxyTok maintenance is finished and the site is back online!'
      );
    }
    if (previous.gamesAppsCrashed !== merged.gamesAppsCrashed) {
      publicStatusItems.push(
        merged.gamesAppsCrashed
          ? 'Games & Apps are temporarily unavailable while we fix an issue.'
          : 'Games & Apps are back online and ready to play!'
      );
    }
    if (previous.serverCrashed !== merged.serverCrashed) {
      publicStatusItems.push(
        merged.serverCrashed
          ? 'Some GalaxyTok services are experiencing temporary downtime.'
          : 'All GalaxyTok services are restored and running normally!'
      );
    }
    if (previous.firebaseShutdownEnabled !== merged.firebaseShutdownEnabled) {
      publicStatusItems.push(
        merged.firebaseShutdownEnabled
          ? 'Live cloud features are temporarily paused for maintenance.'
          : 'Live cloud features are back up and running!'
      );
    }

    void sendUpdateLogToGoogleChatHook({
      title: 'Platform Settings Updated',
      category: 'Site Settings',
      action: 'save_app_settings',
      targetId: 'app_settings/global',
      summary: `Updated ${settingChanges.length} platform setting(s).`,
      changes: settingChanges,
      audience: publicStatusItems.length > 0 ? 'both' : 'dev',
      publicTitle: 'GalaxyTok Service Status Update',
      publicItems: publicStatusItems,
    });
  }

  if (isWriteQuotaBlocked()) return;
  try {
    const docRef = doc(db, 'app_settings', 'global');
    await setDoc(docRef, deepClean(merged), { merge: true });
  } catch (err) {
    if (!handleWriteQuotaError(err, 'write')) {
      console.error("Error saving app settings:", err);
    }
  }
};

export const subscribeToAppSettings = (callback: (settings: GlobalAppSettings) => void) => {
  const onLocalUpdate = (e: Event) => {
    const detail = (e as CustomEvent)?.detail;
    if (detail) {
      callback({ ...getDefaultAppSettings(), ...detail });
    } else {
      callback(getCachedAppSettings());
    }
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === APP_SETTINGS_CACHE_KEY) {
      callback(getCachedAppSettings());
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('ct-app-settings-updated', onLocalUpdate);
    window.addEventListener('storage', onStorage);
  }

  if (isQuotaBlocked()) {
    callback(getCachedAppSettings());
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('ct-app-settings-updated', onLocalUpdate);
        window.removeEventListener('storage', onStorage);
      }
    };
  }

  const unsubFirestore = onSnapshot(doc(db, 'app_settings', 'global'), (docSnap) => {
    if (docSnap.exists()) {
      const merged = { ...getDefaultAppSettings(), ...docSnap.data() } as GlobalAppSettings;
      setCachedAppSettings(merged);
      callback(merged);
    } else {
      callback(getCachedAppSettings());
    }
  }, (err) => {
    handleWriteQuotaError(err);
    callback(getCachedAppSettings());
  });

  return () => {
    unsubFirestore();
    if (typeof window !== 'undefined') {
      window.removeEventListener('ct-app-settings-updated', onLocalUpdate);
      window.removeEventListener('storage', onStorage);
    }
  };
};

export const clearDb = async () => {};

// WebRTC Signaling Helpers
export const createCall = async (callId: string, callerId: string, receiverId: string, offer: any, extraData: Record<string, any> = {}): Promise<boolean> => {
  if (isQuotaBlocked()) return false;
  try {
    const docRef = doc(db, 'calls', callId);
    await setDoc(docRef, deepClean({
      id: callId,
      callerId,
      receiverId,
      status: 'initiating',
      offer,
      timestamp: Date.now(),
      ...extraData
    }), { merge: true });
    return true;
  } catch (err) {
    if (!handleWriteQuotaError(err)) {
      console.warn('Error creating call:', err);
    }
    return false;
  }
};

export const updateCall = async (callId: string, data: any) => {
  if (!callId || isQuotaBlocked()) return;
  try {
    const docRef = doc(db, 'calls', callId);
    await setDoc(docRef, deepClean(data), { merge: true });
  } catch (err) {
    if (!handleWriteQuotaError(err)) {
      console.warn('Error updating call:', err);
    }
  }
};

export const addIceCandidate = async (callId: string, side: 'caller' | 'receiver', candidate: any) => {
  if (!callId || !candidate || isQuotaBlocked()) return;
  try {
    const docRef = doc(db, 'calls', callId);
    await setDoc(docRef, {
      [`${side}Candidates`]: arrayUnion(deepClean(candidate))
    }, { merge: true });
  } catch (err) {
    if (!handleWriteQuotaError(err)) {
      console.warn('Error adding ICE candidate:', err);
    }
  }
};

export const deleteCall = async (callId: string) => {
  if (!callId || isQuotaBlocked()) return;
  try {
    const docRef = doc(db, 'calls', callId);
    await deleteDoc(docRef);
  } catch (err) {
    handleWriteQuotaError(err);
  }
};

export const getGameData = async (userId: string, gameId: string): Promise<string | null> => {
  try {
    const id = `${userId}_${gameId}`;
    const docRef = doc(db, 'game_data', id);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return (snap.data() as GameData).data;
    }
    return null;
  } catch (err) {
    console.error("Error fetching game data:", err);
    return null;
  }
};

export const saveGameData = async (userId: string, gameId: string, data: string) => {
  try {
    const id = `${userId}_${gameId}`;
    const docRef = doc(db, 'game_data', id);
    await setDoc(docRef, {
      id,
      userId,
      gameId,
      data,
      updatedAt: Date.now()
    });
  } catch (err) {
    console.error("Error saving game data:", err);
    handleFirestoreError(err, OperationType.WRITE, `game_data/${userId}_${gameId}`);
  }
};

export const createWatchParty = async (hostId: string, currentVideoId: string, groupId?: string): Promise<string> => {
  try {
    const partyId = Math.random().toString(36).substr(2, 9);
    const partyRef = doc(db, 'watch_parties', partyId);
    const partyData: WatchParty = {
      id: partyId,
      hostId,
      groupId,
      currentVideoId,
      participants: [hostId],
      status: 'playing',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    await setDoc(partyRef, partyData);
    return partyId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'watch_parties');
    return '';
  }
};

export const updateWatchPartyState = async (partyId: string, updates: Partial<WatchParty>) => {
  try {
    const partyRef = doc(db, 'watch_parties', partyId);
    await updateDoc(partyRef, {
      ...updates,
      updatedAt: Date.now()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `watch_parties/${partyId}`);
  }
};

export const subscribeToWatchParty = (partyId: string, callback: (party: WatchParty | null) => void) => {
  const partyRef = doc(db, 'watch_parties', partyId);
  return onSnapshot(partyRef, (snap) => {
    if (snap.exists()) {
      callback(snap.data() as WatchParty);
    } else {
      callback(null);
    }
  }, (err) => {
    handleFirestoreError(err, OperationType.GET, `watch_parties/${partyId}`);
  });
};

export const subscribeToWatchPartiesByGroup = (groupId: string, callback: (parties: WatchParty[]) => void) => {
  if (!groupId || isQuotaBlocked()) return () => {};
  const q = query(collection(db, 'watch_parties'), where('groupId', '==', groupId));
  return onSnapshot(q, (snap) => {
    const parties = snap.docs.map(d => d.data() as WatchParty);
    callback(parties);
  }, (err) => {
    handleWriteQuotaError(err);
  });
};

export const joinWatchParty = async (partyId: string, userId: string) => {
  try {
    const partyRef = doc(db, 'watch_parties', partyId);
    await updateDoc(partyRef, {
      participants: arrayUnion(userId),
      updatedAt: Date.now()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `watch_parties/${partyId}`);
  }
};

// Call Management
export const initiateCall = async (callerId: string, receiverId: string, type: 'voice' | 'video' = 'voice') => {
  try {
    const callId = Math.random().toString(36).substr(2, 9);
    const callRef = doc(db, 'calls', callId);
    const callData: Call = {
      id: callId,
      callerId,
      receiverId,
      type,
      status: 'offering',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    await setDoc(callRef, callData);

    // Create notification for receiver
    const notifId = `notif_call_${callId}`;
    const notif: AppNotification = {
      id: notifId,
      userId: receiverId,
      fromUserId: callerId,
      type: 'call',
      callId,
      title: 'Incoming Call',
      message: `You have an incoming ${type} call`,
      read: false,
      timestamp: Date.now()
    };
    await saveNotifications([notif]);

    return callId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'calls');
    return '';
  }
};

export const updateCallStatus = async (callId: string, status: Call['status'], extra?: Partial<Call>) => {
  try {
    const callRef = doc(db, 'calls', callId);
    await updateDoc(callRef, deepClean({
      ...extra,
      status,
      updatedAt: Date.now()
    }));

    // If answered or declined, mark call notification as read or delete it
    if (status === 'answered' || status === 'declined') {
      const notifId = `notif_call_${callId}`;
      const notifRef = doc(db, 'notifications', notifId);
      const snap = await getDoc(notifRef);
      if (snap.exists()) {
        await updateDoc(notifRef, { read: true });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `calls/${callId}`);
  }
};

export const subscribeToIncomingCalls = (userId: string, callback: (calls: Call[]) => void) => {
  if (!userId || isQuotaBlocked()) return () => {};
  const q = query(collection(db, 'calls'), where('receiverId', '==', userId));
  return onSnapshot(q, (snap) => {
    const calls = snap.docs
      .map(d => d.data() as Call)
      .filter(c => c.status === 'offering');
    callback(calls);
  }, (err) => {
    handleWriteQuotaError(err);
  });
};

export const subscribeToCall = (callId: string, callback: (call: Call | null) => void) => {
  const callRef = doc(db, 'calls', callId);
  return onSnapshot(callRef, (snap) => {
    if (snap.exists()) {
      callback(snap.data() as Call);
    } else {
      callback(null);
    }
  }, (err) => {
    // Suppress connection warning
  });
};

// ==========================================
// LIVE STREAMING & LIVE CHAT / WEBRTC
// Stored inside watch_parties / messages / calls to match active Firestore rules
// ==========================================

const LIVE_STREAM_MAX_AGE_MS = 6 * 60 * 60 * 1000;

export const getLiveRtcDocId = (streamId: string, viewerId: string) => {
  return `live_rtc_${streamId}__${viewerId}`;
};

export const subscribeToLiveStreams = (callback: (streams: LiveStream[]) => void) => {
  // Emit cached live streams immediately while Firestore connects cleanly across any WiFi/network
  try {
    const cached = JSON.parse(localStorage.getItem('ct_cache_live_streams') || '[]') as LiveStream[];
    if (cached.length > 0) {
      callback(cached.filter(s => s.status === 'live'));
    }
  } catch {}

  let stopped = false;
  let receivedServerSnap = false;
  let hasRestData = false;
  let fallbackTimer: ReturnType<typeof setInterval> | undefined;

  const filterAndEmit = (rawItems: any[]) => {
    const now = Date.now();
    const streams = rawItems
      .filter((d): d is LiveStream => Boolean(d?.isLiveStream) && d.status === 'live' && (now - (d.updatedAt || d.startedAt || now) < LIVE_STREAM_MAX_AGE_MS))
      .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
    try {
      localStorage.setItem('ct_cache_live_streams', JSON.stringify(streams));
    } catch {}
    if (!stopped) callback(streams);
  };

  const pollViaRest = async () => {
    if (stopped || isReadQuotaBlocked()) return;
    try {
      const rows = await restRunQueryEqual<any>('watch_parties', 'status', 'live');
      hasRestData = true;
      filterAndEmit(rows);
    } catch {}
  };

  const startFallbackPolling = () => {
    if (fallbackTimer || stopped) return;
    fallbackTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (isReadQuotaBlocked()) return;
      void pollViaRest();
    }, 30_000);
  };

  // If onSnapshot stalls silently on home WiFi without calling error callback, fall back to REST polling
  const stallAssist = setTimeout(() => {
    if (!stopped && !receivedServerSnap && !isReadQuotaBlocked()) {
      void pollViaRest();
      startFallbackPolling();
    }
  }, 4000);

  const q = query(collection(db, 'watch_parties'), where('status', '==', 'live'));
  const unsub = onSnapshot(q, (snap) => {
    const isFromCache = Boolean(snap.metadata?.fromCache);
    // Do not let an empty/stale IndexedDB cache snapshot wipe out fresher REST results or disable REST fallback
    if (isFromCache && hasRestData) return;
    if (isFromCache && snap.empty) return;
    if (!isFromCache) {
      receivedServerSnap = true;
      if (fallbackTimer) {
        clearInterval(fallbackTimer);
        fallbackTimer = undefined;
      }
    }
    filterAndEmit(snap.docs.map(d => d.data()));
  }, (err) => {
    handleWriteQuotaError(err, 'read');
    if (!stopped) {
      void pollViaRest();
      startFallbackPolling();
    }
  });

  return () => {
    stopped = true;
    clearTimeout(stallAssist);
    if (fallbackTimer) clearInterval(fallbackTimer);
    unsub();
  };
};

export const subscribeToLiveStream = (streamId: string, callback: (stream: LiveStream | null) => void) => {
  if (!streamId) return () => {};
  let stopped = false;
  let receivedServerSnap = false;
  let hasRestData = false;
  let fallbackTimer: ReturnType<typeof setInterval> | undefined;

  const pollViaRest = async () => {
    if (stopped || isReadQuotaBlocked()) return;
    try {
      const data = await restGetDoc<any>('watch_parties', streamId);
      hasRestData = true;
      if (!stopped) {
        callback(data?.isLiveStream ? (data as LiveStream) : null);
      }
    } catch {}
  };

  const startFallbackPolling = () => {
    if (fallbackTimer || stopped) return;
    fallbackTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void pollViaRest();
    }, 3000);
  };

  void pollViaRest();
  const stallAssist = setTimeout(() => {
    if (!stopped && !receivedServerSnap) {
      startFallbackPolling();
    }
  }, 3500);

  const unsub = onSnapshot(doc(db, 'watch_parties', streamId), (snap) => {
    const isFromCache = Boolean(snap.metadata?.fromCache);
    if (isFromCache && hasRestData) return;
    if (isFromCache && !snap.exists()) return;
    if (!isFromCache) {
      receivedServerSnap = true;
      if (fallbackTimer) {
        clearInterval(fallbackTimer);
        fallbackTimer = undefined;
      }
    }
    if (snap.exists()) {
      const data = snap.data() as any;
      if (data?.isLiveStream) {
        callback(data as LiveStream);
        return;
      }
    }
    callback(null);
  }, (err) => {
    handleWriteQuotaError(err, 'read');
    if (!stopped) {
      void pollViaRest();
      startFallbackPolling();
    }
  });

  return () => {
    stopped = true;
    clearTimeout(stallAssist);
    if (fallbackTimer) clearInterval(fallbackTimer);
    unsub();
  };
};

export const createLiveStream = async (stream: LiveStream) => {
  if (isWriteQuotaBlocked()) {
    throw new Error('Server write limit reached right now. Please try again in a minute.');
  }
  const cleaned = deepClean(stream);
  try {
    await withTimeout(setDoc(doc(db, 'watch_parties', stream.id), cleaned), 5000);
  } catch (err) {
    if (isQuotaError(err)) {
      handleWriteQuotaError(err, 'write');
      throw err;
    }
    await restPatchDoc('watch_parties', stream.id, cleaned);
  }
};

export const updateLiveStream = async (streamId: string, updates: Partial<LiveStream>) => {
  if (!streamId || isWriteQuotaBlocked()) return;
  const cleaned = deepClean({ ...updates, updatedAt: Date.now() });
  try {
    await withTimeout(updateDoc(doc(db, 'watch_parties', streamId), cleaned), 5000);
  } catch (err) {
    if (handleWriteQuotaError(err, 'write')) return;
    try {
      await restPatchDoc('watch_parties', streamId, cleaned, Object.keys(cleaned));
    } catch {}
  }
};

export const joinLiveStream = async (streamId: string, viewerId: string) => {
  if (!streamId || !viewerId || isWriteQuotaBlocked()) return;
  try {
    await withTimeout(updateDoc(doc(db, 'watch_parties', streamId), {
      viewers: arrayUnion(viewerId),
      updatedAt: Date.now()
    }), 5000);
  } catch (err) {
    if (handleWriteQuotaError(err, 'write')) return;
    try {
      await restArrayTransform('watch_parties', streamId, 'viewers', 'union', viewerId, { updatedAt: Date.now() });
    } catch {}
  }
};

export const leaveLiveStream = async (streamId: string, viewerId: string) => {
  if (!streamId || !viewerId || isWriteQuotaBlocked()) return;
  try {
    await withTimeout(updateDoc(doc(db, 'watch_parties', streamId), {
      viewers: arrayRemove(viewerId)
    }), 5000);
  } catch (err) {
    if (handleWriteQuotaError(err, 'write')) return;
    try {
      await restArrayTransform('watch_parties', streamId, 'viewers', 'remove', viewerId);
    } catch {}
  }
};

export const sendLiveReaction = async (streamId: string, emoji: string, senderName: string) => {
  if (!streamId || isWriteQuotaBlocked()) return;
  try {
    await updateDoc(doc(db, 'watch_parties', streamId), {
      likes: increment(1),
      recentReaction: {
        id: `rx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        emoji,
        senderName,
        timestamp: Date.now()
      }
    });
  } catch (err) {
    handleWriteQuotaError(err, 'write');
  }
};

export const voteLivePoll = async (streamId: string, userId: string, optionIndex: number) => {
  if (!streamId || !userId || isWriteQuotaBlocked()) return;
  try {
    await updateDoc(doc(db, 'watch_parties', streamId), {
      [`poll.votes.${userId}`]: optionIndex,
      updatedAt: Date.now()
    });
  } catch (err) {
    handleWriteQuotaError(err, 'write');
  }
};

export const cleanupLiveRtcForViewer = async (streamId: string, viewerId: string) => {
  if (!streamId || !viewerId || isWriteQuotaBlocked()) return;
  try {
    await deleteDoc(doc(db, 'calls', getLiveRtcDocId(streamId, viewerId)));
  } catch (err) {
    handleWriteQuotaError(err, 'write');
  }
};

export const endLiveStream = async (streamId: string) => {
  if (!streamId || isWriteQuotaBlocked()) return;
  try {
    await withTimeout(updateDoc(doc(db, 'watch_parties', streamId), {
      status: 'ended',
      updatedAt: Date.now()
    }), 5000);
  } catch (err) {
    if (!handleWriteQuotaError(err, 'write')) {
      try {
        await restPatchDoc('watch_parties', streamId, { status: 'ended', updatedAt: Date.now() }, ['status', 'updatedAt']);
      } catch {}
    }
  }
  try {
    const snap = await getDocs(query(collection(db, 'calls'), where('streamId', '==', streamId)));
    const toDelete = snap.docs.filter(d => {
      const data = d.data() as any;
      return data?.status === 'live_rtc' && data?.streamId === streamId;
    });
    for (const d of toDelete) {
      await deleteDoc(doc(db, 'calls', d.id));
    }
  } catch {}
};

export const subscribeToLiveChat = (streamId: string, callback: (messages: Message[]) => void) => {
  const channelId = `live_chat_${streamId}`;
  if (!streamId) return () => {};
  let stopped = false;
  let receivedServerSnap = false;
  let hasRestData = false;
  let fallbackTimer: ReturnType<typeof setInterval> | undefined;

  const pollViaRest = async () => {
    if (stopped || isReadQuotaBlocked()) return;
    try {
      const rows = await restRunQueryEqual<Message>('messages', 'groupId', channelId);
      hasRestData = true;
      if (!stopped) {
        callback(rows.sort((a, b) => a.timestamp - b.timestamp));
      }
    } catch {}
  };

  const startFallbackPolling = () => {
    if (fallbackTimer || stopped) return;
    fallbackTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void pollViaRest();
    }, 3000);
  };

  const stallAssist = setTimeout(() => {
    if (!stopped && !receivedServerSnap) {
      void pollViaRest();
      startFallbackPolling();
    }
  }, 3500);

  const q = query(collection(db, 'messages'), where('groupId', '==', channelId));
  const unsub = onSnapshot(q, (snapshot) => {
    const isFromCache = Boolean(snapshot.metadata?.fromCache);
    if (isFromCache && hasRestData) return;
    if (isFromCache && snapshot.empty) return;
    if (!isFromCache) {
      receivedServerSnap = true;
      if (fallbackTimer) {
        clearInterval(fallbackTimer);
        fallbackTimer = undefined;
      }
    }
    const msgs = snapshot.docs
      .map(d => d.data() as Message)
      .sort((a, b) => a.timestamp - b.timestamp);
    callback(msgs);
  }, (err) => {
    handleWriteQuotaError(err, 'read');
    if (!stopped) {
      void pollViaRest();
      startFallbackPolling();
    }
  });

  return () => {
    stopped = true;
    clearTimeout(stallAssist);
    if (fallbackTimer) clearInterval(fallbackTimer);
    unsub();
  };
};

export const sendLiveChatMessage = async (streamId: string, msg: Message) => {
  return addMessage({
    ...msg,
    groupId: `live_chat_${streamId}`
  });
};

export const subscribeToLiveRtcHost = (streamId: string, callback: (signals: LiveRtcSignal[]) => void) => {
  if (!streamId) return () => {};
  let stopped = false;
  let receivedServerSnap = false;
  let fallbackTimer: ReturnType<typeof setInterval> | undefined;

  const pollViaRest = async () => {
    if (stopped || isReadQuotaBlocked()) return;
    try {
      const rows = await restRunQueryEqual<any>('calls', 'streamId', streamId);
      const signals = rows.filter((d): d is LiveRtcSignal => d?.status === 'live_rtc' && d.streamId === streamId);
      if (!stopped && signals.length > 0) callback(signals);
    } catch {}
  };

  const startFallbackPolling = () => {
    if (fallbackTimer || stopped) return;
    fallbackTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void pollViaRest();
    }, 2500);
  };

  const stallAssist = setTimeout(() => {
    if (!stopped && !receivedServerSnap) {
      void pollViaRest();
      startFallbackPolling();
    }
  }, 3000);

  const q = query(collection(db, 'calls'), where('streamId', '==', streamId));
  const unsub = onSnapshot(q, (snap) => {
    const isFromCache = Boolean(snap.metadata?.fromCache);
    if (!isFromCache) {
      receivedServerSnap = true;
      if (fallbackTimer) {
        clearInterval(fallbackTimer);
        fallbackTimer = undefined;
      }
    }
    const signals = snap.docs
      .map(d => d.data() as any)
      .filter((d): d is LiveRtcSignal => d?.status === 'live_rtc' && d.streamId === streamId);
    if (!isFromCache || signals.length > 0) {
      callback(signals);
    }
  }, (err) => {
    handleWriteQuotaError(err, 'read');
    if (!stopped) {
      void pollViaRest();
      startFallbackPolling();
    }
  });

  return () => {
    stopped = true;
    clearTimeout(stallAssist);
    if (fallbackTimer) clearInterval(fallbackTimer);
    unsub();
  };
};

export const subscribeToLiveRtcViewer = (streamId: string, viewerId: string, callback: (signal: LiveRtcSignal | null) => void) => {
  if (!streamId || !viewerId) return () => {};
  const docId = getLiveRtcDocId(streamId, viewerId);
  let stopped = false;
  let receivedServerOffer = false;
  let fallbackTimer: ReturnType<typeof setInterval> | undefined;

  const pollViaRest = async () => {
    if (stopped || isReadQuotaBlocked()) return;
    try {
      const sig = await restGetDoc<LiveRtcSignal>('calls', docId);
      if (!stopped && sig) {
        callback(sig);
      }
    } catch {}
  };

  // Backup timer if WebChannel stalls silently before delivering the initial offer on home WiFi
  const initialAssist = setTimeout(() => {
    if (!stopped && !receivedServerOffer && !fallbackTimer) {
      void pollViaRest();
      fallbackTimer = setInterval(() => {
        if (stopped) return;
        void pollViaRest();
      }, 2500);
    }
  }, 3000);

  const unsub = onSnapshot(doc(db, 'calls', docId), (snap) => {
    const isFromCache = Boolean(snap.metadata?.fromCache);
    if (snap.exists()) {
      const sig = snap.data() as LiveRtcSignal;
      if (!isFromCache && sig?.offer?.sdp) {
        receivedServerOffer = true;
        if (fallbackTimer) {
          clearInterval(fallbackTimer);
          fallbackTimer = undefined;
        }
      }
      callback(sig);
    } else if (!isFromCache) {
      callback(null);
    }
  }, (err) => {
    handleWriteQuotaError(err, 'read');
    if (!fallbackTimer && !stopped) {
      void pollViaRest();
      fallbackTimer = setInterval(() => {
        if (stopped) return;
        void pollViaRest();
      }, 2500);
    }
  });

  return () => {
    stopped = true;
    clearTimeout(initialAssist);
    if (fallbackTimer) clearInterval(fallbackTimer);
    unsub();
  };
};

export const sendLiveRtcOffer = async (streamId: string, hostId: string, viewerId: string, offer: any) => {
  if (isWriteQuotaBlocked()) return;
  const docId = getLiveRtcDocId(streamId, viewerId);
  const payload = deepClean({
    id: docId,
    status: 'live_rtc',
    streamId,
    hostId,
    viewerId,
    offer,
    answer: null,
    hostCandidates: [],
    viewerCandidates: [],
    updatedAt: Date.now()
  });
  try {
    await withTimeout(setDoc(doc(db, 'calls', docId), payload), 5000);
  } catch (err) {
    if (handleWriteQuotaError(err, 'write')) return;
    try {
      await restPatchDoc('calls', docId, payload);
    } catch {}
  }
};

export const sendLiveRtcAnswer = async (streamId: string, viewerId: string, answer: any) => {
  if (isWriteQuotaBlocked()) return;
  const docId = getLiveRtcDocId(streamId, viewerId);
  const payload = deepClean({ answer, updatedAt: Date.now() });
  try {
    await withTimeout(updateDoc(doc(db, 'calls', docId), payload), 5000);
  } catch (err) {
    if (handleWriteQuotaError(err, 'write')) return;
    try {
      await restPatchDoc('calls', docId, payload, ['answer', 'updatedAt']);
    } catch {}
  }
};

export const addLiveRtcCandidate = async (streamId: string, viewerId: string, side: 'host' | 'viewer', candidate: any) => {
  if (isWriteQuotaBlocked()) return;
  const docId = getLiveRtcDocId(streamId, viewerId);
  const cleanedCand = deepClean(candidate);
  try {
    await withTimeout(updateDoc(doc(db, 'calls', docId), {
      [`${side}Candidates`]: arrayUnion(cleanedCand)
    }), 5000);
  } catch (err) {
    if (handleWriteQuotaError(err, 'write')) return;
    try {
      await restArrayTransform('calls', docId, `${side}Candidates`, 'union', cleanedCand);
    } catch {}
  }
};

