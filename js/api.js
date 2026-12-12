/* =====================================================================
   StemQuest — js/api.js (SV3)
   Fetch API Wrapper + LocalStorage Fallback + Soft Delete
   - Thử gọi JSON Server trong timeoutMs; nếu server tắt => đọc/ghi localStorage.
   - Hỗ trợ mô phỏng trạng thái cho video demo: delayMs, forceError, forceEmpty.
   ===================================================================== */
import { DEFAULT_DB } from './seed-data.js';

export const API_CONFIG = {
  baseUrl: 'http://localhost:3000',
  timeoutMs: 800,
  delayMs: 0,
  forceError: false,
  forceEmpty: false
};

const DB_KEY = 'stemquest_db';
const DB_VERSION_KEY = 'stemquest_db_version';
/** Tăng số này mỗi khi đổi db.json: trình duyệt còn giữ dữ liệu mồi cũ sẽ tự nạp lại. */
const DB_VERSION = '2';
const FLAGS_KEY = 'stemquest_api_flags';
const MODE_KEY = 'stemquest_api_mode';
const MODE_TTL_MS = 60 * 1000;

/** Các tài nguyên dạng object đơn (json-server: GET/PATCH /programConfig, không có /:id). */
const SINGULAR_RESOURCES = new Set(['programConfig']);

/** Tiền tố ID chuỗi cho từng thực thể. */
export const ID_PREFIX = {
  users: 'usr',
  subjects: 'sub',
  projects: 'prj',
  tasks: 'tsk',
  challenges: 'chl',
  submissions: 'subm',
  scores: 'scr',
  feedbacks: 'fb',
  notifications: 'noti',
  badges: 'bdg',
  programConfig: 'cfg'
};

/** Lỗi nghiệp vụ / HTTP (server có trả lời nhưng báo lỗi). */
export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** Lỗi mạng: server không phản hồi (tắt, sai cổng, quá thời gian chờ). */
class OfflineError extends Error {
  constructor(message) {
    super(message);
    this.name = 'OfflineError';
  }
}

/* ---------- Cờ mô phỏng (lưu localStorage để giữ qua các trang) ---------- */
(function loadPersistedFlags() {
  try {
    const saved = JSON.parse(localStorage.getItem(FLAGS_KEY) || '{}');
    ['delayMs', 'forceError', 'forceEmpty'].forEach((key) => {
      if (key in saved) API_CONFIG[key] = saved[key];
    });
  } catch {
    localStorage.removeItem(FLAGS_KEY);
  }
})();

/** Cập nhật và lưu cờ mô phỏng: { delayMs, forceError, forceEmpty }. */
export function setApiFlags(partial = {}) {
  const next = {
    delayMs: Math.max(0, Number(partial.delayMs ?? API_CONFIG.delayMs) || 0),
    forceError: Boolean(partial.forceError ?? API_CONFIG.forceError),
    forceEmpty: Boolean(partial.forceEmpty ?? API_CONFIG.forceEmpty)
  };
  Object.assign(API_CONFIG, next);
  localStorage.setItem(FLAGS_KEY, JSON.stringify(next));
  return { ...next };
}

/* ---------- Ghi nhớ chế độ server / local ---------- */
function readMode() {
  try {
    const cached = JSON.parse(sessionStorage.getItem(MODE_KEY) || 'null');
    if (cached && Date.now() - cached.at < MODE_TTL_MS) return cached.mode;
  } catch {
    sessionStorage.removeItem(MODE_KEY);
  }
  return 'unknown';
}

function writeMode(mode) {
  sessionStorage.setItem(MODE_KEY, JSON.stringify({ mode, at: Date.now() }));
}

/** Trả về 'server' | 'local' | 'unknown' (chưa gọi API lần nào). */
export function getApiMode() {
  return readMode();
}

/* ---------- Tiện ích ---------- */
const clone = (value) => JSON.parse(JSON.stringify(value));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function generateId(resource) {
  const prefix = ID_PREFIX[resource] || resource.slice(0, 3);
  const random = Math.random().toString(36).slice(2, 6);
  return `${prefix}_${Date.now().toString(36)}${random}`;
}

function assertResource(resource) {
  if (!Object.prototype.hasOwnProperty.call(DEFAULT_DB, resource)) {
    throw new ApiError(`Tài nguyên "${resource}" không tồn tại.`, 404);
  }
}

function buildQuery(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    params.append(key, String(value));
  });
  const query = params.toString();
  return query ? `?${query}` : '';
}

function matchFilters(item, filters = {}) {
  return Object.entries(filters).every(([key, value]) => {
    if (value === undefined || value === null || value === '') return true;
    if (key === 'q') {
      const needle = String(value).toLowerCase();
      return Object.values(item).some((field) =>
        ['string', 'number'].includes(typeof field) && String(field).toLowerCase().includes(needle)
      );
    }
    return String(item[key]) === String(value);
  });
}

/* ---------- Tầng LocalStorage ---------- */
function readLocalDB() {
  let db = null;
  try {
    db = JSON.parse(localStorage.getItem(DB_KEY) || 'null');
  } catch {
    db = null;
  }
  if (!db || typeof db !== 'object' || localStorage.getItem(DB_VERSION_KEY) !== DB_VERSION) {
    db = clone(DEFAULT_DB);
    writeLocalDB(db);
    return db;
  }
  // Bổ sung bảng mới nếu seed-data được mở rộng sau khi đã lưu localStorage
  let patched = false;
  Object.keys(DEFAULT_DB).forEach((key) => {
    if (!(key in db)) {
      db[key] = clone(DEFAULT_DB[key]);
      patched = true;
    }
  });
  if (patched) localStorage.setItem(DB_KEY, JSON.stringify(db));
  return db;
}

function writeLocalDB(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
  localStorage.setItem(DB_VERSION_KEY, DB_VERSION);
}

const local = {
  getAll(resource, filters) {
    const db = readLocalDB();
    const data = db[resource];
    if (SINGULAR_RESOURCES.has(resource) || !Array.isArray(data)) return clone(data);
    return clone(data.filter((item) => matchFilters(item, filters)));
  },
  getById(resource, id) {
    const db = readLocalDB();
    if (SINGULAR_RESOURCES.has(resource)) return clone(db[resource]);
    const found = db[resource].find((item) => String(item.id) === String(id));
    if (!found) throw new ApiError('Không tìm thấy bản ghi.', 404);
    return clone(found);
  },
  create(resource, payload) {
    const db = readLocalDB();
    if (SINGULAR_RESOURCES.has(resource)) throw new ApiError('Không thể tạo mới tài nguyên đơn.', 400);
    if (db[resource].some((item) => String(item.id) === String(payload.id))) {
      throw new ApiError('ID đã tồn tại.', 409);
    }
    db[resource].push(payload);
    writeLocalDB(db);
    return clone(payload);
  },
  update(resource, id, payload) {
    const db = readLocalDB();
    if (SINGULAR_RESOURCES.has(resource)) {
      db[resource] = { ...db[resource], ...payload, id: db[resource].id };
      writeLocalDB(db);
      return clone(db[resource]);
    }
    const index = db[resource].findIndex((item) => String(item.id) === String(id));
    if (index === -1) throw new ApiError('Không tìm thấy bản ghi để cập nhật.', 404);
    db[resource][index] = { ...db[resource][index], ...payload, id: db[resource][index].id };
    writeLocalDB(db);
    return clone(db[resource][index]);
  }
};

/* ---------- Tầng JSON Server ---------- */
async function serverRequest(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_CONFIG.timeoutMs);
  let response;
  try {
    response = await fetch(`${API_CONFIG.baseUrl}/${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      signal: controller.signal
    });
  } catch (error) {
    throw new OfflineError(error.name === 'AbortError' ? 'Hết thời gian chờ server.' : 'Không kết nối được server.');
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    const message = response.status === 404 ? 'Không tìm thấy bản ghi.' : `Server báo lỗi (${response.status}).`;
    throw new ApiError(message, response.status);
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function resourcePath(resource, id) {
  if (SINGULAR_RESOURCES.has(resource) || id === undefined || id === null) return resource;
  return `${resource}/${encodeURIComponent(id)}`;
}

/* ---------- Bộ điều phối: server trước, localStorage sau ---------- */
let probe = null;

/** Chưa biết server bật hay tắt: chỉ gửi MỘT yêu cầu thăm dò, các lời gọi song song cùng chờ. */
function detectMode() {
  probe = probe || serverRequest('programConfig')
    .then(() => writeMode('server'), (error) => writeMode(error instanceof OfflineError ? 'local' : 'server'))
    .finally(() => { probe = null; });
  return probe;
}

async function run(serverFn, localFn) {
  if (API_CONFIG.delayMs > 0) await sleep(API_CONFIG.delayMs);
  if (API_CONFIG.forceError) {
    throw new ApiError('Lỗi mô phỏng: không thể tải dữ liệu (forceError đang bật).', 500);
  }
  if (readMode() === 'unknown') await detectMode();
  if (readMode() !== 'local') {
    try {
      const result = await serverFn();
      writeMode('server');
      return result;
    } catch (error) {
      if (!(error instanceof OfflineError)) throw error;
      writeMode('local');
    }
  }
  return localFn();
}

/* ---------- API công khai ---------- */

/** Lấy danh sách (hoặc object đơn với programConfig). filters: { field: value, q: 'từ khóa' }. */
export async function getAll(resource, filters = {}) {
  assertResource(resource);
  const result = await run(
    () => serverRequest(`${resource}${SINGULAR_RESOURCES.has(resource) ? '' : buildQuery(filters)}`),
    () => local.getAll(resource, filters)
  );
  if (API_CONFIG.forceEmpty && Array.isArray(result)) return [];
  return result;
}

export async function getById(resource, id) {
  assertResource(resource);
  return run(
    () => serverRequest(resourcePath(resource, id)),
    () => local.getById(resource, id)
  );
}

export async function create(resource, payload = {}) {
  assertResource(resource);
  const record = { id: payload.id || generateId(resource), ...payload };
  return run(
    () => serverRequest(resource, { method: 'POST', body: JSON.stringify(record) }),
    () => local.create(resource, record)
  );
}

/** Cập nhật một phần (PATCH). Với programConfig có thể bỏ qua id. */
export async function update(resource, id, payload = {}) {
  assertResource(resource);
  const { id: _ignored, ...changes } = payload;
  return run(
    () => serverRequest(resourcePath(resource, id), { method: 'PATCH', body: JSON.stringify(changes) }),
    () => local.update(resource, id, changes)
  );
}

/** Xóa mềm: chỉ đổi status (archived / disabled ...), không bao giờ DELETE. */
export async function softDelete(resource, id, nextStatus = 'archived') {
  return update(resource, id, { status: nextStatus });
}

/** Nạp lại dữ liệu mẫu cho localStorage (không ảnh hưởng db.json trên server). */
export function resetLocalDatabase() {
  const fresh = clone(DEFAULT_DB);
  writeLocalDB(fresh);
  sessionStorage.removeItem(MODE_KEY);
  return fresh;
}
