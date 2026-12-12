/* =====================================================================
   StemQuest — js/modules/admin-users.js (SV3)
   CRUD tài khoản theo vai trò: Thêm · Xem/Lọc · Sửa · Vô hiệu hóa/Khôi phục ·
   Lưu trữ (soft delete) · Chọn nhiều dòng · Xuất CSV
   ===================================================================== */
import { getAll, create, update, softDelete } from '../api.js';
import {
  initApp, escapeHTML, renderState, showToast, openModal, confirmDialog,
  statusBadge, formatDate, ROLE_LABELS, isValidEmail, setFieldError, debounce,
  initials, getCurrentUser, setCurrentUser, STATUS_LABELS, ICONS
} from '../main.js';

const ctx = initApp({ allowedRoles: ['admin'], pageTitle: 'Quản lý người dùng', activeNav: 'admin-user-management' });

const PAGE_SIZE = 8;
const state = { users: [], keyword: '', role: '', status: '', sort: 'createdAt-desc', page: 1, selected: new Set() };

const els = {
  tableBox: document.getElementById('users-table'),
  search: document.getElementById('user-search'),
  role: document.getElementById('filter-role'),
  status: document.getElementById('filter-status'),
  sort: document.getElementById('user-sort'),
  addBtn: document.getElementById('add-user-btn'),
  exportBtn: document.getElementById('export-users-btn'),
  bulkBar: document.getElementById('bulk-bar'),
  summary: document.getElementById('user-summary'),
  pagination: document.getElementById('users-pagination')
};

if (ctx) {
  els.search.addEventListener('input', debounce(() => { state.keyword = els.search.value; state.page = 1; state.selected.clear(); render(); }, 200));
  els.role.addEventListener('change', () => { state.role = els.role.value; state.page = 1; state.selected.clear(); render(); });
  els.status.addEventListener('change', () => { state.status = els.status.value; state.page = 1; state.selected.clear(); render(); });
  els.sort.addEventListener('change', () => { state.sort = els.sort.value; render(); });
  els.addBtn.addEventListener('click', () => openUserForm(null));
  els.exportBtn.addEventListener('click', exportCsv);
  els.bulkBar.querySelectorAll('[data-bulk]').forEach((btn) => btn.addEventListener('click', () => handleBulk(btn.dataset.bulk)));
  load();
}

async function load() {
  renderState(els.tableBox, 'loading', { title: 'Đang tải danh sách người dùng…' });
  els.pagination.innerHTML = '';
  try {
    state.users = await getAll('users');
    render();
  } catch (error) {
    renderState(els.tableBox, 'error', { message: error.message, onAction: load });
    els.summary.innerHTML = '';
  }
}

/* ---------- Lọc, sắp xếp, phân trang ---------- */
function filteredUsers() {
  const needle = state.keyword.trim().toLowerCase();
  const [field, dir] = state.sort.split('-');
  return state.users
    .filter((u) => !state.role || u.role === state.role)
    .filter((u) => !state.status || u.status === state.status)
    .filter((u) => !needle || [u.fullName, u.username, u.email, u.classId].some((v) => String(v || '').toLowerCase().includes(needle)))
    .sort((a, b) => {
      const order = field === 'createdAt'
        ? new Date(a.createdAt) - new Date(b.createdAt)
        : String(a[field] || '').localeCompare(String(b[field] || ''), 'vi', { numeric: true });
      return dir === 'asc' ? order : -order;
    });
}

function renderSummary() {
  const total = state.users.length;
  const count = (status) => state.users.filter((u) => u.status === status).length;
  const share = (n) => (total ? `${Math.round((n / total) * 100)}% tổng số tài khoản` : 'Chưa có tài khoản');
  const classes = new Set(state.users.map((u) => u.classId).filter(Boolean)).size;
  const cards = [
    ['Tổng người dùng', total, `Thuộc ${classes} lớp`, ICONS.users],
    ['Đang hoạt động', count('active'), share(count('active')), ICONS.check],
    ['Đã vô hiệu hóa', count('disabled'), share(count('disabled')), ICONS.lock],
    ['Đã lưu trữ', count('archived'), share(count('archived')), ICONS.archive]
  ];
  els.summary.innerHTML = cards.map(([label, value, note, icon]) => `
    <article class="card kpi">
      <div class="kpi-top"><span class="kpi-label">${label}</span><span class="kpi-icon">${icon}</span></div>
      <div class="kpi-value">${value}</div>
      <div class="kpi-trend"><span>${note}</span></div>
    </article>`).join('');
}

function renderBulkBar() {
  els.bulkBar.classList.toggle('hidden', state.selected.size === 0);
  document.getElementById('bulk-count').textContent = `Đã chọn ${state.selected.size} người dùng`;
}

function render() {
  renderSummary();
  renderBulkBar();
  const list = filteredUsers();
  els.exportBtn.disabled = !list.length;
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  state.page = Math.min(state.page, totalPages);
  if (!list.length) {
    const hasFilter = state.keyword || state.role || state.status;
    renderState(els.tableBox, 'empty', {
      title: hasFilter ? 'Không có người dùng phù hợp' : 'Chưa có người dùng nào',
      message: hasFilter ? 'Thử xóa bớt bộ lọc hoặc đổi từ khóa tìm kiếm.' : 'Bấm “Thêm người dùng” để tạo tài khoản đầu tiên.',
      actionText: hasFilter ? 'Xóa bộ lọc' : 'Thêm người dùng',
      onAction: hasFilter ? clearFilters : () => openUserForm(null)
    });
    els.pagination.innerHTML = '';
    return;
  }
  const me = getCurrentUser();
  const pageItems = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
  els.tableBox.innerHTML = `
    <div class="table-wrap">
      <table class="data-table">
        <caption class="sr-only">Danh sách người dùng, trang ${state.page}/${totalPages}</caption>
        <thead>
          <tr>
            <th scope="col" class="col-check"><input type="checkbox" id="check-all" aria-label="Chọn tất cả người dùng ở trang này"></th>
            <th scope="col">Người dùng</th>
            <th scope="col">Username</th>
            <th scope="col">Email</th>
            <th scope="col">Vai trò</th>
            <th scope="col">Lớp</th>
            <th scope="col">Ngày tham gia</th>
            <th scope="col">Trạng thái</th>
            <th scope="col" class="col-actions">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          ${pageItems.map((u) => {
            const isMe = me && me.id === u.id;
            return `
            <tr class="${state.selected.has(u.id) ? 'is-selected' : ''}">
              <td data-label="Chọn" class="col-check"><input type="checkbox" data-check="${escapeHTML(u.id)}" aria-label="Chọn ${escapeHTML(u.fullName)}" ${state.selected.has(u.id) ? 'checked' : ''} ${isMe ? 'disabled' : ''}></td>
              <td data-label="Người dùng">
                <div class="user-cell">
                  <span class="avatar">${escapeHTML(initials(u.fullName))}</span>
                  <span><strong>${escapeHTML(u.fullName)}</strong>${isMe ? ' <span class="text-muted text-small">(bạn)</span>' : ''}</span>
                </div>
              </td>
              <td data-label="Username" class="mono">${escapeHTML(u.username)}</td>
              <td data-label="Email">${escapeHTML(u.email)}</td>
              <td data-label="Vai trò"><span class="role-tag">${escapeHTML(ROLE_LABELS[u.role] || u.role)}</span></td>
              <td data-label="Lớp">${escapeHTML(u.classId || '—')}</td>
              <td data-label="Ngày tham gia">${formatDate(u.createdAt)}</td>
              <td data-label="Trạng thái">${statusBadge(u.status)}</td>
              <td data-label="Thao tác" class="col-actions">
                <div class="cell-actions">
                  ${rowButton('view', u, 'Xem', ICONS.eye)}
                  ${u.status === 'archived'
                    ? rowButton('restore', u, 'Khôi phục', ICONS.restore)
                    : rowButton('edit', u, 'Sửa', ICONS.edit) + (u.status === 'disabled'
                      ? rowButton('unlock', u, 'Khôi phục', ICONS.unlock)
                      : rowButton('lock', u, 'Vô hiệu hóa', ICONS.lock, isMe))}
                </div>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
  els.tableBox.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => handleAction(btn.dataset.action, btn.dataset.id));
  });
  bindSelection(pageItems.filter((u) => !me || u.id !== me.id));
  renderPagination(list.length, totalPages);
}

function rowButton(action, user, label, icon, disabled = false) {
  const title = disabled ? 'Không thể tự vô hiệu hóa tài khoản đang đăng nhập' : label;
  return `<button type="button" class="icon-btn icon-btn-sm" data-action="${action}" data-id="${escapeHTML(user.id)}" title="${title}" aria-label="${label} ${escapeHTML(user.fullName)}" ${disabled ? 'disabled' : ''}>${icon}</button>`;
}

/* ---------- Chọn nhiều dòng ---------- */
function bindSelection(selectable) {
  const checkAll = document.getElementById('check-all');
  const boxes = [...els.tableBox.querySelectorAll('[data-check]:not(:disabled)')];
  const sync = () => {
    const picked = selectable.filter((u) => state.selected.has(u.id)).length;
    checkAll.checked = selectable.length > 0 && picked === selectable.length;
    checkAll.indeterminate = picked > 0 && picked < selectable.length;
    checkAll.disabled = !selectable.length;
    renderBulkBar();
  };
  const toggle = (box, checked) => {
    box.checked = checked;
    box.closest('tr').classList.toggle('is-selected', checked);
    if (checked) state.selected.add(box.dataset.check);
    else state.selected.delete(box.dataset.check);
  };
  boxes.forEach((box) => box.addEventListener('change', () => { toggle(box, box.checked); sync(); }));
  checkAll.addEventListener('change', () => { const next = checkAll.checked; boxes.forEach((box) => toggle(box, next)); sync(); });
  sync();
}

async function handleBulk(action) {
  if (action === 'clear') {
    state.selected.clear();
    render();
    return;
  }
  const nextStatus = { lock: 'disabled', archive: 'archived', restore: 'active' }[action];
  const verb = { lock: 'Vô hiệu hóa', archive: 'Lưu trữ', restore: 'Khôi phục' }[action];
  const targets = state.users.filter((u) => state.selected.has(u.id) && u.status !== nextStatus);
  if (!targets.length) {
    showToast('Các tài khoản đã chọn đều đang ở trạng thái này.', 'info');
    return;
  }
  const ok = await confirmDialog(`${verb} ${targets.length} tài khoản đã chọn?`, { confirmText: verb, danger: action !== 'restore' });
  if (!ok) return;
  let done = 0;
  try {
    for (const user of targets) {
      const saved = action === 'restore'
        ? await update('users', user.id, { status: 'active' })
        : await softDelete('users', user.id, nextStatus);
      Object.assign(user, saved);
      done += 1;
    }
    state.selected.clear();
    showToast(`${verb} thành công ${done} tài khoản.`, 'success');
  } catch (error) {
    showToast(`Đã xử lý ${done}/${targets.length} tài khoản rồi gặp lỗi: ${error.message}`, 'error');
  }
  render();
}

/* ---------- Xuất CSV (theo dòng đã chọn, nếu không thì theo bộ lọc; không có mật khẩu) ---------- */
function exportCsv() {
  const list = state.selected.size ? state.users.filter((u) => state.selected.has(u.id)) : filteredUsers();
  const cell = (value) => {
    const text = String(value ?? '');
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text; // chặn Excel chạy công thức
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const rows = [
    ['Mã', 'Họ và tên', 'Username', 'Email', 'Vai trò', 'Lớp', 'Ngày tham gia', 'Trạng thái'],
    ...list.map((u) => [u.id, u.fullName, u.username, u.email, ROLE_LABELS[u.role] || u.role, u.classId, formatDate(u.createdAt), STATUS_LABELS[u.status] || u.status])
  ];
  const blob = new Blob([`﻿${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'stemquest-nguoi-dung.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  showToast(`Đã xuất ${list.length} người dùng ra tệp CSV.`, 'success');
}

/* ---------- Xem chi tiết ---------- */
function openUserDetail(user) {
  const isMe = getCurrentUser()?.id === user.id;
  const modal = openModal({
    title: 'Thông tin người dùng',
    bodyHTML: `
      <div class="profile-hero">
        <span class="avatar avatar-lg">${escapeHTML(initials(user.fullName))}</span>
        <div>
          <h3 class="mb-0">${escapeHTML(user.fullName)}</h3>
          <div class="flex mt-1"><span class="role-tag">${escapeHTML(ROLE_LABELS[user.role] || user.role)}</span>${statusBadge(user.status)}</div>
        </div>
      </div>
      <dl class="kv mt-2">
        <dt>Username</dt><dd class="mono">${escapeHTML(user.username)}</dd>
        <dt>Email</dt><dd>${escapeHTML(user.email)}</dd>
        <dt>Số điện thoại</dt><dd>${escapeHTML(user.phone || 'Chưa cập nhật')}</dd>
        <dt>Lớp học</dt><dd>${escapeHTML(user.classId || 'Không có')}</dd>
        <dt>Ngày tham gia</dt><dd>${formatDate(user.createdAt)}</dd>
        <dt>Mã tài khoản</dt><dd class="mono">${escapeHTML(user.id)}</dd>
      </dl>`,
    footerHTML: user.status === 'archived'
      ? '<button type="button" class="btn btn-primary" data-detail="restore">Khôi phục</button>'
      : `<button type="button" class="btn btn-secondary" data-detail="archive" ${isMe ? 'disabled' : ''}>Lưu trữ</button>
         <button type="button" class="btn btn-primary" data-detail="edit">Sửa thông tin</button>`
  });
  modal.box.querySelectorAll('[data-detail]').forEach((btn) => btn.addEventListener('click', () => {
    modal.close();
    handleAction(btn.dataset.detail, user.id);
  }));
}

function renderPagination(total, totalPages) {
  const from = (state.page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, state.page * PAGE_SIZE);
  els.pagination.innerHTML = `
    <span aria-live="polite">Hiển thị ${from}–${to} / ${total} người dùng</span>
    <div class="btn-group">
      <button type="button" class="btn btn-secondary btn-sm" data-page="prev" ${state.page <= 1 ? 'disabled' : ''}>← Trước</button>
      <span class="mono page-indicator">${state.page}/${totalPages}</span>
      <button type="button" class="btn btn-secondary btn-sm" data-page="next" ${state.page >= totalPages ? 'disabled' : ''}>Sau →</button>
    </div>`;
  els.pagination.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.page += btn.dataset.page === 'next' ? 1 : -1;
      render();
      els.tableBox.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  });
}

function clearFilters() {
  state.keyword = '';
  state.role = '';
  state.status = '';
  state.page = 1;
  els.search.value = '';
  els.role.value = '';
  els.status.value = '';
  render();
}

/* ---------- Thao tác trên từng dòng ---------- */
function activeAdminCount(excludeId) {
  return state.users.filter((u) => u.role === 'admin' && u.status === 'active' && u.id !== excludeId).length;
}

async function handleAction(action, id) {
  const user = state.users.find((u) => u.id === id);
  if (!user) return;
  if (action === 'view') {
    openUserDetail(user);
    return;
  }
  if (action === 'edit') {
    openUserForm(user);
    return;
  }
  if ((action === 'lock' || action === 'archive') && user.role === 'admin' && user.status === 'active' && activeAdminCount(user.id) === 0) {
    showToast('Phải còn ít nhất một Quản trị viên đang hoạt động.', 'warning');
    return;
  }
  const config = {
    lock: { msg: `Vô hiệu hóa tài khoản "${user.username}"? Người dùng sẽ không thể đăng nhập cho tới khi được khôi phục.`, btn: 'Vô hiệu hóa', danger: true, done: 'Đã vô hiệu hóa tài khoản.', run: () => softDelete('users', id, 'disabled') },
    unlock: { msg: `Khôi phục tài khoản "${user.username}" về trạng thái hoạt động?`, btn: 'Khôi phục', danger: false, done: 'Đã khôi phục tài khoản.', run: () => update('users', id, { status: 'active' }) },
    archive: { msg: `Lưu trữ tài khoản "${user.username}"? Dữ liệu không bị xóa và có thể khôi phục sau.`, btn: 'Lưu trữ', danger: true, done: 'Đã chuyển tài khoản vào lưu trữ.', run: () => softDelete('users', id, 'archived') },
    restore: { msg: `Khôi phục tài khoản "${user.username}" về trạng thái hoạt động?`, btn: 'Khôi phục', danger: false, done: 'Đã khôi phục tài khoản.', run: () => update('users', id, { status: 'active' }) }
  }[action];
  if (!config) return;
  const ok = await confirmDialog(config.msg, { confirmText: config.btn, danger: config.danger });
  if (!ok) return;
  try {
    const saved = await config.run();
    Object.assign(user, saved);
    state.selected.delete(user.id);
    showToast(config.done, 'success');
    render();
  } catch (error) {
    showToast(`Thao tác thất bại: ${error.message}`, 'error');
  }
}

/* ---------- Biểu mẫu Thêm / Sửa ---------- */
function openUserForm(user) {
  const isEdit = Boolean(user);
  const roleOptions = ['student', 'teacher', 'admin', 'guest']
    .map((r) => `<option value="${r}" ${(user?.role || 'student') === r ? 'selected' : ''}>${escapeHTML(ROLE_LABELS[r])}</option>`).join('');
  const statusOptions = ['active', 'disabled']
    .map((s) => `<option value="${s}" ${(user?.status || 'active') === s ? 'selected' : ''}>${s === 'active' ? 'Đang hoạt động' : 'Đã vô hiệu hóa'}</option>`).join('');

  const modal = openModal({
    title: isEdit ? `Sửa tài khoản @${user.username}` : 'Thêm người dùng mới',
    bodyHTML: `
      <form id="user-form" novalidate>
        <div class="form-row">
          <div class="form-group">
            <label for="uf-fullName">Họ và tên *</label>
            <input id="uf-fullName" class="form-control" maxlength="60" value="${escapeHTML(user?.fullName || '')}" aria-describedby="uf-fullName-error">
            <div class="form-error" id="uf-fullName-error" aria-live="polite"></div>
          </div>
          <div class="form-group">
            <label for="uf-username">Username *</label>
            <input id="uf-username" class="form-control mono" maxlength="20" autocomplete="off" value="${escapeHTML(user?.username || '')}" ${isEdit ? 'readonly aria-readonly="true"' : ''} aria-describedby="uf-username-hint uf-username-error">
            <div class="form-hint" id="uf-username-hint">${isEdit ? 'Không thể đổi tên đăng nhập.' : '4–20 ký tự: chữ thường, số, dấu gạch dưới.'}</div>
            <div class="form-error" id="uf-username-error" aria-live="polite"></div>
          </div>
        </div>
        <div class="form-group">
          <label for="uf-email">Email *</label>
          <input id="uf-email" type="email" class="form-control" maxlength="120" value="${escapeHTML(user?.email || '')}" aria-describedby="uf-email-error">
          <div class="form-error" id="uf-email-error" aria-live="polite"></div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="uf-role">Vai trò *</label>
            <select id="uf-role" class="form-control">${roleOptions}</select>
          </div>
          <div class="form-group">
            <label for="uf-classId">Lớp học</label>
            <input id="uf-classId" class="form-control mono" maxlength="10" placeholder="VD: 10A1" value="${escapeHTML(user?.classId || '')}" aria-describedby="uf-classId-hint uf-classId-error">
            <div class="form-hint" id="uf-classId-hint">Bắt buộc với Học sinh. Định dạng: khối 6–12 + tên lớp.</div>
            <div class="form-error" id="uf-classId-error" aria-live="polite"></div>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="uf-password">${isEdit ? 'Mật khẩu mới' : 'Mật khẩu *'}</label>
            <input id="uf-password" type="password" class="form-control" maxlength="40" autocomplete="new-password" aria-describedby="uf-password-hint uf-password-error">
            <div class="form-hint" id="uf-password-hint">${isEdit ? 'Để trống nếu không đổi.' : 'Tối thiểu 6 ký tự.'}</div>
            <div class="form-error" id="uf-password-error" aria-live="polite"></div>
          </div>
          <div class="form-group">
            <label for="uf-status">Trạng thái</label>
            <select id="uf-status" class="form-control">${statusOptions}</select>
          </div>
        </div>
      </form>`,
    footerHTML: `
      <button type="button" class="btn btn-secondary" data-modal-close>Hủy</button>
      <button type="submit" form="user-form" class="btn btn-primary" id="uf-submit">${isEdit ? 'Lưu thay đổi' : 'Tạo tài khoản'}</button>`
  });

  const form = modal.box.querySelector('#user-form');
  const f = (name) => modal.box.querySelector(`#uf-${name}`);
  const submitBtn = modal.box.querySelector('#uf-submit');

  const rules = {
    fullName: () => {
      const v = f('fullName').value.trim();
      if (!v) return 'Vui lòng nhập họ tên.';
      if (v.length < 2) return 'Họ tên tối thiểu 2 ký tự.';
      return '';
    },
    username: () => {
      if (isEdit) return '';
      const v = f('username').value.trim();
      if (!/^[a-z0-9_]{4,20}$/.test(v)) return 'Tên đăng nhập 4–20 ký tự: a–z, 0–9, _.';
      if (state.users.some((u) => u.username === v)) return 'Tên đăng nhập đã tồn tại.';
      return '';
    },
    email: () => {
      const v = f('email').value.trim().toLowerCase();
      if (!isValidEmail(v)) return 'Email chưa đúng định dạng.';
      if (state.users.some((u) => u.email.toLowerCase() === v && u.id !== user?.id)) return 'Email đã được dùng cho tài khoản khác.';
      return '';
    },
    classId: () => {
      const v = f('classId').value.trim().toUpperCase();
      if (f('role').value === 'student' && !v) return 'Học sinh bắt buộc có lớp.';
      if (v && !/^(6|7|8|9|10|11|12)[A-Z]\d{0,2}$/.test(v)) return 'Định dạng lớp chưa đúng (VD: 6A, 10A1, 12C3).';
      return '';
    },
    password: () => {
      const v = f('password').value;
      if (!isEdit && !v) return 'Vui lòng đặt mật khẩu.';
      if (v && v.length < 6) return 'Mật khẩu tối thiểu 6 ký tự.';
      return '';
    }
  };

  const validate = (name) => {
    const message = rules[name]();
    setFieldError(f(name), message);
    return !message;
  };
  Object.keys(rules).forEach((name) => f(name).addEventListener('blur', () => validate(name)));
  f('role').addEventListener('change', () => validate('classId'));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const valid = Object.keys(rules).map(validate).every(Boolean);
    if (!valid) {
      const firstInvalid = form.querySelector('[aria-invalid="true"]');
      if (firstInvalid) firstInvalid.focus();
      return;
    }
    const nextRole = f('role').value;
    const nextStatus = f('status').value;
    if (isEdit && user.role === 'admin' && user.status === 'active' && (nextRole !== 'admin' || nextStatus !== 'active') && activeAdminCount(user.id) === 0) {
      showToast('Phải còn ít nhất một Quản trị viên đang hoạt động.', 'warning');
      return;
    }
    const me = getCurrentUser();
    if (isEdit && me && me.id === user.id && (nextRole !== 'admin' || nextStatus !== 'active')) {
      showToast('Bạn không thể tự hạ quyền hoặc tự khóa tài khoản đang đăng nhập.', 'warning');
      return;
    }
    const payload = {
      fullName: f('fullName').value.trim(),
      email: f('email').value.trim().toLowerCase(),
      role: nextRole,
      classId: f('classId').value.trim().toUpperCase(),
      status: nextStatus
    };
    if (f('password').value) payload.password = f('password').value;
    submitBtn.disabled = true;
    try {
      if (isEdit) {
        const saved = await update('users', user.id, payload);
        Object.assign(user, saved);
        if (me && me.id === user.id) setCurrentUser(saved);
        showToast('Đã cập nhật tài khoản.', 'success');
      } else {
        const saved = await create('users', {
          username: f('username').value.trim(),
          ...payload,
          createdAt: new Date().toISOString()
        });
        state.users.push(saved);
        state.sort = 'createdAt-desc';
        els.sort.value = state.sort;
        state.page = 1;
        showToast(`Đã tạo tài khoản @${saved.username}.`, 'success');
      }
      modal.close();
      render();
    } catch (error) {
      submitBtn.disabled = false;
      showToast(`Lưu thất bại: ${error.message}`, 'error');
    }
  });
}
