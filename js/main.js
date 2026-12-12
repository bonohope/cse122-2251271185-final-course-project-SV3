/* =====================================================================
   StemQuest — js/main.js (dùng chung cả nhóm)
   Dynamic Shell (Header/Sidebar/Footer), Role Guard, Session,
   Theme, Toast, Modal, renderState, Demo/OBS Bar
   ===================================================================== */
import { getAll, getApiMode, setApiFlags, API_CONFIG, resetLocalDatabase } from './api.js';

export const BASE_PATH = window.location.pathname.includes('/pages/') ? '..' : '.';

const SESSION_KEY = 'stemquest_current_user';
const THEME_KEY = 'stemquest_theme';
const FONT_KEY = 'stemquest_font_size';
const DEMO_BAR_KEY = 'stemquest_demo_bar';

export const ROLES = ['guest', 'student', 'teacher', 'admin'];

export const ROLE_LABELS = {
  guest: 'Khách',
  student: 'Học sinh',
  teacher: 'Giáo viên',
  admin: 'Quản trị viên'
};

export const STATUS_LABELS = {
  active: 'Đang hoạt động',
  disabled: 'Đã vô hiệu hóa',
  archived: 'Đã lưu trữ',
  pending: 'Đang chờ',
  in_progress: 'Đang làm',
  completed: 'Hoàn thành',
  rejected: 'Bị từ chối',
  reviewed: 'Đã xem xét'
};

const STATUS_BADGE = {
  active: 'badge-success',
  reviewed: 'badge-completed',
  completed: 'badge-completed',
  pending: 'badge-pending',
  in_progress: 'badge-pending',
  rejected: 'badge-rejected',
  disabled: 'badge-disabled',
  archived: 'badge-archived'
};

/** Đường dẫn tới một trang trong pages/ hoặc index.html, luôn đi qua BASE_PATH. */
export function pageUrl(page) {
  if (page === 'index.html' || page === 'index') return `${BASE_PATH}/index.html`;
  const file = page.endsWith('.html') ? page : `${page}.html`;
  return `${BASE_PATH}/pages/${file}`;
}

export const ROLE_HOME = {
  guest: 'visitor-stem-overview',
  student: 'student-dashboard',
  teacher: 'teacher-dashboard',
  admin: 'admin-dashboard'
};

/* ---------- Bảo mật & định dạng ---------- */
export function escapeHTML(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function statusBadge(status) {
  const cls = STATUS_BADGE[status] || 'badge-disabled';
  return `<span class="badge ${cls}">${escapeHTML(STATUS_LABELS[status] || status)}</span>`;
}

export function formatDate(value, withTime = false) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return escapeHTML(value);
  const options = withTime
    ? { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: '2-digit', year: 'numeric' };
  return date.toLocaleString('vi-VN', options);
}

export function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

export function debounce(fn, wait = 250) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value).trim());
}

/* ---------- Phiên đăng nhập ---------- */
export function getCurrentUser() {
  try {
    const user = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    return user && user.id && ROLES.includes(user.role) ? user : null;
  } catch {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

/** Lưu phiên (không bao giờ lưu mật khẩu). Truyền null để xóa phiên. */
export function setCurrentUser(user) {
  if (!user) {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
  const { password: _password, ...safeUser } = user;
  const previous = getCurrentUser();
  safeUser.loginAt = previous && previous.id === user.id && previous.loginAt
    ? previous.loginAt
    : new Date().toISOString();
  localStorage.setItem(SESSION_KEY, JSON.stringify(safeUser));
  return safeUser;
}

export function logout() {
  setCurrentUser(null);
  window.location.href = pageUrl('login');
}

/* ---------- Giao diện sáng / tối & cỡ chữ ---------- */
export function getTheme() {
  return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
}

export function setTheme(theme) {
  const value = theme === 'dark' ? 'dark' : 'light';
  localStorage.setItem(THEME_KEY, value);
  document.documentElement.setAttribute('data-theme', value);
  document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: value } }));
  const toggle = document.getElementById('theme-toggle');
  if (toggle) {
    toggle.innerHTML = value === 'dark' ? ICONS.sun : ICONS.moon;
    toggle.setAttribute('aria-label', value === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối');
  }
  return value;
}

export function getFontSize() {
  const value = localStorage.getItem(FONT_KEY);
  return ['small', 'medium', 'large'].includes(value) ? value : 'medium';
}

export function setFontSize(size) {
  const value = ['small', 'medium', 'large'].includes(size) ? size : 'medium';
  localStorage.setItem(FONT_KEY, value);
  document.documentElement.setAttribute('data-font-size', value);
  return value;
}

export function isDemoBarEnabled() {
  return localStorage.getItem(DEMO_BAR_KEY) !== 'off';
}

export function setDemoBarEnabled(enabled) {
  localStorage.setItem(DEMO_BAR_KEY, enabled ? 'on' : 'off');
  const bar = document.querySelector('.demo-bar');
  if (bar) bar.classList.toggle('hidden', !enabled);
}

/* ---------- Toast ---------- */
function ensureToastContainer() {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    container.setAttribute('aria-live', 'polite');
    container.setAttribute('aria-atomic', 'false');
    document.body.appendChild(container);
  }
  return container;
}

/** type: 'success' | 'error' | 'warning' | 'info' */
export function showToast(message, type = 'info') {
  const container = ensureToastContainer();
  const toast = document.createElement('div');
  toast.className = `toast toast-${['success', 'error', 'warning', 'info'].includes(type) ? type : 'info'}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.innerHTML = `
    <span class="toast-message">${escapeHTML(message)}</span>
    <button type="button" class="toast-close" aria-label="Đóng thông báo">&times;</button>`;
  const remove = () => {
    toast.classList.add('leaving');
    setTimeout(() => toast.remove(), 200);
  };
  toast.querySelector('.toast-close').addEventListener('click', remove);
  container.appendChild(toast);
  setTimeout(remove, type === 'error' ? 5000 : 3200);
  return toast;
}

/* ---------- Trạng thái dữ liệu ---------- */
/**
 * stateType: 'loading' | 'empty' | 'error'
 * options: { title, message, actionText, onAction } — onAction hiện nút (VD: Thử lại)
 */
export function renderState(container, stateType, options = {}) {
  if (!container) return;
  const defaults = {
    loading: { title: 'Đang tải dữ liệu…', message: '' },
    empty: { title: 'Chưa có dữ liệu', message: 'Không có bản ghi nào phù hợp.' },
    error: { title: 'Không thể tải dữ liệu', message: 'Đã xảy ra lỗi. Vui lòng thử lại.' }
  };
  const type = defaults[stateType] ? stateType : 'empty';
  const title = options.title ?? defaults[type].title;
  const message = options.message ?? defaults[type].message;
  const icon = type === 'loading'
    ? '<span class="spinner" aria-hidden="true"></span>'
    : type === 'error' ? ICONS.alert : ICONS.inbox;
  const actionText = options.actionText || (type === 'error' ? 'Thử lại' : '');
  container.innerHTML = `
    <div class="state-${type}" role="${type === 'error' ? 'alert' : 'status'}" ${type === 'loading' ? 'aria-busy="true"' : ''}>
      ${icon}
      <div class="state-title">${escapeHTML(title)}</div>
      ${message ? `<div class="state-message">${escapeHTML(message)}</div>` : ''}
      ${options.onAction && actionText ? `<button type="button" class="btn btn-secondary btn-sm" data-state-action>${escapeHTML(actionText)}</button>` : ''}
    </div>`;
  if (options.onAction) {
    const btn = container.querySelector('[data-state-action]');
    if (btn) btn.addEventListener('click', options.onAction);
  }
}

/* ---------- Modal ---------- */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Mở modal. bodyHTML/footerHTML là chuỗi HTML đã escape sẵn.
 * Trả về { overlay, box, close }.
 */
export function openModal({ title, bodyHTML = '', footerHTML = '', size = '', onClose } = {}) {
  const previouslyFocused = document.activeElement;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const titleId = `modal-title-${Date.now()}`;
  overlay.innerHTML = `
    <div class="modal-box ${size === 'lg' ? 'modal-lg' : ''}" role="dialog" aria-modal="true" aria-labelledby="${titleId}">
      <div class="modal-header">
        <h2 id="${titleId}">${escapeHTML(title)}</h2>
        <button type="button" class="icon-btn" data-modal-close aria-label="Đóng hộp thoại">${ICONS.close}</button>
      </div>
      <div class="modal-body">${bodyHTML}</div>
      ${footerHTML ? `<div class="modal-footer">${footerHTML}</div>` : ''}
    </div>`;
  const box = overlay.querySelector('.modal-box');

  function onKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') {
      const items = [...box.querySelectorAll(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  function close() {
    document.removeEventListener('keydown', onKeydown);
    overlay.remove();
    if (!document.querySelector('.modal-overlay')) document.body.classList.remove('modal-open');
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') previouslyFocused.focus();
    if (typeof onClose === 'function') onClose();
  }

  overlay.addEventListener('mousedown', (event) => {
    if (event.target === overlay) close();
  });
  overlay.querySelectorAll('[data-modal-close]').forEach((btn) => btn.addEventListener('click', close));
  document.addEventListener('keydown', onKeydown);
  document.body.appendChild(overlay);
  document.body.classList.add('modal-open');
  const firstField = box.querySelector('.modal-body input, .modal-body select, .modal-body textarea') || box.querySelector(FOCUSABLE);
  if (firstField) firstField.focus();
  return { overlay, box, close };
}

/** Hộp xác nhận. Trả về Promise<boolean>. */
export function confirmDialog(message, { title = 'Xác nhận thao tác', confirmText = 'Đồng ý', danger = false } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    const modal = openModal({
      title,
      bodyHTML: `<p class="mb-0">${escapeHTML(message)}</p>`,
      footerHTML: `
        <button type="button" class="btn btn-secondary" data-modal-close>Hủy</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${escapeHTML(confirmText)}</button>`,
      onClose: () => { if (!answered) resolve(false); }
    });
    modal.box.querySelector('[data-confirm]').addEventListener('click', () => {
      answered = true;
      modal.close();
      resolve(true);
    });
    modal.box.querySelector('[data-confirm]').focus();
  });
}

/** Ghi / xóa lỗi cho một ô nhập: dùng <div class="form-error" id="{inputId}-error" aria-live="polite">. */
export function setFieldError(input, message) {
  if (!input) return;
  const errorEl = document.getElementById(`${input.id}-error`);
  if (message) {
    input.setAttribute('aria-invalid', 'true');
    if (errorEl) errorEl.textContent = message;
  } else {
    input.removeAttribute('aria-invalid');
    if (errorEl) errorEl.textContent = '';
  }
}

/* ---------- Biểu tượng SVG inline ---------- */
const svg = (path) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

export const ICONS = {
  home: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>'),
  grid: svg('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 010 7"/><path d="M18 14.8c1.9.7 3.1 2.5 3.5 5.2"/>'),
  sliders: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  atom: svg('<circle cx="12" cy="12" r="1.5"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/>'),
  flag: svg('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
  message: svg('<path d="M4 5h16v11H8l-4 4z"/>'),
  folder: svg('<path d="M3 6h6l2 2h10v11H3z"/>'),
  upload: svg('<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 20h16"/>'),
  check: svg('<path d="M4 12l5 5L20 6"/>'),
  trophy: svg('<path d="M8 4h8v5a4 4 0 01-8 0z"/><path d="M16 5h3v2a3 3 0 01-3 3M8 5H5v2a3 3 0 003 3"/><path d="M12 13v4M8 20h8"/>'),
  bell: svg('<path d="M6 16V11a6 6 0 1112 0v5l2 2H4z"/><path d="M10 20a2 2 0 004 0"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>'),
  logout: svg('<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h10"/>'),
  menu: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  moon: svg('<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  eye: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  edit: svg('<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="1"/><path d="M8 11V8a4 4 0 018 0v3"/>'),
  unlock: svg('<rect x="5" y="11" width="14" height="9" rx="1"/><path d="M8 11V8a4 4 0 017.5-2"/>'),
  archive: svg('<rect x="3" y="4" width="18" height="5"/><path d="M5 9v11h14V9M10 13h4"/>'),
  restore: svg('<path d="M4 5v5h5"/><path d="M4.5 10a8 8 0 112 6.5"/>'),
  download: svg('<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  alert: svg('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>'),
  inbox: '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 2h6l1-2h5"/></svg>',
  login: svg('<path d="M10 4H5v16h5"/><path d="M14 8l4 4-4 4"/><path d="M18 12H8"/>')
};

/* ---------- Cấu hình điều hướng theo vai trò ---------- */
const NAV = {
  guest: [
    { section: 'Khám phá', items: [
      { key: 'index', label: 'Trang chủ', icon: 'home' },
      { key: 'visitor-stem-overview', label: 'Khám phá STEM', icon: 'atom' },
      { key: 'visitor-challenge-preview', label: 'Thử thách', icon: 'flag' },
      { key: 'visitor-stem-overview#gioi-thieu', label: 'Giới thiệu', icon: 'folder' },
      { key: 'visitor-topic-feedback', label: 'Phản hồi', icon: 'message' }
    ] }
  ],
  student: [
    { section: 'Học tập', items: [
      { key: 'student-dashboard', label: 'Tổng quan', icon: 'grid' },
      { key: 'student-challenge-arena', label: 'Đấu trường thử thách', icon: 'flag' },
      { key: 'student-project', label: 'Dự án của tôi', icon: 'folder' },
      { key: 'student-submission', label: 'Bài nộp', icon: 'upload' }
    ] }
  ],
  teacher: [
    { section: 'Giảng dạy', items: [
      { key: 'teacher-dashboard', label: 'Tổng quan', icon: 'grid' },
      { key: 'teacher-project-design', label: 'Thiết kế dự án', icon: 'folder' },
      { key: 'teacher-challenge-manage', label: 'Quản lý thử thách', icon: 'flag' },
      { key: 'teacher-grading', label: 'Chấm bài', icon: 'check' },
      { key: 'teacher-leaderboard', label: 'Bảng xếp hạng', icon: 'trophy' }
    ] }
  ],
  admin: [
    { section: 'Quản trị', items: [
      { key: 'admin-dashboard', label: 'Dashboard', icon: 'grid' },
      { key: 'admin-user-management', label: 'Quản lý người dùng', icon: 'users' },
      { key: 'admin-program-config', label: 'Cấu hình chương trình', icon: 'sliders' }
    ] }
  ]
};

const COMMON_NAV = { section: 'Tài khoản', items: [
  { key: 'profile', label: 'Hồ sơ cá nhân', icon: 'user' },
  { key: 'settings', label: 'Cài đặt', icon: 'settings' }
] };

function navHref(key) {
  const [page, hash] = key.split('#');
  return pageUrl(page) + (hash ? `#${hash}` : '');
}

function renderSidebar(role, activeNav) {
  const sections = role === 'guest' ? NAV.guest : [...NAV[role], COMMON_NAV];
  return sections.map((section) => `
    <div class="sidebar-section">
      <div class="sidebar-title">${escapeHTML(section.section)}</div>
      ${section.items.map((item) => `
        <a class="sidebar-link" href="${navHref(item.key)}" ${item.key === activeNav ? 'aria-current="page"' : ''}>
          ${ICONS[item.icon] || ''}<span>${escapeHTML(item.label)}</span>
        </a>`).join('')}
      ${section === COMMON_NAV ? `<button type="button" class="sidebar-link" data-logout>${ICONS.logout}<span>Đăng xuất</span></button>` : ''}
    </div>`).join('');
}

function renderBreadcrumb(role, pageTitle) {
  return `
    <nav class="breadcrumb" aria-label="Đường dẫn trang">
      <a href="${pageUrl(ROLE_HOME[role])}">Trang chủ</a>
      <span aria-hidden="true">/</span>
      <span aria-current="page">${escapeHTML(pageTitle)}</span>
    </nav>`;
}

function renderHeader(user, role, activeNav, isPublic, pageTitle) {
  const guestNav = isPublic
    ? `<nav class="header-nav" aria-label="Điều hướng khách">
        ${NAV.guest[0].items.map((item) => `<a href="${navHref(item.key)}" ${item.key === activeNav ? 'aria-current="page"' : ''}>${escapeHTML(item.label)}</a>`).join('')}
      </nav>`
    : '';
  const right = user
    ? `<a class="icon-btn" href="${pageUrl('notifications')}" aria-label="Thông báo" id="notify-btn">${ICONS.bell}</a>
       <a class="user-chip" href="${pageUrl('profile')}" title="${escapeHTML(user.fullName)} · ${escapeHTML(ROLE_LABELS[role])}">
         <span class="avatar">${escapeHTML(initials(user.fullName))}</span>
         <span class="user-name">${escapeHTML(user.fullName)}</span>
       </a>`
    : `<a class="btn btn-ghost btn-sm" href="${pageUrl('login')}">Đăng nhập</a>
       <a class="btn btn-primary btn-sm" href="${pageUrl('register')}">Đăng ký</a>`;
  return `
    <button type="button" class="icon-btn menu-toggle" id="menu-toggle" aria-label="Mở menu" aria-expanded="false" aria-controls="app-sidebar">${ICONS.menu}</button>
    <a class="brand" href="${user ? pageUrl(ROLE_HOME[role]) : pageUrl('index.html')}" aria-label="StemQuest – về trang chủ">
      <span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span><span></span></span>
      <span>StemQuest</span>
    </a>
    ${isPublic ? guestNav : renderBreadcrumb(role, pageTitle)}
    <div class="header-actions">
      <button type="button" class="icon-btn" id="theme-toggle" aria-label="${getTheme() === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}">${getTheme() === 'dark' ? ICONS.sun : ICONS.moon}</button>
      ${right}
    </div>`;
}

function renderFooter(isPublic) {
  const year = new Date().getFullYear();
  if (isPublic) {
    return `
      <div class="footer-columns">
        <div>
          <strong>StemQuest</strong>
          <p>Nền tảng hỗ trợ dạy và học STEM tích hợp cho trường phổ thông.</p>
        </div>
        <nav aria-label="Khám phá">
          <strong>Khám phá</strong>
          <a href="${pageUrl('visitor-stem-overview')}">Bốn lĩnh vực STEM</a>
          <a href="${pageUrl('visitor-challenge-preview')}">Thử thách xem trước</a>
          <a href="${pageUrl('visitor-topic-feedback')}">Gửi phản hồi</a>
        </nav>
        <nav aria-label="Tài khoản">
          <strong>Tài khoản</strong>
          <a href="${pageUrl('login')}">Đăng nhập</a>
          <a href="${pageUrl('register')}">Đăng ký</a>
        </nav>
      </div>
      <div class="footer-bottom">
        <span>© ${year} StemQuest</span>
        <span class="mono">CSE122 · BTL-36</span>
      </div>`;
  }
  return `
    <span>© ${year} StemQuest · Hệ thống hỗ trợ dạy & học STEM tích hợp</span>
    <span class="mono">CSE122 · BTL-36</span>`;
}

/* ---------- Thanh Demo / OBS ---------- */
const DEMO_ACCOUNTS = [
  { label: 'Khách', username: null },
  { label: 'student01', username: 'student01' },
  { label: 'teacher01', username: 'teacher01' },
  { label: 'admin01', username: 'admin01' }
];

async function quickLogin(username) {
  if (!username) {
    setCurrentUser(null);
    window.location.href = pageUrl(ROLE_HOME.guest);
    return;
  }
  try {
    const [user] = await getAll('users', { username });
    if (!user) throw new Error('Không tìm thấy tài khoản demo.');
    if (user.status !== 'active') throw new Error(`Tài khoản ${user.username} đang ở trạng thái "${STATUS_LABELS[user.status] || user.status}".`);
    setCurrentUser(user);
    window.location.href = pageUrl(ROLE_HOME[user.role]);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

function renderDemoBar() {
  const bar = document.createElement('div');
  bar.className = `demo-bar${isDemoBarEnabled() ? '' : ' hidden'}`;
  const mode = getApiMode();
  bar.innerHTML = `
    <div class="demo-bar-panel hidden" id="demo-panel" role="region" aria-label="Bảng điều khiển demo">
      <h3>Đăng nhập nhanh</h3>
      <div class="btn-group">
        ${DEMO_ACCOUNTS.map((acc) => `<button type="button" class="btn btn-secondary" data-demo-user="${escapeHTML(acc.username || '')}">${escapeHTML(acc.label)}</button>`).join('')}
      </div>
      <h3>Mô phỏng trạng thái API</h3>
      <label class="switch"><input type="checkbox" id="demo-force-error" ${API_CONFIG.forceError ? 'checked' : ''}><span class="switch-track"></span>forceError</label><br>
      <label class="switch mt-1"><input type="checkbox" id="demo-force-empty" ${API_CONFIG.forceEmpty ? 'checked' : ''}><span class="switch-track"></span>forceEmpty</label>
      <div class="form-group mt-1 mb-0">
        <label for="demo-delay">Độ trễ (loading)</label>
        <select id="demo-delay" class="form-control">
          ${[0, 800, 1500, 3000].map((ms) => `<option value="${ms}" ${Number(API_CONFIG.delayMs) === ms ? 'selected' : ''}>${ms} ms</option>`).join('')}
        </select>
      </div>
      <h3>Nguồn dữ liệu</h3>
      <div class="flex-between">
        <span class="demo-mode">${mode === 'server' ? 'JSON Server :3000' : mode === 'local' ? 'LocalStorage' : 'Chưa xác định'}</span>
        <button type="button" class="btn btn-ghost" id="demo-reset">Nạp lại dữ liệu mẫu</button>
      </div>
    </div>
    <button type="button" class="demo-bar-toggle" aria-expanded="false" aria-controls="demo-panel">● DEMO</button>`;
  document.body.appendChild(bar);

  const panel = bar.querySelector('#demo-panel');
  const toggle = bar.querySelector('.demo-bar-toggle');
  const setOpen = (open) => {
    panel.classList.toggle('hidden', !open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => setOpen(panel.classList.contains('hidden')));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.classList.contains('hidden') && !document.querySelector('.modal-overlay')) setOpen(false);
  });
  bar.querySelectorAll('[data-demo-user]').forEach((btn) => {
    btn.addEventListener('click', () => quickLogin(btn.dataset.demoUser || null));
  });
  const applyFlags = () => {
    setApiFlags({
      forceError: bar.querySelector('#demo-force-error').checked,
      forceEmpty: bar.querySelector('#demo-force-empty').checked,
      delayMs: Number(bar.querySelector('#demo-delay').value)
    });
    showToast('Đã đổi chế độ mô phỏng. Đang tải lại trang…', 'info');
    setTimeout(() => window.location.reload(), 600);
  };
  bar.querySelector('#demo-force-error').addEventListener('change', applyFlags);
  bar.querySelector('#demo-force-empty').addEventListener('change', applyFlags);
  bar.querySelector('#demo-delay').addEventListener('change', applyFlags);
  bar.querySelector('#demo-reset').addEventListener('click', async () => {
    const ok = await confirmDialog('Ghi đè toàn bộ dữ liệu LocalStorage bằng dữ liệu mẫu ban đầu?', { confirmText: 'Nạp lại', danger: true });
    if (!ok) return;
    resetLocalDatabase();
    showToast('Đã nạp lại dữ liệu mẫu.', 'success');
    setTimeout(() => window.location.reload(), 600);
  });
}

/* ---------- Khởi tạo trang ---------- */
function applyPreferences() {
  document.documentElement.setAttribute('data-theme', getTheme());
  document.documentElement.setAttribute('data-font-size', getFontSize());
}

function bindShellEvents(shell) {
  const menuToggle = shell.querySelector('#menu-toggle');
  const backdrop = shell.querySelector('.sidebar-backdrop');
  const setSidebar = (open) => {
    shell.classList.toggle('sidebar-open', open);
    if (menuToggle) menuToggle.setAttribute('aria-expanded', String(open));
  };
  if (menuToggle) menuToggle.addEventListener('click', () => setSidebar(!shell.classList.contains('sidebar-open')));
  if (backdrop) backdrop.addEventListener('click', () => setSidebar(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && shell.classList.contains('sidebar-open')) setSidebar(false);
  });

  const themeBtn = shell.querySelector('#theme-toggle');
  if (themeBtn) themeBtn.addEventListener('click', () => setTheme(getTheme() === 'dark' ? 'light' : 'dark'));

  shell.querySelectorAll('[data-logout]').forEach((logoutBtn) => {
    logoutBtn.addEventListener('click', async () => {
      const ok = await confirmDialog('Bạn có chắc muốn đăng xuất khỏi StemQuest?', { confirmText: 'Đăng xuất' });
      if (ok) logout();
    });
  });
}

/** Dùng lại điểm chèn có sẵn trong HTML (#app-header, #app-sidebar, #app-footer), thiếu thì tạo mới. */
function shellSlot(shell, tag, id) {
  const slot = shell.querySelector(`#${id}`) || document.createElement(tag);
  slot.id = id;
  slot.classList.add(id);
  return slot;
}

async function decorateAsync(user, role, main) {
  try {
    const config = await getAll('programConfig');
    if (config && config.maintenanceMode && role !== 'admin' && main) {
      const banner = document.createElement('div');
      banner.className = 'maintenance-banner';
      banner.setAttribute('role', 'status');
      banner.textContent = 'Hệ thống đang ở chế độ bảo trì. Một số chức năng có thể tạm ngưng.';
      main.prepend(banner);
    }
  } catch {
    /* Không chặn trang nếu lỗi cấu hình */
  }
  if (!user) return;
  try {
    const unread = await getAll('notifications', { userId: user.id, isRead: false });
    const btn = document.getElementById('notify-btn');
    if (btn && unread.length) {
      btn.insertAdjacentHTML('beforeend', '<span class="dot" aria-hidden="true"></span>');
      btn.setAttribute('aria-label', `Thông báo (${unread.length} chưa đọc)`);
    }
  } catch {
    /* Bỏ qua: chấm đỏ thông báo không bắt buộc */
  }
}

/**
 * Khởi tạo khung trang. HTML trang cần có:
 *   <div class="app-shell" id="app">
 *     <header id="app-header"></header><aside id="app-sidebar"></aside>
 *     <main class="app-main" id="main-content">…</main>
 *     <footer id="app-footer"></footer>
 *   </div>
 * Ba điểm chèn header/aside/footer là tùy chọn: nếu thiếu, hàm tự tạo.
 * layout: 'public' dùng khung trang Khách (không sidebar) kể cả khi đã đăng nhập.
 * Liên kết có data-nav="tên-trang" được gán href qua BASE_PATH.
 * @param {{ allowedRoles?: string[], pageTitle?: string, activeNav?: string, layout?: 'app'|'public' }} options
 * @returns {{ user: object|null, role: string } | null} null nếu bị chặn và đang chuyển hướng.
 */
export function initApp({ allowedRoles = ROLES, pageTitle = '', activeNav = '', layout = 'app' } = {}) {
  applyPreferences();
  const user = getCurrentUser();
  const role = user ? user.role : 'guest';

  if (!allowedRoles.includes(role)) {
    if (!user) {
      const redirect = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.replace(`${pageUrl('login')}?redirect=${redirect}`);
    } else {
      window.location.replace(pageUrl('403'));
    }
    return null;
  }

  if (pageTitle) document.title = `${pageTitle} · StemQuest`;
  const isPublic = layout === 'public' || !user;
  document.querySelectorAll('[data-nav]').forEach((link) => { link.href = navHref(link.dataset.nav); });

  const shell = document.getElementById('app') || document.querySelector('.app-shell');
  const main = shell ? shell.querySelector('.app-main') : null;
  if (shell) {
    if (isPublic) shell.classList.add('no-sidebar');
    if (!document.querySelector('.skip-link') && main) {
      main.id = main.id || 'main-content';
      main.setAttribute('tabindex', '-1');
      document.body.insertAdjacentHTML('afterbegin', `<a class="skip-link" href="#${main.id}">Bỏ qua tới nội dung chính</a>`);
    }
    const header = shellSlot(shell, 'header', 'app-header');
    header.innerHTML = renderHeader(user, role, activeNav, isPublic, pageTitle);

    const sidebar = shellSlot(shell, 'aside', 'app-sidebar');
    sidebar.setAttribute('aria-label', 'Điều hướng chính');
    sidebar.innerHTML = `<nav>${renderSidebar(isPublic ? 'guest' : role, activeNav)}</nav>`;

    const backdrop = document.createElement('div');
    backdrop.className = 'sidebar-backdrop';

    const footer = shellSlot(shell, 'footer', 'app-footer');
    footer.innerHTML = renderFooter(isPublic);

    shell.prepend(header, sidebar, backdrop);
    shell.append(footer);
    bindShellEvents(shell);
  }

  ensureToastContainer();
  renderDemoBar();
  decorateAsync(user, role, main);
  return { user, role };
}
