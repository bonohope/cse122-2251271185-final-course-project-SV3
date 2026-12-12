/* =====================================================================
   StemQuest — js/modules/admin-config.js (SV3)
   Cấu hình chương trình · Phân môn S-T-E-M · Huy hiệu
   ===================================================================== */
import { getAll, create, update, softDelete } from '../api.js';
import { DEFAULT_DB } from '../seed-data.js';
import {
  initApp, escapeHTML, renderState, showToast, openModal, confirmDialog,
  statusBadge, setFieldError
} from '../main.js';

const ctx = initApp({ allowedRoles: ['admin'], pageTitle: 'Cấu hình chương trình', activeNav: 'admin-program-config' });

const BADGE_ICONS = {
  eye: '<circle cx="12" cy="12" r="3"/><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>'
};
const ICON_LABELS = { eye: 'Con mắt', wrench: 'Cờ lê', chart: 'Biểu đồ', bulb: 'Bóng đèn', bolt: 'Tia sét', star: 'Ngôi sao' };

const badgeIcon = (name) => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${BADGE_ICONS[name] || BADGE_ICONS.star}</svg>`;

const state = { config: null, subjects: [], badges: [], challenges: [] };

const els = {
  configForm: document.getElementById('config-form'),
  configStatus: document.getElementById('config-status'),
  subjectsBox: document.getElementById('subjects-grid'),
  badgesBox: document.getElementById('badges-table'),
  addBadgeBtn: document.getElementById('add-badge-btn'),
  badgeFilter: document.getElementById('badge-filter')
};

if (ctx) {
  load();
  els.addBadgeBtn.addEventListener('click', () => openBadgeForm(null));
  els.badgeFilter.addEventListener('change', renderBadges);
}

async function load() {
  els.configForm.classList.add('hidden');
  renderState(els.configStatus, 'loading', { title: 'Đang tải cấu hình…' });
  renderState(els.subjectsBox, 'loading');
  renderState(els.badgesBox, 'loading');
  try {
    const [config, subjects, badges, challenges] = await Promise.all([
      getAll('programConfig'), getAll('subjects'), getAll('badges'), getAll('challenges')
    ]);
    Object.assign(state, { config, subjects, badges, challenges });
  } catch (error) {
    [els.configStatus, els.subjectsBox, els.badgesBox].forEach((el) => renderState(el, 'error', { message: error.message, onAction: load }));
    return;
  }
  renderConfig();
  renderSubjects();
  renderBadges();
}

/* =====================================================================
   1) CẤU HÌNH CHƯƠNG TRÌNH
   ===================================================================== */
function renderConfig() {
  const cfg = state.config;
  if (!cfg || typeof cfg !== 'object') {
    renderState(els.configStatus, 'empty', { title: 'Chưa có cấu hình chương trình' });
    return;
  }
  els.configStatus.innerHTML = '';
  els.configForm.classList.remove('hidden');
  const f = (id) => els.configForm.querySelector(`#${id}`);
  const fill = () => {
    f('cfg-year').value = cfg.academicYear || '';
    f('cfg-start').value = cfg.startDate || '';
    f('cfg-end').value = cfg.endDate || '';
    f('cfg-challenges').checked = cfg.allowChallenges !== false;
    f('cfg-time').value = cfg.defaultChallengeTime || 300;
    f('cfg-guest').checked = Boolean(cfg.allowGuestPreview);
    f('cfg-maintenance').checked = Boolean(cfg.maintenanceMode);
    Object.keys(rules).forEach((id) => setFieldError(f(id), ''));
    updateTimeHint();
    updateDirty();
  };

  const saveBtn = els.configForm.querySelector('[type="submit"]');
  const resetBtn = els.configForm.querySelector('[data-reset]');

  function current() {
    return {
      academicYear: f('cfg-year').value.trim(),
      startDate: f('cfg-start').value,
      endDate: f('cfg-end').value,
      allowChallenges: f('cfg-challenges').checked,
      defaultChallengeTime: Number(f('cfg-time').value),
      allowGuestPreview: f('cfg-guest').checked,
      maintenanceMode: f('cfg-maintenance').checked
    };
  }
  function updateDirty() {
    const now = current();
    const dirty = Object.keys(now).some((key) => now[key] !== cfg[key]);
    saveBtn.disabled = !dirty;
    resetBtn.disabled = !dirty;
    els.configForm.querySelector('#cfg-dirty').textContent = dirty ? 'Có thay đổi chưa lưu' : 'Mọi thay đổi đã được lưu';
    f('cfg-maintenance-warning').classList.toggle('hidden', !now.maintenanceMode);
  }
  function updateTimeHint() {
    const sec = Number(f('cfg-time').value) || 0;
    f('cfg-time-hint').textContent = `Tương đương ${Math.floor(sec / 60)} phút${sec % 60 ? ` ${sec % 60} giây` : ''}. Giới hạn từ 60 đến 3600 giây.`;
  }

  const rules = {
    'cfg-year': () => {
      const v = f('cfg-year').value.trim();
      const match = /^(\d{4})-(\d{4})$/.exec(v);
      if (!match) return 'Năm học có dạng YYYY-YYYY (VD: 2026-2027).';
      if (Number(match[2]) !== Number(match[1]) + 1) return 'Năm sau phải lớn hơn năm trước đúng 1 năm.';
      return '';
    },
    'cfg-start': () => (f('cfg-start').value ? '' : 'Vui lòng chọn ngày bắt đầu.'),
    'cfg-end': () => {
      if (!f('cfg-end').value) return 'Vui lòng chọn ngày kết thúc.';
      return f('cfg-end').value > f('cfg-start').value ? '' : 'Ngày kết thúc phải sau ngày bắt đầu.';
    },
    'cfg-time': () => {
      const v = Number(f('cfg-time').value);
      if (!Number.isInteger(v) || v < 60 || v > 3600) return 'Thời gian là số nguyên từ 60 đến 3600 giây.';
      return '';
    }
  };
  const validate = (id) => {
    const message = rules[id]();
    setFieldError(f(id), message);
    return !message;
  };

  if (!els.configForm.dataset.bound) {
    els.configForm.dataset.bound = 'true';
    els.configForm.addEventListener('input', () => { updateTimeHint(); updateDirty(); });
    Object.keys(rules).forEach((id) => f(id).addEventListener('blur', () => validate(id)));
    resetBtn.addEventListener('click', fill);
    els.configForm.querySelector('#cfg-defaults').addEventListener('click', async () => {
      const ok = await confirmDialog('Đưa thiết lập chung và 4 phân môn về giá trị mặc định của chương trình? Huy hiệu không bị ảnh hưởng.', {
        title: 'Khôi phục mặc định', confirmText: 'Khôi phục', danger: true
      });
      if (!ok) return;
      try {
        Object.assign(cfg, await update('programConfig', cfg.id, DEFAULT_DB.programConfig));
        for (const subject of state.subjects) {
          const original = DEFAULT_DB.subjects.find((s) => s.id === subject.id);
          if (original) Object.assign(subject, await update('subjects', subject.id, original));
        }
        fill();
        renderSubjects();
        showToast('Đã khôi phục cấu hình mặc định.', 'success');
      } catch (error) {
        showToast(`Khôi phục thất bại: ${error.message}`, 'error');
      }
    });
    els.configForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!Object.keys(rules).map(validate).every(Boolean)) {
        els.configForm.querySelector('[aria-invalid="true"]').focus();
        return;
      }
      const payload = current();
      if (payload.maintenanceMode && !cfg.maintenanceMode) {
        const ok = await confirmDialog('Bật chế độ bảo trì sẽ hiển thị cảnh báo cho mọi Học sinh và Giáo viên. Tiếp tục?', { confirmText: 'Bật bảo trì', danger: true });
        if (!ok) return;
      }
      saveBtn.disabled = true;
      try {
        const saved = await update('programConfig', cfg.id, payload);
        Object.assign(cfg, saved);
        showToast('Đã lưu cấu hình chương trình.', 'success');
        updateDirty();
      } catch (error) {
        saveBtn.disabled = false;
        showToast(`Lưu cấu hình thất bại: ${error.message}`, 'error');
      }
    });
  }
  fill();
}

/* =====================================================================
   2) PHÂN MÔN S-T-E-M (sửa · vô hiệu hóa · kích hoạt)
   ===================================================================== */
function renderSubjects() {
  if (!state.subjects.length) {
    renderState(els.subjectsBox, 'empty', { title: 'Chưa có phân môn', message: 'Kiểm tra lại dữ liệu mẫu (db.json).' });
    return;
  }
  const order = (s) => 'STEM'.indexOf(s.code);
  const subjects = state.subjects.slice().sort((a, b) => order(a) - order(b));
  els.subjectsBox.innerHTML = `<div class="subject-grid">${subjects.map((s) => {
    const count = state.challenges.filter((c) => c.subjectId === s.id).length;
    const active = s.status === 'active';
    return `
      <article class="subject-config ${active ? '' : 'is-off'}">
        <span class="subject-code" style="background:${escapeHTML(s.color)}">${escapeHTML(s.code)}</span>
        <div class="subject-info">
          <div class="flex flex-wrap"><h3 class="mb-0">${escapeHTML(s.name)}</h3>${statusBadge(s.status)}</div>
          <p class="text-small text-muted">${escapeHTML(s.description)}</p>
          <dl class="subject-facts">
            <div><dt>Mã môn</dt><dd class="mono">${escapeHTML(s.code)}</dd></div>
            <div><dt>Màu nhận diện</dt><dd class="mono">${escapeHTML(s.color)}</dd></div>
            <div><dt>Thử thách</dt><dd>${count}</dd></div>
          </dl>
          <div class="btn-group">
            <button type="button" class="btn btn-secondary btn-sm" data-subject-edit="${escapeHTML(s.id)}">Sửa</button>
            <button type="button" class="btn btn-ghost btn-sm" data-subject-toggle="${escapeHTML(s.id)}">${active ? 'Vô hiệu hóa' : 'Kích hoạt'}</button>
          </div>
        </div>
      </article>`;
  }).join('')}</div>`;
  els.subjectsBox.querySelectorAll('[data-subject-edit]').forEach((btn) => btn.addEventListener('click', () => openSubjectForm(state.subjects.find((s) => s.id === btn.dataset.subjectEdit))));
  els.subjectsBox.querySelectorAll('[data-subject-toggle]').forEach((btn) => btn.addEventListener('click', () => toggleSubject(state.subjects.find((s) => s.id === btn.dataset.subjectToggle))));
}

async function toggleSubject(subject) {
  if (!subject) return;
  const disabling = subject.status === 'active';
  const used = state.challenges.filter((c) => c.subjectId === subject.id && c.status === 'active').length;
  const message = disabling
    ? `Vô hiệu hóa phân môn "${subject.name}"? ${used ? `${used} thử thách đang mở của phân môn này sẽ bị ẩn khỏi trang Khách.` : ''}`
    : `Kích hoạt lại phân môn "${subject.name}"?`;
  const ok = await confirmDialog(message, { confirmText: disabling ? 'Vô hiệu hóa' : 'Kích hoạt', danger: disabling });
  if (!ok) return;
  try {
    const saved = disabling ? await softDelete('subjects', subject.id, 'disabled') : await update('subjects', subject.id, { status: 'active' });
    Object.assign(subject, saved);
    showToast(disabling ? 'Đã vô hiệu hóa phân môn.' : 'Đã kích hoạt phân môn.', 'success');
    renderSubjects();
  } catch (error) {
    showToast(`Thao tác thất bại: ${error.message}`, 'error');
  }
}

function openSubjectForm(subject) {
  if (!subject) return;
  const modal = openModal({
    title: `Sửa phân môn ${subject.code}`,
    bodyHTML: `
      <form id="subject-form" novalidate>
        <div class="form-row">
          <div class="form-group">
            <label for="sf-name">Tên phân môn *</label>
            <input id="sf-name" class="form-control" maxlength="40" value="${escapeHTML(subject.name)}" aria-describedby="sf-name-error">
            <div class="form-error" id="sf-name-error" aria-live="polite"></div>
          </div>
          <div class="form-group">
            <label for="sf-color">Màu định danh</label>
            <input id="sf-color" type="color" class="form-control" value="${escapeHTML(subject.color)}">
            <div class="form-hint">Màu chuẩn hợp đồng thiết kế; chỉ đổi khi cả nhóm thống nhất.</div>
          </div>
        </div>
        <div class="form-group">
          <label for="sf-description">Mô tả *</label>
          <textarea id="sf-description" class="form-control" maxlength="300" aria-describedby="sf-description-error">${escapeHTML(subject.description)}</textarea>
          <div class="form-error" id="sf-description-error" aria-live="polite"></div>
        </div>
      </form>`,
    footerHTML: `
      <button type="button" class="btn btn-secondary" data-modal-close>Hủy</button>
      <button type="submit" form="subject-form" class="btn btn-primary">Lưu</button>`
  });
  const form = modal.box.querySelector('#subject-form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = form.querySelector('#sf-name');
    const desc = form.querySelector('#sf-description');
    setFieldError(name, name.value.trim().length < 2 ? 'Tên tối thiểu 2 ký tự.' : '');
    setFieldError(desc, desc.value.trim().length < 10 ? 'Mô tả tối thiểu 10 ký tự.' : '');
    if (form.querySelector('[aria-invalid="true"]')) return;
    try {
      const saved = await update('subjects', subject.id, {
        name: name.value.trim(),
        description: desc.value.trim(),
        color: form.querySelector('#sf-color').value.toUpperCase()
      });
      Object.assign(subject, saved);
      modal.close();
      showToast('Đã cập nhật phân môn.', 'success');
      renderSubjects();
    } catch (error) {
      showToast(`Lưu thất bại: ${error.message}`, 'error');
    }
  });
}

/* =====================================================================
   3) HUY HIỆU (thêm · sửa · vô hiệu hóa · lưu trữ)
   ===================================================================== */
function renderBadges() {
  const filter = els.badgeFilter.value;
  const list = state.badges
    .filter((b) => (filter ? b.status === filter : b.status !== 'archived'))
    .sort((a, b) => a.pointsRequired - b.pointsRequired);
  if (!list.length) {
    renderState(els.badgesBox, 'empty', {
      title: filter === 'archived' ? 'Chưa có huy hiệu lưu trữ' : 'Chưa có huy hiệu',
      message: 'Huy hiệu giúp ghi nhận thành tích học sinh.',
      actionText: 'Thêm huy hiệu',
      onAction: () => openBadgeForm(null)
    });
    return;
  }
  els.badgesBox.innerHTML = `
    <div class="table-wrap">
      <table class="data-table">
        <caption class="sr-only">Danh sách huy hiệu</caption>
        <thead><tr><th scope="col">Huy hiệu</th><th scope="col">Tiêu chí</th><th scope="col">Điểm yêu cầu</th><th scope="col">Trạng thái</th><th scope="col" class="col-actions">Thao tác</th></tr></thead>
        <tbody>
          ${list.map((b) => `
            <tr>
              <td data-label="Huy hiệu"><div class="badge-cell"><span class="badge-icon">${badgeIcon(b.icon)}</span><strong>${escapeHTML(b.name)}</strong></div></td>
              <td data-label="Tiêu chí" class="cell-desc">${escapeHTML(b.criteria)}</td>
              <td data-label="Điểm" class="mono">${escapeHTML(b.pointsRequired)}</td>
              <td data-label="Trạng thái">${statusBadge(b.status)}</td>
              <td data-label="Thao tác" class="col-actions">
                <div class="cell-actions">
                  ${b.status === 'archived'
                    ? `<button type="button" class="btn btn-secondary btn-sm" data-badge-action="restore" data-id="${escapeHTML(b.id)}">Khôi phục</button>`
                    : `<button type="button" class="btn btn-ghost btn-sm" data-badge-action="edit" data-id="${escapeHTML(b.id)}">Sửa</button>
                       <button type="button" class="btn btn-secondary btn-sm" data-badge-action="${b.status === 'active' ? 'disable' : 'enable'}" data-id="${escapeHTML(b.id)}">${b.status === 'active' ? 'Vô hiệu hóa' : 'Kích hoạt'}</button>
                       <button type="button" class="btn btn-ghost btn-sm" data-badge-action="archive" data-id="${escapeHTML(b.id)}">Lưu trữ</button>`}
                </div>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
  els.badgesBox.querySelectorAll('[data-badge-action]').forEach((btn) => {
    btn.addEventListener('click', () => handleBadgeAction(btn.dataset.badgeAction, btn.dataset.id));
  });
}

async function handleBadgeAction(action, id) {
  const badge = state.badges.find((b) => b.id === id);
  if (!badge) return;
  if (action === 'edit') {
    openBadgeForm(badge);
    return;
  }
  const config = {
    disable: { msg: `Vô hiệu hóa huy hiệu "${badge.name}"? Học sinh sẽ không nhận thêm huy hiệu này.`, btn: 'Vô hiệu hóa', danger: true, run: () => softDelete('badges', id, 'disabled'), done: 'Đã vô hiệu hóa huy hiệu.' },
    enable: { msg: `Kích hoạt lại huy hiệu "${badge.name}"?`, btn: 'Kích hoạt', danger: false, run: () => update('badges', id, { status: 'active' }), done: 'Đã kích hoạt huy hiệu.' },
    archive: { msg: `Lưu trữ huy hiệu "${badge.name}"? Có thể khôi phục trong bộ lọc "Đã lưu trữ".`, btn: 'Lưu trữ', danger: true, run: () => softDelete('badges', id, 'archived'), done: 'Đã lưu trữ huy hiệu.' },
    restore: { msg: `Khôi phục huy hiệu "${badge.name}" ở trạng thái vô hiệu hóa?`, btn: 'Khôi phục', danger: false, run: () => update('badges', id, { status: 'disabled' }), done: 'Đã khôi phục huy hiệu.' }
  }[action];
  if (!config) return;
  const ok = await confirmDialog(config.msg, { confirmText: config.btn, danger: config.danger });
  if (!ok) return;
  try {
    Object.assign(badge, await config.run());
    showToast(config.done, 'success');
    renderBadges();
  } catch (error) {
    showToast(`Thao tác thất bại: ${error.message}`, 'error');
  }
}

function openBadgeForm(badge) {
  const isEdit = Boolean(badge);
  const selectedIcon = badge?.icon || 'star';
  const modal = openModal({
    title: isEdit ? `Sửa huy hiệu "${badge.name}"` : 'Thêm huy hiệu mới',
    bodyHTML: `
      <form id="badge-form" novalidate>
        <div class="form-row">
          <div class="form-group">
            <label for="bf-name">Tên huy hiệu *</label>
            <input id="bf-name" class="form-control" maxlength="40" value="${escapeHTML(badge?.name || '')}" aria-describedby="bf-name-error">
            <div class="form-error" id="bf-name-error" aria-live="polite"></div>
          </div>
          <div class="form-group">
            <label for="bf-points">Điểm yêu cầu *</label>
            <input id="bf-points" type="number" min="0" max="10000" step="10" class="form-control mono" value="${escapeHTML(badge?.pointsRequired ?? 100)}" aria-describedby="bf-points-error">
            <div class="form-error" id="bf-points-error" aria-live="polite"></div>
          </div>
        </div>
        <div class="form-group">
          <label for="bf-criteria">Tiêu chí đạt *</label>
          <textarea id="bf-criteria" class="form-control" maxlength="200" rows="3" aria-describedby="bf-criteria-error">${escapeHTML(badge?.criteria || '')}</textarea>
          <div class="form-error" id="bf-criteria-error" aria-live="polite"></div>
        </div>
        <fieldset class="icon-picker">
          <legend class="form-label">Biểu tượng</legend>
          ${Object.keys(BADGE_ICONS).map((name) => `
            <label class="icon-option">
              <input type="radio" name="bf-icon" value="${name}" ${name === selectedIcon ? 'checked' : ''}>
              <span class="badge-icon" title="${escapeHTML(ICON_LABELS[name])}">${badgeIcon(name)}</span>
              <span class="sr-only">${escapeHTML(ICON_LABELS[name])}</span>
            </label>`).join('')}
        </fieldset>
        ${isEdit ? '' : `
        <div class="form-group mt-2">
          <label class="switch"><input type="checkbox" id="bf-active" checked><span class="switch-track"></span>Kích hoạt ngay</label>
        </div>`}
      </form>`,
    footerHTML: `
      <button type="button" class="btn btn-secondary" data-modal-close>Hủy</button>
      <button type="submit" form="badge-form" class="btn btn-primary">${isEdit ? 'Lưu thay đổi' : 'Tạo huy hiệu'}</button>`
  });
  const form = modal.box.querySelector('#badge-form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = form.querySelector('#bf-name');
    const points = form.querySelector('#bf-points');
    const criteria = form.querySelector('#bf-criteria');
    const nameValue = name.value.trim();
    const pointsValue = Number(points.value);
    let nameError = '';
    if (nameValue.length < 2) nameError = 'Tên tối thiểu 2 ký tự.';
    else if (state.badges.some((b) => b.name.toLowerCase() === nameValue.toLowerCase() && b.id !== badge?.id)) nameError = 'Tên huy hiệu đã tồn tại.';
    setFieldError(name, nameError);
    setFieldError(points, !Number.isInteger(pointsValue) || pointsValue < 0 || pointsValue > 10000 ? 'Điểm là số nguyên 0–10000.' : '');
    setFieldError(criteria, criteria.value.trim().length < 10 ? 'Tiêu chí tối thiểu 10 ký tự.' : '');
    const invalid = form.querySelector('[aria-invalid="true"]');
    if (invalid) {
      invalid.focus();
      return;
    }
    const payload = {
      name: nameValue,
      criteria: criteria.value.trim(),
      pointsRequired: pointsValue,
      icon: form.querySelector('input[name="bf-icon"]:checked')?.value || 'star'
    };
    try {
      if (isEdit) {
        Object.assign(badge, await update('badges', badge.id, payload));
        showToast('Đã cập nhật huy hiệu.', 'success');
      } else {
        payload.status = form.querySelector('#bf-active').checked ? 'active' : 'disabled';
        state.badges.push(await create('badges', payload));
        showToast('Đã tạo huy hiệu mới.', 'success');
      }
      modal.close();
      renderBadges();
    } catch (error) {
      showToast(`Lưu thất bại: ${error.message}`, 'error');
    }
  });
}
