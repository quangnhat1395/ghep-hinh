// Điểm số + bảng xếp hạng (online qua Firestore REST API, dự phòng lưu trên máy).
import CONFIG from './leaderboard-config.js';

const LOCAL_KEY = 'ghephinh.scores.v1';
const PENDING_KEY = 'ghephinh.pending.v1';
const PLAYER_KEY = 'ghephinh.player.v1';
const MAX_LOCAL = 300;

export const isOnline = () => !!(CONFIG.projectId && CONFIG.apiKey);

// ---------- điểm số ----------
/**
 * Điểm = điểm gốc × hệ số thời gian.
 * - Điểm gốc = số mảnh × 100 (×1,5 nếu bật xoay).
 * - Thời gian chuẩn = 6 giây/mảnh (×1,5 nếu bật xoay).
 * - Xong đúng thời gian chuẩn → bằng điểm gốc; nhanh hơn → tới tối đa ×2; chậm hơn → giảm dần.
 */
export function computeScore(size, rotate, ms) {
  const n = size * size;
  const k = rotate ? 1.5 : 1;
  const base = n * 100 * k;
  const par = n * 6 * k * 1000;
  return Math.max(1, Math.round((base * 2 * par) / (par + Math.max(0, ms))));
}

// ---------- lưu trữ cục bộ ----------
function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function getPlayer() {
  let p = load(PLAYER_KEY, null);
  if (!p) {
    p = { id: uid(), name: '' };
    save(PLAYER_KEY, p);
  }
  return p;
}

export function cleanName(s) {
  return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 20);
}

export function setPlayerName(name) {
  const p = getPlayer();
  p.name = cleanName(name);
  save(PLAYER_KEY, p);
  return p;
}

export function localScores() {
  return load(LOCAL_KEY, []);
}

function addLocal(entry) {
  const list = localScores();
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  save(LOCAL_KEY, list.slice(0, MAX_LOCAL));
}

/** Điểm cao nhất của chính người chơi cho độ khó này (trước ván hiện tại). */
export function personalBest(size, rotate) {
  const me = getPlayer().id;
  return localScores()
    .filter((e) => e.pid === me && e.size === size && e.rotate === rotate)
    .reduce((m, e) => Math.max(m, e.score), 0);
}

function localTop(size, limit) {
  return localScores()
    .filter((e) => !size || e.size === size)
    .slice(0, limit);
}

// ---------- Firestore REST ----------
const collection = (size) => (size ? `scores_${size}` : 'scores');
const baseUrl = () =>
  `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(CONFIG.projectId)}/databases/(default)/documents`;

async function api(path, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(`${baseUrl()}${path}?key=${encodeURIComponent(CONFIG.apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function toFields(e) {
  return {
    pid: { stringValue: e.pid },
    name: { stringValue: e.name },
    score: { integerValue: String(e.score) },
    size: { integerValue: String(e.size) },
    rotate: { booleanValue: e.rotate },
    timeMs: { integerValue: String(e.timeMs) },
    createdAt: { timestampValue: e.createdAt },
  };
}

function fromDoc(doc) {
  const f = doc.fields || {};
  return {
    pid: f.pid?.stringValue || '',
    name: f.name?.stringValue || '?',
    score: Number(f.score?.integerValue || 0),
    size: Number(f.size?.integerValue || 0),
    rotate: !!f.rotate?.booleanValue,
    timeMs: Number(f.timeMs?.integerValue || 0),
    createdAt: f.createdAt?.timestampValue || '',
  };
}

/** Gửi các điểm còn chờ (khi trước đó mất mạng). Trả về số điểm vẫn chưa gửi được. */
export async function flushPending() {
  if (!isOnline()) return 0;
  const queue = load(PENDING_KEY, []);
  const rest = [];
  for (const item of queue) {
    const remaining = [];
    for (const col of item.cols) {
      try {
        await api(`/${col}`, { fields: toFields(item.entry) });
      } catch {
        remaining.push(col);
      }
    }
    if (remaining.length) rest.push({ ...item, cols: remaining });
  }
  save(PENDING_KEY, rest);
  return rest.length;
}

async function rankOf(size, score) {
  const rows = await api(':runAggregationQuery', {
    structuredAggregationQuery: {
      structuredQuery: {
        from: [{ collectionId: collection(size) }],
        where: {
          fieldFilter: { field: { fieldPath: 'score' }, op: 'GREATER_THAN', value: { integerValue: String(score) } },
        },
      },
      aggregations: [{ alias: 'n', count: {} }],
    },
  });
  return Number(rows?.[0]?.result?.aggregateFields?.n?.integerValue ?? 0) + 1;
}

/**
 * Lưu điểm một ván thắng. Luôn lưu trên máy; nếu có cấu hình online thì gửi lên server.
 * @returns {{online:boolean, queued?:boolean, rankAll?:number, rankSize?:number}}
 */
export async function submitScore({ size, rotate, timeMs, score, localOnly = false }) {
  const p = getPlayer();
  const entry = {
    pid: p.id,
    name: p.name || 'Người chơi',
    score,
    size,
    rotate,
    timeMs: Math.round(timeMs),
    createdAt: new Date().toISOString(),
  };
  addLocal(entry);
  if (!isOnline() || localOnly) {
    const same = (e) => e.createdAt === entry.createdAt && e.pid === entry.pid;
    const all = localScores();
    return {
      online: false,
      rankAll: all.findIndex(same) + 1,
      rankSize: all.filter((e) => e.size === size).findIndex(same) + 1,
    };
  }

  const queue = load(PENDING_KEY, []);
  queue.push({ entry, cols: [collection(null), collection(size)] });
  save(PENDING_KEY, queue);
  await flushPending();
  const stillPending = load(PENDING_KEY, []).some((i) => i.entry.createdAt === entry.createdAt && i.entry.pid === entry.pid);
  if (stillPending) return { online: true, queued: true };
  try {
    const [rankAll, rankSize] = await Promise.all([rankOf(null, score), rankOf(size, score)]);
    return { online: true, rankAll, rankSize };
  } catch {
    return { online: true };
  }
}

/**
 * Lấy bảng xếp hạng.
 * @param {number|null} size  null = tất cả độ khó
 * @param {'online'|'mine'} scope
 */
export async function fetchTop(size, scope = 'online', limit = 30) {
  if (scope === 'mine') {
    const me = getPlayer().id;
    return localScores().filter((e) => e.pid === me && (!size || e.size === size)).slice(0, limit);
  }
  if (!isOnline()) return localTop(size, limit);
  const rows = await api(':runQuery', {
    structuredQuery: {
      from: [{ collectionId: collection(size) }],
      orderBy: [{ field: { fieldPath: 'score' }, direction: 'DESCENDING' }],
      limit,
    },
  });
  return rows.filter((r) => r.document).map((r) => fromDoc(r.document));
}
