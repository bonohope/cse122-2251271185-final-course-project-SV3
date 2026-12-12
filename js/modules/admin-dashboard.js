/* =====================================================================
   StemQuest — js/modules/admin-dashboard.js (SV3)
   KPI theo kỳ + 3 biểu đồ SVG thuần + hoạt động gần đây.
   Mọi con số đều tính từ dữ liệu thật trong db.json / localStorage.
   ===================================================================== */
import { getAll, update, getApiMode } from '../api.js';
import {
  initApp, escapeHTML, renderState, showToast, statusBadge, formatDate,
  initials, ROLE_LABELS, ICONS, debounce
} from '../main.js';
import { buildActivities } from './activity.js';

const DAY = 24 * 60 * 60 * 1000;
const RESOURCES = ['users', 'subjects', 'projects', 'tasks', 'challenges', 'submissions', 'scores', 'feedbacks', 'badges', 'programConfig'];
const ROLE_COLORS = { student: 'var(--role-student)', teacher: 'var(--role-teacher)', admin: 'var(--role-admin)', guest: 'var(--role-guest)' };

const $ = (id) => document.getElementById(id);
const panels = ['kpi-grid', 'growth-chart', 'role-chart', 'subject-chart', 'activity-table', 'pending-feedbacks', 'featured-projects', 'system-status', 'quick-stats'].map($);

let db = null;
let range = '30';

/* =====================================================================
   1) TẢI DỮ LIỆU
   ===================================================================== */
async function load() {
  panels.forEach((el) => renderState(el, 'loading'));
  try {
    const results = await Promise.all(RESOURCES.map((r) => getAll(r)));
    db = Object.fromEntries(RESOURCES.map((r, i) => [r, results[i]]));
  } catch (error) {
    db = null;
    panels.forEach((el, i) => renderState(el, 'error', { message: i === 0 ? error.message : '', onAction: load }));
    return;
  }
  renderPeriod();
  renderRoleChart();
  renderSubjectChart();
  renderActivities();
  renderFeedbacks();
  renderFeatured();
  renderSystem();
}

/** Chỉ các phần phụ thuộc bộ lọc thời gian. */
function renderPeriod() {
  const period = getPeriod(range);
  $('period-label').textContent = `${formatDate(period.start)} – ${formatDate(period.end - 1)}`;
  renderKpis(period);
  renderGrowthChart(period);
}

/* =====================================================================
   2) KỲ THỐNG KÊ
   Kỳ kết thúc ở ngày có bản ghi mới nhất, nhờ vậy dữ liệu mẫu
   không bị trống khi mở trang muộn hơn ngày tạo dữ liệu.
   ===================================================================== */
function startOfDay(value) {
  const d = new Date(value);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function getPeriod(key) {
  const dates = [
    ...db.users.map((u) => u.createdAt), ...db.projects.map((p) => p.createdAt),
    ...db.submissions.map((s) => s.submittedAt), ...db.feedbacks.map((f) => f.createdAt)
  ].map((d) => new Date(d).getTime()).filter(Number.isFinite);
  const end = startOfDay(dates.length ? Math.max(...dates) : Date.now()) + DAY;

  if (key === 'term') {
    const configured = startOfDay(db.programConfig?.startDate || end - 90 * DAY);
    const start = Math.min(configured, end - 7 * DAY);
    const step = Math.max(7, Math.ceil((end - start) / DAY / 14)) * DAY;
    return { start, end, step, previousStart: null };
  }
  const days = Number(key);
  return { start: end - days * DAY, end, step: (days === 7 ? 1 : 5) * DAY, previousStart: end - 2 * days * DAY };
}

const createdBefore = (list, time) => list.filter((item) => new Date(item.createdAt).getTime() < time);

/* =====================================================================
   3) KPI
   ===================================================================== */
function renderKpis({ start, end, previousStart }) {
  const baseline = previousStart === null ? 'trước học kỳ' : 'ở kỳ trước';
  const active = (role) => db.users.filter((u) => u.role === role && u.status === 'active');
  const items = [
    { label: 'Tổng người dùng', icon: ICONS.users, list: db.users },
    { label: 'Học sinh đang hoạt động', icon: ICONS.atom, list: active('student') },
    { label: 'Giáo viên đang hoạt động', icon: ICONS.user, list: active('teacher') },
    { label: 'Dự án STEM', icon: ICONS.folder, list: db.projects }
  ];
  $('kpi-grid').innerHTML = items.map(({ label, icon, list }) => {
    const now = createdBefore(list, end).length;
    const before = createdBefore(list, start).length;
    const diff = now - before;
    const percent = before ? `${diff > 0 ? '+' : ''}${((diff / before) * 100).toFixed(1).replace('.', ',')}%` : 'Mới';
    return `
      <article class="card kpi">
        <div class="kpi-top"><span class="kpi-label">${label}</span><span class="kpi-icon">${icon}</span></div>
        <div class="kpi-value">${now}</div>
        <div class="kpi-trend">
          <span class="${diff > 0 ? 'trend-up' : 'trend-flat'}">${diff > 0 ? '▲ ' : ''}${percent}</span>
          <span>so với ${before} ${baseline}</span>
        </div>
      </article>`;
  }).join('');
}

/* =====================================================================
   4) BIỂU ĐỒ SVG
   ===================================================================== */
function niceMax(max) {
  const step = Math.max(1, Math.ceil(max / 4));
  return { top: step * Math.ceil(max / step), step };
}

function yAxis({ left, right, top, height, max, step }) {
  let out = '';
  for (let v = 0; v <= max; v += step) {
    const y = Math.round(top + height - (v / max) * height) + 0.5;
    out += `<line class="${v === 0 ? 'axis-line' : 'grid-line'}" x1="${left}" x2="${right}" y1="${y}" y2="${y}"/>
      <text class="axis-text" x="${left - 10}" y="${y + 4}" text-anchor="end">${v}</text>`;
  }
  return out;
}

const shortDate = (time) => {
  const d = new Date(time);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};

function showTooltip(box, x, y, html) {
  let tip = box.querySelector('.chart-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'chart-tip';
    box.appendChild(tip);
  }
  tip.innerHTML = html;
  tip.hidden = false;
  const maxLeft = box.clientWidth - tip.offsetWidth;
  tip.style.left = `${Math.max(0, Math.min(maxLeft, x - tip.offsetWidth / 2))}px`;
  tip.style.top = `${Math.max(0, y - tip.offsetHeight - 12)}px`;
}
const hideTooltip = (box) => { const tip = box.querySelector('.chart-tip'); if (tip) tip.hidden = true; };

/* ---------- 4.1 Đường: người dùng mới ---------- */
function renderGrowthChart({ start, end, step, previousStart }) {
  const box = $('growth-chart');
  const times = db.users.map((u) => new Date(u.createdAt).getTime());
  const countIn = (from, to) => times.filter((t) => t >= from && t < to).length;
  const points = [];
  for (let from = start; from < end; from += step) {
    const to = Math.min(end, from + step);
    points.push({
      from, to, value: countIn(from, to),
      previous: previousStart === null ? null : countIn(from - (start - previousStart), to - (start - previousStart))
    });
  }
  const hasPrevious = previousStart !== null;
  $('growth-legend').innerHTML = hasPrevious
    ? '<span><i class="key-line"></i>Kỳ này</span><span><i class="key-line key-previous"></i>Kỳ trước</span>'
    : '<span><i class="key-line"></i>Người dùng mới theo tuần</span>';

  const width = Math.max(280, box.clientWidth);
  const height = 290;
  const left = 34, right = width - 14, top = 24, plotH = height - top - 34;
  const { top: max, step: yStep } = niceMax(Math.max(1, ...points.map((p) => Math.max(p.value, p.previous || 0))));
  const x = (i) => left + 32 + (i * (right - left - 64)) / Math.max(1, points.length - 1);
  const y = (v) => top + plotH - (v / max) * plotH;
  const line = (key) => points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[key]).toFixed(1)}`).join(' ');
  const label = (p) => (p.to - p.from <= DAY ? shortDate(p.from) : `${shortDate(p.from)}–${shortDate(p.to - DAY)}`);
  const every = Math.ceil(points.length / Math.max(2, Math.floor(width / (step > DAY && points.length < 8 ? 100 : 64))));
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const last = points.length - 1;

  box.innerHTML = `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" tabindex="0" role="img"
         aria-label="Biểu đồ đường: ${total} người dùng mới. ${points.map((p) => `${label(p)}: ${p.value}`).join('; ')}. Dùng phím mũi tên để xem từng mốc.">
      ${yAxis({ left, right, top, height: plotH, max, step: yStep })}
      ${points.map((p, i) => (i % every === 0 ? `<text class="axis-text" x="${x(i)}" y="${height - 10}" text-anchor="middle">${every > 1 || points.length > 8 ? shortDate(p.from) : label(p)}</text>` : '')).join('')}
      ${hasPrevious ? `<path class="line-previous" d="${line('previous')}"/>` : ''}
      <path class="line-area" d="${line('value')} L${x(last)} ${y(0)} L${x(0)} ${y(0)} Z"/>
      <path class="line-main" d="${line('value')}"/>
      <circle class="line-dot" cx="${x(last)}" cy="${y(points[last].value)}" r="4"/>
      <text class="value-text" x="${x(last)}" y="${y(points[last].value) - 10}" text-anchor="middle">${points[last].value}</text>
      <g class="cross" visibility="hidden"><line class="cross-line" y1="${top}" y2="${top + plotH}"/><circle class="line-dot" r="5"/></g>
    </svg>`;

  const svg = box.querySelector('svg');
  const cross = svg.querySelector('.cross');
  let current = last;
  const focusPoint = (i) => {
    current = Math.max(0, Math.min(last, i));
    const p = points[current];
    cross.setAttribute('visibility', 'visible');
    cross.querySelector('line').setAttribute('x1', x(current));
    cross.querySelector('line').setAttribute('x2', x(current));
    cross.querySelector('circle').setAttribute('cx', x(current));
    cross.querySelector('circle').setAttribute('cy', y(p.value));
    showTooltip(box, x(current), y(Math.max(p.value, p.previous || 0)), `<strong>${label(p)}</strong><div>Kỳ này: ${p.value} người dùng mới</div>${hasPrevious ? `<div>Kỳ trước: ${p.previous}</div>` : ''}`);
  };
  const clear = () => { cross.setAttribute('visibility', 'hidden'); hideTooltip(box); };
  svg.addEventListener('pointermove', (event) => {
    const px = event.clientX - svg.getBoundingClientRect().left;
    focusPoint(Math.round(((px - x(0)) / Math.max(1, x(last) - x(0))) * last));
  });
  svg.addEventListener('pointerleave', clear);
  svg.addEventListener('blur', clear);
  svg.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    focusPoint(current + (event.key === 'ArrowRight' ? 1 : -1));
  });
}

/* ---------- 4.2 Cột: dự án theo lĩnh vực ---------- */
function renderSubjectChart() {
  const box = $('subject-chart');
  const rows = ['S', 'T', 'E', 'M'].map((code) => {
    const subject = db.subjects.find((s) => s.code === code);
    const ids = new Set(db.tasks.filter((t) => t.subjectId === subject?.id).map((t) => t.projectId));
    return { code, name: subject?.name || code, value: db.projects.filter((p) => ids.has(p.id)).length };
  });
  const width = Math.max(260, box.clientWidth);
  const height = 240;
  const left = 34, right = width - 8, top = 22, plotH = height - top - 34;
  const { top: max, step } = niceMax(Math.max(1, ...rows.map((r) => r.value)));
  const band = (right - left) / rows.length;
  const barW = 24;

  box.innerHTML = `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img"
         aria-label="Biểu đồ cột số dự án theo lĩnh vực: ${escapeHTML(rows.map((r) => `${r.name} ${r.value}`).join(', '))}">
      ${yAxis({ left, right, top, height: plotH, max, step })}
      ${rows.map((r, i) => {
        const cx = left + band * i + band / 2;
        const h = (r.value / max) * plotH;
        const y = top + plotH - h;
        const x = cx - barW / 2;
        const radius = Math.min(4, h);
        return `
          <g class="bar" data-i="${i}" data-x="${cx}" data-y="${y}">
            <rect class="bar-hit" x="${left + band * i}" y="${top}" width="${band}" height="${plotH}"/>
            <path fill="var(--stem-${r.code.toLowerCase()})" d="M${x} ${top + plotH} V${y + radius} Q${x} ${y} ${x + radius} ${y} H${x + barW - radius} Q${x + barW} ${y} ${x + barW} ${y + radius} V${top + plotH} Z"/>
            <text class="value-text" x="${cx}" y="${y - 8}" text-anchor="middle">${r.value}</text>
            <text class="axis-text" x="${cx}" y="${height - 10}" text-anchor="middle">${escapeHTML(r.name)}</text>
          </g>`;
      }).join('')}
    </svg>`;
  box.querySelectorAll('.bar').forEach((bar) => {
    const r = rows[Number(bar.dataset.i)];
    bar.addEventListener('pointerenter', () => showTooltip(box, Number(bar.dataset.x), Number(bar.dataset.y) - 14,
      `<strong>${escapeHTML(r.name)}</strong><div>${r.value}/${db.projects.length} dự án có nhiệm vụ lĩnh vực này</div>`));
    bar.addEventListener('pointerleave', () => hideTooltip(box));
  });
}

/* ---------- 4.3 Donut: người dùng theo vai trò ---------- */
function renderRoleChart() {
  const box = $('role-chart');
  const total = db.users.length;
  if (!total) {
    renderState(box, 'empty', { title: 'Chưa có người dùng' });
    return;
  }
  const rows = Object.keys(ROLE_COLORS).map((role) => ({ role, value: db.users.filter((u) => u.role === role).length }));
  const r = 70, around = 2 * Math.PI * r, gap = 3;
  const percent = (v) => `${((v / total) * 100).toFixed(1).replace('.', ',')}%`;
  let offset = 0;
  const arcs = rows.filter((row) => row.value).map((row) => {
    const length = (row.value / total) * around;
    const arc = `<circle class="donut-arc" data-role="${row.role}" cx="90" cy="90" r="${r}" stroke="${ROLE_COLORS[row.role]}"
      stroke-dasharray="${Math.max(1, length - gap)} ${around}" stroke-dashoffset="${-offset}" transform="rotate(-90 90 90)"/>`;
    offset += length;
    return arc;
  }).join('');
  box.innerHTML = `
    <svg class="donut" viewBox="0 0 180 180" role="img" aria-label="Tỷ lệ người dùng: ${rows.map((x) => `${ROLE_LABELS[x.role]} ${percent(x.value)}`).join(', ')}">
      ${arcs}
      <text class="donut-total" x="90" y="92" text-anchor="middle">${total}</text>
      <text class="axis-text" x="90" y="111" text-anchor="middle">tài khoản</text>
    </svg>
    <table class="donut-legend">
      <caption class="sr-only">Người dùng theo vai trò</caption>
      <tbody>${rows.map((row) => `<tr data-role="${row.role}"><th scope="row"><i style="background:${ROLE_COLORS[row.role]}"></i>${ROLE_LABELS[row.role]}</th><td>${row.value}</td><td>${percent(row.value)}</td></tr>`).join('')}</tbody>
    </table>`;
  box.querySelectorAll('[data-role]').forEach((el) => {
    el.addEventListener('pointerenter', () => {
      box.querySelectorAll('[data-role]').forEach((other) => other.classList.toggle('is-dim', other.dataset.role !== el.dataset.role));
    });
    el.addEventListener('pointerleave', () => box.querySelectorAll('.is-dim').forEach((other) => other.classList.remove('is-dim')));
  });
}

/* =====================================================================
   5) HOẠT ĐỘNG, GÓP Ý, DỰ ÁN, TRẠNG THÁI
   ===================================================================== */
function renderActivities() {
  const rows = buildActivities(db).slice(0, 7);
  if (!rows.length) {
    renderState($('activity-table'), 'empty', { title: 'Chưa có hoạt động' });
    return;
  }
  $('activity-table').innerHTML = `
    <div class="table-wrap"><table class="data-table">
      <thead><tr><th scope="col">Người dùng</th><th scope="col">Hành động</th><th scope="col">Thời gian</th><th scope="col">Trạng thái</th></tr></thead>
      <tbody>${rows.map((a) => `
        <tr>
          <td data-label="Người dùng"><div class="user-cell"><span class="avatar">${escapeHTML(initials(a.userName))}</span><strong>${escapeHTML(a.userName)}</strong></div></td>
          <td data-label="Hành động">${escapeHTML(a.action)}</td>
          <td data-label="Thời gian" class="nowrap">${formatDate(a.at, true)}</td>
          <td data-label="Trạng thái">${statusBadge(a.status)}</td>
        </tr>`).join('')}</tbody>
    </table></div>`;
}

function renderFeedbacks() {
  const box = $('pending-feedbacks');
  const pending = db.feedbacks.filter((f) => f.status === 'pending').sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  $('feedback-count').textContent = `${pending.length} chờ duyệt`;
  if (!pending.length) {
    renderState(box, 'empty', { title: 'Không còn góp ý chờ duyệt', message: 'Mọi góp ý của Khách đã được xem xét.' });
    return;
  }
  box.innerHTML = `<ul class="list-plain">${pending.map((fb) => `
    <li>
      <strong>${escapeHTML(fb.topicTitle)}</strong>
      <p class="text-small text-muted feedback-text">${escapeHTML(fb.message)}</p>
      <div class="flex-between">
        <span class="text-muted text-small">${escapeHTML(fb.authorName)}, ${formatDate(fb.createdAt)}</span>
        <button type="button" class="btn btn-secondary btn-sm" data-review="${escapeHTML(fb.id)}">Đánh dấu đã xem</button>
      </div>
    </li>`).join('')}</ul>`;
  box.querySelectorAll('[data-review]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const saved = await update('feedbacks', btn.dataset.review, { status: 'reviewed' });
        Object.assign(db.feedbacks.find((f) => f.id === saved.id), saved);
        showToast('Đã đánh dấu góp ý là đã xem xét.', 'success');
        renderFeedbacks();
        renderActivities();
        renderSystem();
      } catch (error) {
        btn.disabled = false;
        showToast(`Không cập nhật được: ${error.message}`, 'error');
      }
    });
  });
}

function renderFeatured() {
  const projects = db.projects.filter((p) => p.status === 'active').map((p) => {
    const tasks = db.tasks.filter((t) => t.projectId === p.id);
    const done = tasks.filter((t) => t.status === 'completed').length;
    return { ...p, total: tasks.length, done, percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
  }).sort((a, b) => b.percent - a.percent || b.total - a.total).slice(0, 4);
  if (!projects.length) {
    renderState($('featured-projects'), 'empty', { title: 'Chưa có dự án đang chạy' });
    return;
  }
  $('featured-projects').innerHTML = `<ul class="list-plain">${projects.map((p) => `
    <li>
      <div class="project-row"><strong>${escapeHTML(p.title)}</strong><span class="text-small text-muted nowrap">${p.done}/${p.total} nhiệm vụ</span></div>
      <div class="progress mt-1" role="progressbar" aria-valuenow="${p.percent}" aria-valuemin="0" aria-valuemax="100" aria-label="Tiến độ ${escapeHTML(p.title)}"><span style="width:${p.percent}%"></span></div>
    </li>`).join('')}</ul>`;
}

function renderSystem() {
  const cfg = db.programConfig || {};
  const onOff = (on, yes, no) => `<span class="badge ${on ? 'badge-success' : 'badge-disabled'}">${on ? yes : no}</span>`;
  $('system-status').innerHTML = `
    <dl class="kv kv-split">
      <dt>Nền tảng</dt><dd>${cfg.maintenanceMode ? '<span class="badge badge-pending">Đang bảo trì</span>' : '<span class="badge badge-success">Hoạt động</span>'}</dd>
      <dt>Nguồn dữ liệu</dt><dd>${getApiMode() === 'server' ? 'JSON Server' : 'LocalStorage'}</dd>
      <dt>Năm học</dt><dd>${escapeHTML(cfg.academicYear || 'Chưa đặt')}</dd>
      <dt>Khách xem thử</dt><dd>${onOff(cfg.allowGuestPreview, 'Cho phép', 'Đang tắt')}</dd>
      <dt>Thử thách</dt><dd>${onOff(cfg.allowChallenges !== false, 'Đang mở', 'Tạm dừng')}</dd>
    </dl>`;
  const graded = db.scores.filter((s) => s.gradedBy);
  const average = graded.length ? (graded.reduce((sum, s) => sum + Number(s.score), 0) / graded.length).toFixed(1).replace('.', ',') : '—';
  const stats = [
    ['Bài nộp chờ chấm', db.submissions.filter((s) => s.status === 'pending').length],
    ['Điểm trung bình', average],
    ['Thử thách đang mở', db.challenges.filter((c) => c.status === 'active').length],
    ['Huy hiệu đang dùng', db.badges.filter((b) => b.status === 'active').length]
  ];
  $('quick-stats').innerHTML = `<dl class="quick-stats">${stats.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}

/* =====================================================================
   KHỞI CHẠY
   ===================================================================== */
const ctx = initApp({ allowedRoles: ['admin'], pageTitle: 'Tổng quan hệ thống', activeNav: 'admin-dashboard' });

if (ctx) {
  range = document.querySelector('input[name="range"]:checked')?.value || range;
  document.querySelectorAll('input[name="range"]').forEach((input) => {
    input.addEventListener('change', () => {
      range = input.value;
      if (db) renderPeriod();
    });
  });
  let lastWidth = window.innerWidth;
  window.addEventListener('resize', debounce(() => {
    if (!db || window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    renderGrowthChart(getPeriod(range));
    renderSubjectChart();
  }, 150));
  load();
}
