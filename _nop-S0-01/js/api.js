/* =====================================================================
   StemQuest — js/api.js (SV3)
   CRUD dữ liệu, lưu trong localStorage.
   Lần chạy đầu: đọc db.json rồi lưu vào localStorage.
   Cách dùng:  import { getAll } from '../js/api.js';
               const users = await getAll('users');
   ===================================================================== */

const DB_KEY = 'stemquest_db';

/* Đường dẫn tới db.json tính theo vị trí file api.js
   => chạy đúng ở cả index.html (gốc) lẫn các trang trong pages/ */
const DB_URL = new URL('../db.json', import.meta.url);

/* Tiền tố ID cho từng bảng */
const ID_PREFIX = {
  users: 'usr',
  subjects: 'sub',
  projects: 'prj',
  tasks: 'tsk',
  challenges: 'chl',
  submissions: 'subm',
  scores: 'scr',
  feedbacks: 'fb'
};

/* ---------- Đọc / ghi localStorage ---------- */

async function loadDB() {
  const saved = localStorage.getItem(DB_KEY);
  if (saved) return JSON.parse(saved);

  // Chưa có dữ liệu: nạp từ db.json
  const response = await fetch(DB_URL);
  if (!response.ok) throw new Error('Không đọc được db.json');
  const db = await response.json();
  saveDB(db);
  return db;
}

function saveDB(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function newId(resource) {
  return `${ID_PREFIX[resource] || 'id'}_${Date.now()}`;
}

/* ---------- CRUD ---------- */

/** Lấy danh sách. filters VD: { role: 'student', status: 'active' } */
export async function getAll(resource, filters = {}) {
  const db = await loadDB();
  const list = db[resource] || [];
  return list.filter((item) =>
    Object.entries(filters).every(([key, value]) => item[key] === value)
  );
}

/** Lấy 1 bản ghi theo id */
export async function getById(resource, id) {
  const db = await loadDB();
  const item = (db[resource] || []).find((row) => row.id === id);
  if (!item) throw new Error('Không tìm thấy bản ghi');
  return item;
}

/** Thêm mới, tự sinh id có tiền tố (VD: usr_1733650000000) */
export async function create(resource, data) {
  const db = await loadDB();
  const item = { id: newId(resource), ...data };
  db[resource].push(item);
  saveDB(db);
  return item;
}

/** Cập nhật một phần các trường của bản ghi */
export async function update(resource, id, data) {
  const db = await loadDB();
  const index = db[resource].findIndex((row) => row.id === id);
  if (index === -1) throw new Error('Không tìm thấy bản ghi');
  db[resource][index] = { ...db[resource][index], ...data, id };
  saveDB(db);
  return db[resource][index];
}

/** Xóa mềm: không xóa khỏi mảng, chỉ đổi status (mặc định 'archived') */
export async function softDelete(resource, id, nextStatus = 'archived') {
  return update(resource, id, { status: nextStatus });
}

/** Xóa localStorage để lần sau nạp lại từ db.json */
export function resetLocalDatabase() {
  localStorage.removeItem(DB_KEY);
}
