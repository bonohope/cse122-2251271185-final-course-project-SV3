/* =====================================================================
   StemQuest — js/modules/profile-settings.js (SV3)
   Hồ sơ cá nhân (profile.html) · Cài đặt (settings.html)
   ===================================================================== */
import { getAll, getById, update, API_CONFIG, setApiFlags, getApiMode, resetLocalDatabase } from '../api.js';
import {
  initApp, escapeHTML, renderState, showToast, confirmDialog, statusBadge, formatDate,
  ROLE_LABELS, initials, isValidEmail, setFieldError, setCurrentUser, getCurrentUser, logout,
  getTheme, setTheme, getFontSize, setFontSize, isDemoBarEnabled, setDemoBarEnabled
} from '../main.js';
import { buildActivities } from './activity.js';

const $ = (id) => document.getElementById(id);

/* =====================================================================
   DÙNG CHUNG CHO HAI TRANG
   ===================================================================== */
async function loadAccount(sessionUser) {
  const user = await getById('users', sessionUser.id);
  if (user.status !== 'active') {
    showToast('Tài khoản của bạn đã bị vô hiệu hóa hoặc lưu trữ. Vui lòng liên hệ Quản trị viên.', 'error');
    setTimeout(logout, 1800);
    return null;
  }
  return user;
}

/** Trả về chuỗi lỗi, hoặc '' nếu hợp lệ. */
const nameError = (value) => (value.trim().length < 2 || value.trim().length > 60 ? 'Họ tên dài từ 2 đến 60 ký tự.' : '');

async function emailError(value, user) {
  const email = value.trim().toLowerCase();
  if (!isValidEmail(email)) return 'Email chưa đúng định dạng.';
  if (email === user.email.toLowerCase()) return '';
  const same = await getAll('users', { email });
  return same.some((u) => u.id !== user.id) ? 'Email đã được dùng cho tài khoản khác.' : '';
}

/** Ghi thay đổi vào bảng users, phiên đăng nhập và tên hiển thị trên header. */
async function saveAccount(user, changes) {
  const saved = await update('users', user.id, changes);
  Object.assign(user, saved);
  setCurrentUser(saved);
  document.querySelectorAll('.user-chip .user-name').forEach((el) => { el.textContent = saved.fullName; });
  document.querySelectorAll('.user-chip .avatar').forEach((el) => { el.textContent = initials(saved.fullName); });
}

/* =====================================================================
   HỒ SƠ CÁ NHÂN
   ===================================================================== */
async function initProfile({ user: sessionUser }) {
  const card = $('profile-card');
  const activityBox = $('profile-activity');
  renderState(card, 'loading', { title: 'Đang tải hồ sơ…' });
  renderState(activityBox, 'loading');

  let user;
  try {
    user = await loadAccount(sessionUser);
  } catch (error) {
    renderState(card, 'error', { message: error.status === 404 ? 'Tài khoản không còn tồn tại.' : error.message, onAction: () => window.location.reload() });
    activityBox.innerHTML = '';
    return;
  }
  if (!user) return;
  renderProfileCard(card, user);
  bindInfoForm($('info-form'), user, card);
  renderProfileActivity(activityBox, user);
}

function renderProfileCard(card, user) {
  card.innerHTML = `
    <div class="profile-hero">
      <span class="avatar avatar-lg">${escapeHTML(initials(user.fullName))}</span>
      <div>
        <h2 class="mb-0">${escapeHTML(user.fullName)}</h2>
        <div class="flex mt-1"><span class="role-tag">${escapeHTML(ROLE_LABELS[user.role])}</span>${statusBadge(user.status)}</div>
      </div>
    </div>
    <dl class="kv profile-facts">
      <dt>Email</dt><dd>${escapeHTML(user.email)}</dd>
      <dt>Tên đăng nhập</dt><dd class="mono">${escapeHTML(user.username)}</dd>
      <dt>Số điện thoại</dt><dd>${escapeHTML(user.phone || 'Chưa cập nhật')}</dd>
      <dt>Vai trò</dt><dd>${escapeHTML(ROLE_LABELS[user.role])}</dd>
      <dt>Lớp học</dt><dd>${escapeHTML(user.classId || 'Không có')}</dd>
      <dt>Ngày tham gia</dt><dd>${formatDate(user.createdAt)}</dd>
    </dl>`;
}

function bindInfoForm(form, user, card) {
  const fields = { fullName: $('pf-fullName'), email: $('pf-email'), phone: $('pf-phone'), classId: $('pf-classId') };
  const saveBtn = form.querySelector('[type="submit"]');
  const cancelBtn = form.querySelector('[data-cancel]');
  const status = $('pf-status');

  const read = () => ({
    fullName: fields.fullName.value.trim(),
    email: fields.email.value.trim().toLowerCase(),
    phone: fields.phone.value.trim(),
    classId: fields.classId.value.trim().toUpperCase()
  });
  const refresh = () => {
    const now = read();
    const dirty = Object.keys(now).some((key) => now[key] !== (user[key] || ''));
    saveBtn.disabled = !dirty;
    cancelBtn.disabled = !dirty;
    status.textContent = dirty ? 'Có thay đổi chưa lưu' : '';
  };
  const fill = () => {
    Object.entries(fields).forEach(([key, input]) => {
      input.value = user[key] || '';
      input.disabled = false;
      setFieldError(input, '');
    });
    refresh();
  };

  form.addEventListener('input', refresh);
  cancelBtn.addEventListener('click', fill);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = read();
    saveBtn.disabled = true;
    try {
      setFieldError(fields.fullName, nameError(values.fullName));
      setFieldError(fields.email, await emailError(values.email, user));
      setFieldError(fields.phone, !values.phone || /^0\d{9}$/.test(values.phone.replace(/[\s.]/g, '')) ? '' : 'Số điện thoại gồm 10 chữ số và bắt đầu bằng 0.');
      let classError = '';
      if (user.role === 'student' && !values.classId) classError = 'Học sinh bắt buộc có lớp.';
      else if (values.classId && !/^([6-9]|1[0-2])[A-Z]\d{0,2}$/.test(values.classId)) classError = 'Định dạng lớp chưa đúng (VD: 9A3, 10A1).';
      setFieldError(fields.classId, classError);
      const invalid = form.querySelector('[aria-invalid="true"]');
      if (invalid) {
        invalid.focus();
        saveBtn.disabled = false;
        return;
      }
      await saveAccount(user, values);
      renderProfileCard(card, user);
      fill();
      status.textContent = 'Đã lưu';
      showToast('Đã cập nhật hồ sơ cá nhân.', 'success');
    } catch (error) {
      saveBtn.disabled = false;
      showToast(`Cập nhật thất bại: ${error.message}`, 'error');
    }
  });
  fill();
}

async function renderProfileActivity(box, user) {
  try {
    const keys = ['users', 'projects', 'challenges', 'submissions', 'scores', 'feedbacks'];
    const results = await Promise.all(keys.map((key) => getAll(key)));
    const all = buildActivities(Object.fromEntries(keys.map((key, i) => [key, results[i]])));
    // Quản trị viên xem hoạt động toàn hệ thống; vai trò khác chỉ xem của mình
    const isAdmin = user.role === 'admin';
    const rows = (isAdmin ? all : all.filter((a) => a.userId === user.id)).slice(0, 5);
    $('activity-scope').textContent = isAdmin ? 'Toàn hệ thống do bạn quản lý' : '';
    if (!rows.length) {
      renderState(box, 'empty', { title: 'Chưa có hoạt động', message: 'Bài nộp và dự án của bạn sẽ xuất hiện ở đây.' });
      return;
    }
    box.innerHTML = `
      <div class="table-wrap"><table class="data-table">
        <thead><tr>${isAdmin ? '<th scope="col">Người dùng</th>' : ''}<th scope="col">Hoạt động</th><th scope="col">Thời gian</th><th scope="col">Trạng thái</th></tr></thead>
        <tbody>${rows.map((a) => `
          <tr>
            ${isAdmin ? `<td data-label="Người dùng">${escapeHTML(a.userName)}</td>` : ''}
            <td data-label="Hoạt động">${escapeHTML(a.action)}</td>
            <td data-label="Thời gian" class="nowrap">${formatDate(a.at, true)}</td>
            <td data-label="Trạng thái">${statusBadge(a.status)}</td>
          </tr>`).join('')}</tbody>
      </table></div>`;
  } catch (error) {
    renderState(box, 'error', { message: error.message, onAction: () => renderProfileActivity(box, user) });
  }
}

/* =====================================================================
   CÀI ĐẶT
   Giao diện được xem trước ngay khi chọn, chỉ ghi nhớ sau khi bấm Lưu.
   ===================================================================== */
const prefsKey = (userId) => `stemquest_notify_prefs_${userId}`;

function readPrefs(userId) {
  const defaults = { system: true, learning: true };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(prefsKey(userId)) || '{}') };
  } catch {
    return defaults;
  }
}

async function initSettings({ user: sessionUser }) {
  bindPasswordToggles();
  bindDemoTools();
  renderSession(sessionUser);

  let user;
  try {
    user = await loadAccount(sessionUser);
  } catch (error) {
    showToast(`Không tải được tài khoản: ${error.message}`, 'error');
    $('set-status').textContent = 'Không tải được tài khoản. Tải lại trang để thử lại.';
    return;
  }
  if (!user) return;
  bindSettingsForm($('settings-form'), user);
  bindPasswordForm($('password-form'), user);
}

function bindSettingsForm(form, user) {
  const name = $('set-name');
  const email = $('set-email');
  const system = $('set-notify-system');
  const learning = $('set-notify-learning');
  const saveBtn = form.querySelector('[type="submit"]');
  const cancelBtn = form.querySelector('[data-cancel]');
  const radio = (key) => form.querySelector(`input[name="${key}"]:checked`)?.value;

  const saved = () => {
    const prefs = readPrefs(user.id);
    return { name: user.fullName, email: user.email, theme: getTheme(), font: getFontSize(), system: prefs.system, learning: prefs.learning };
  };
  const read = () => ({
    name: name.value.trim(), email: email.value.trim().toLowerCase(),
    theme: radio('theme'), font: radio('font-size'), system: system.checked, learning: learning.checked
  });
  const refresh = () => {
    const now = read();
    const base = saved();
    const dirty = Object.keys(now).some((key) => now[key] !== base[key]);
    saveBtn.disabled = !dirty;
    cancelBtn.disabled = !dirty;
    $('set-status').textContent = dirty ? 'Có thay đổi chưa lưu' : 'Mọi thay đổi đã được lưu';
  };
  const preview = () => {
    document.documentElement.setAttribute('data-theme', radio('theme'));
    document.documentElement.setAttribute('data-font-size', radio('font-size'));
  };
  const fill = () => {
    const base = saved();
    name.value = base.name;
    email.value = base.email;
    form.querySelector(`input[name="theme"][value="${base.theme}"]`).checked = true;
    form.querySelector(`input[name="font-size"][value="${base.font}"]`).checked = true;
    system.checked = base.system;
    learning.checked = base.learning;
    [name, email].forEach((input) => { input.disabled = false; setFieldError(input, ''); });
    preview();
    refresh();
  };

  form.addEventListener('input', () => { preview(); refresh(); });
  cancelBtn.addEventListener('click', fill);
  // Đổi giao diện bằng nút trên header thì cập nhật lại lựa chọn ở đây
  document.addEventListener('themechange', (event) => {
    form.querySelector(`input[name="theme"][value="${event.detail.theme}"]`).checked = true;
    refresh();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const now = read();
    saveBtn.disabled = true;
    try {
      setFieldError(name, nameError(now.name));
      setFieldError(email, await emailError(now.email, user));
      const invalid = form.querySelector('[aria-invalid="true"]');
      if (invalid) {
        invalid.focus();
        saveBtn.disabled = false;
        return;
      }
      if (now.name !== user.fullName || now.email !== user.email) {
        await saveAccount(user, { fullName: now.name, email: now.email });
        renderSession(getCurrentUser());
      }
      localStorage.setItem(prefsKey(user.id), JSON.stringify({ system: now.system, learning: now.learning }));
      setFontSize(now.font);
      setTheme(now.theme);
      refresh();
      showToast('Đã lưu cài đặt.', 'success');
    } catch (error) {
      saveBtn.disabled = false;
      showToast(`Lưu thất bại: ${error.message}`, 'error');
    }
  });
  fill();
}

/* ---------- Mật khẩu ---------- */
function passwordStrength(value) {
  let score = 0;
  if (value.length >= 8) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  return { level: score, label: ['Rất yếu', 'Yếu', 'Trung bình', 'Khá', 'Mạnh'][score] };
}

function bindPasswordForm(form, user) {
  const current = $('pw-current');
  const next = $('pw-new');
  const confirmInput = $('pw-confirm');
  const meter = $('pw-meter');
  const submitBtn = form.querySelector('[type="submit"]');
  const showStrength = () => {
    const strength = passwordStrength(next.value);
    meter.dataset.level = next.value ? strength.level : '';
    meter.querySelector('.meter-label').textContent = next.value ? `Độ mạnh: ${strength.label}` : '';
  };
  next.addEventListener('input', showStrength);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setFieldError(current, current.value ? '' : 'Vui lòng nhập mật khẩu hiện tại.');
    let nextError = '';
    if (next.value.length < 6) nextError = 'Mật khẩu mới tối thiểu 6 ký tự.';
    else if (next.value === current.value) nextError = 'Mật khẩu mới phải khác mật khẩu hiện tại.';
    setFieldError(next, nextError);
    setFieldError(confirmInput, confirmInput.value !== next.value ? 'Mật khẩu nhập lại không khớp.' : '');
    const invalid = form.querySelector('[aria-invalid="true"]');
    if (invalid) {
      invalid.focus();
      return;
    }
    submitBtn.disabled = true;
    try {
      const fresh = await getById('users', user.id);
      if (fresh.password !== current.value) {
        setFieldError(current, 'Mật khẩu hiện tại không đúng.');
        current.focus();
        return;
      }
      await update('users', user.id, { password: next.value });
      form.reset();
      showStrength();
      showToast('Đã đổi mật khẩu thành công.', 'success');
    } catch (error) {
      showToast(`Đổi mật khẩu thất bại: ${error.message}`, 'error');
    } finally {
      submitBtn.disabled = false;
    }
  });
}

function bindPasswordToggles() {
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = $(btn.dataset.togglePassword);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Ẩn' : 'Hiện';
      btn.setAttribute('aria-pressed', String(show));
    });
  });
}

/* ---------- Bảo mật & phiên đăng nhập ---------- */
function describeBrowser() {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Trình duyệt khác';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} trên ${os}` : browser;
}

function renderSession(user) {
  $('session-info').innerHTML = `
    <dl class="kv">
      <dt>Tài khoản</dt><dd><span class="mono">${escapeHTML(user.username)}</span> (${escapeHTML(ROLE_LABELS[user.role])})</dd>
      <dt>Thiết bị</dt><dd>${escapeHTML(describeBrowser())}</dd>
      <dt>Đăng nhập lúc</dt><dd>${user.loginAt ? formatDate(user.loginAt, true) : 'Không ghi nhận'}</dd>
    </dl>`;
}

/* ---------- Dữ liệu & trình diễn ---------- */
function bindDemoTools() {
  $('logout-action').addEventListener('click', async () => {
    if (await confirmDialog('Bạn có chắc muốn đăng xuất?', { confirmText: 'Đăng xuất' })) logout();
  });

  const demoToggle = $('set-demo-bar');
  demoToggle.checked = isDemoBarEnabled();
  demoToggle.addEventListener('change', () => setDemoBarEnabled(demoToggle.checked));

  const modeEl = $('api-mode');
  const showMode = () => {
    modeEl.textContent = { server: 'JSON Server tại localhost:3000', local: 'LocalStorage (JSON Server không phản hồi)' }[getApiMode()] || 'Chưa xác định';
  };
  const recheck = async () => {
    sessionStorage.removeItem('stemquest_api_mode');
    const flags = { ...API_CONFIG };
    setApiFlags({ forceError: false, forceEmpty: false, delayMs: 0 });
    try {
      await getAll('programConfig');
    } catch {
      /* chế độ vẫn được ghi nhận dù gọi lỗi */
    } finally {
      setApiFlags(flags);
    }
    showMode();
  };
  if (getApiMode() === 'unknown') recheck(); else showMode();
  $('api-recheck').addEventListener('click', async () => {
    modeEl.textContent = 'Đang kiểm tra…';
    await recheck();
    showToast('Đã kiểm tra lại kết nối.', 'info');
  });

  const flagError = $('set-force-error');
  const flagEmpty = $('set-force-empty');
  const flagDelay = $('set-delay');
  flagError.checked = API_CONFIG.forceError;
  flagEmpty.checked = API_CONFIG.forceEmpty;
  flagDelay.value = String(API_CONFIG.delayMs);
  [flagError, flagEmpty, flagDelay].forEach((el) => el.addEventListener('change', () => {
    setApiFlags({ forceError: flagError.checked, forceEmpty: flagEmpty.checked, delayMs: Number(flagDelay.value) });
    showToast('Đã lưu chế độ mô phỏng cho các lần tải tiếp theo.', 'info');
  }));

  $('reset-db').addEventListener('click', async () => {
    const ok = await confirmDialog('Mọi dữ liệu bạn đã thêm hoặc sửa trên trình duyệt này sẽ bị thay bằng dữ liệu mẫu. Không thể hoàn tác.', {
      title: 'Nạp lại dữ liệu mẫu', confirmText: 'Nạp lại', danger: true
    });
    if (!ok) return;
    resetLocalDatabase();
    showToast('Đã nạp lại dữ liệu mẫu.', 'success');
    setTimeout(() => window.location.reload(), 800);
  });
}

/* =====================================================================
   KHỞI CHẠY (đặt cuối tệp để mọi hằng số đã được khai báo)
   ===================================================================== */
const page = document.body.dataset.page;
const allowedRoles = ['student', 'teacher', 'admin'];

if (page === 'profile') {
  const ctx = initApp({ allowedRoles, pageTitle: 'Hồ sơ cá nhân', activeNav: 'profile' });
  if (ctx) initProfile(ctx);
} else if (page === 'settings') {
  const ctx = initApp({ allowedRoles, pageTitle: 'Cài đặt', activeNav: 'settings' });
  if (ctx) initSettings(ctx);
}
