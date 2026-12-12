/* =====================================================================
   StemQuest — js/modules/visitor.js (SV3)
   3 trang Khách: Tổng quan STEM · Xem trước thử thách · Gửi phản hồi
   Trang được nhận diện qua <body data-page="...">
   ===================================================================== */
import { getAll, create } from '../api.js';
import {
  initApp, escapeHTML, renderState, showToast, statusBadge,
  pageUrl, isValidEmail, setFieldError, debounce, ROLES
} from '../main.js';

const STEM = ['S', 'T', 'E', 'M'];

/* Ví dụ minh họa mối liên kết giữa các phân môn (dùng cho sơ đồ SVG) */
const LINKS = {
  'S-T': 'Dùng cảm biến và bảng tính để ghi số liệu thí nghiệm.',
  'S-E': 'Áp dụng hiểu biết về vật liệu để chế tạo bộ lọc, cây cầu.',
  'S-M': 'Tính khối lượng riêng, tốc độ phản ứng từ số liệu đo.',
  'T-E': 'Lập trình vi điều khiển để vận hành mô hình kỹ thuật.',
  'T-M': 'Vẽ đồ thị, phân tích dữ liệu bằng công cụ số.',
  'E-M': 'Tính kích thước, tỉ lệ và tải trọng khi thiết kế.'
};
const byStem = (a, b) => STEM.indexOf(a) - STEM.indexOf(b);
const subjectTag = (subject) => `<span class="subject-tag" data-code="${escapeHTML(subject.code)}">${escapeHTML(subject.code)}</span>`;

/* =====================================================================
   1) TỔNG QUAN STEM
   ===================================================================== */
async function initOverview(session = {}) {
  if (session.user) document.getElementById('hero-register')?.remove();
  const detail = document.getElementById('subject-detail');
  const projectsBox = document.getElementById('featured-projects');
  renderState(detail, 'loading', { title: 'Đang tải thông tin phân môn…' });
  renderState(projectsBox, 'loading');
  try {
    const [subjects, projects, tasks, challenges] = await Promise.all([
      getAll('subjects'), getAll('projects'), getAll('tasks'), getAll('challenges')
    ]);
    const data = { subjects, projects, tasks, challenges };
    fillFields(data);
    bindDiagram(document.getElementById('stem-diagram'), detail, data);
    renderFeaturedProjects(projectsBox, data);
  } catch (error) {
    renderState(detail, 'error', { message: error.message, onAction: () => initOverview() });
    renderState(projectsBox, 'error', { message: error.message, onAction: () => initOverview() });
  }
}

/** Nội dung 4 thẻ lĩnh vực có sẵn trong HTML; tên và mô tả lấy theo cấu hình của Admin. */
function fillFields({ subjects }) {
  subjects.forEach((subject) => {
    const card = document.querySelector(`.field-card[data-code="${subject.code}"]`);
    if (!card) return;
    card.querySelector('h3').textContent = subject.name;
    card.querySelector('.field-text').textContent = subject.description;
  });
}

function bindDiagram(svgEl, detail, data) {
  const subjectByCode = Object.fromEntries(data.subjects.map((s) => [s.code, s]));
  const nodes = [...svgEl.querySelectorAll('.stem-node')];
  const edges = [...svgEl.querySelectorAll('.stem-edge')];

  nodes.forEach((node) => {
    const subject = subjectByCode[node.dataset.code];
    if (!subject) return;
    node.querySelector('.stem-node-name').textContent = subject.name;
    node.setAttribute('aria-label', subject.name);
    node.classList.toggle('is-disabled', subject.status !== 'active');
  });

  const select = (code) => {
    nodes.forEach((node) => {
      const active = node.dataset.code === code;
      node.classList.toggle('is-active', active);
      node.setAttribute('aria-pressed', String(active));
    });
    edges.forEach((edge) => {
      const linked = edge.dataset.a === code || edge.dataset.b === code;
      edge.classList.toggle('is-linked', linked);
      edge.classList.toggle('is-dim', !linked);
    });
    renderSubjectDetail(detail, code, data, subjectByCode);
  };

  nodes.forEach((node) => {
    node.addEventListener('click', () => select(node.dataset.code));
    node.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        select(node.dataset.code);
      }
    });
  });
  select('S');
}

function renderSubjectDetail(box, code, data, subjectByCode) {
  const subject = subjectByCode[code];
  if (!subject) {
    renderState(box, 'empty', { title: 'Phân môn chưa được cấu hình' });
    return;
  }
  const tasks = data.tasks.filter((t) => t.subjectId === subject.id);
  const projectCount = new Set(tasks.map((t) => t.projectId)).size;
  const challengeCount = data.challenges.filter((c) => c.subjectId === subject.id && c.status === 'active').length;
  box.innerHTML = `
    <h3>${escapeHTML(subject.name)} trong StemQuest</h3>
    <p class="text-muted">Có mặt trong ${projectCount} dự án với ${tasks.length} nhiệm vụ và ${challengeCount} thử thách đang mở.${subject.status === 'active' ? '' : ' Phân môn này đang tạm ngưng.'}</p>
    <ul class="link-list">
      ${STEM.filter((c) => c !== code).map((other) => `
        <li>
          <strong>Cùng ${escapeHTML(subjectByCode[other]?.name || other)}</strong>
          <span>${escapeHTML(LINKS[[code, other].sort(byStem).join('-')])}</span>
        </li>`).join('')}
    </ul>`;
}

function renderFeaturedProjects(box, { projects, tasks, subjects }) {
  const subjectById = Object.fromEntries(subjects.map((s) => [s.id, s]));
  const visible = projects.filter((p) => p.status !== 'archived').slice(0, 3);
  if (!visible.length) {
    renderState(box, 'empty', { title: 'Chưa có dự án trưng bày', message: 'Dự án sẽ xuất hiện khi giáo viên công bố.' });
    return;
  }
  box.innerHTML = `<div class="grid-3">${visible.map((project) => {
    const used = [...new Set(tasks.filter((t) => t.projectId === project.id).map((t) => t.subjectId))]
      .map((id) => subjectById[id]).filter(Boolean).sort((a, b) => byStem(a.code, b.code));
    return `
      <article class="card project-card">
        <div class="flex flex-wrap">${used.map(subjectTag).join('')}</div>
        <h3>${escapeHTML(project.title)}</h3>
        <p class="text-muted">${escapeHTML(project.description)}</p>
        <ol class="phase-list">${(project.phases || []).map((phase) => `<li>${escapeHTML(phase.name)}</li>`).join('')}</ol>
      </article>`;
  }).join('')}</div>`;
}

/* =====================================================================
   2) XEM TRƯỚC THỬ THÁCH
   Khách chỉ đọc nội dung; làm bài và nộp bài cần tài khoản Học sinh.
   ===================================================================== */
const DIFFICULTY = { easy: ['Dễ', 1], medium: ['Vừa', 2], hard: ['Khó', 3] };

function difficultyHTML(level) {
  const [label, rank] = DIFFICULTY[level] || DIFFICULTY.medium;
  return `<span class="difficulty" data-rank="${rank}"><i></i><i></i><i></i>${label}</span>`;
}

const minutes = (seconds) => `${Math.round((Number(seconds) || 0) / 60)} phút`;

async function initChallengePreview({ user, role }) {
  const layout = document.getElementById('challenge-layout');
  const notice = document.getElementById('challenge-notice');
  const list = document.getElementById('challenge-list');
  const panel = document.getElementById('challenge-panel');
  const search = document.getElementById('challenge-search');
  const filters = document.getElementById('challenge-filters');
  const count = document.getElementById('challenge-count');

  let data;
  layout.classList.add('hidden');
  renderState(notice, 'loading', { title: 'Đang tải thử thách…' });
  try {
    const [config, subjects, challenges] = await Promise.all([
      getAll('programConfig'), getAll('subjects'), getAll('challenges', { status: 'active' })
    ]);
    data = { config: config || {}, subjects, challenges };
  } catch (error) {
    renderState(notice, 'error', { message: error.message, onAction: () => initChallengePreview({ user, role }) });
    return;
  }
  if (data.config.allowChallenges === false) {
    renderState(notice, 'empty', { title: 'Thử thách đang tạm dừng', message: 'Nhà trường sẽ mở lại trong thời gian tới.' });
    return;
  }
  if (role === 'guest' && data.config.allowGuestPreview === false) {
    renderState(notice, 'empty', {
      title: 'Chế độ xem trước đang tắt', message: 'Đăng nhập để xem và tham gia thử thách.',
      actionText: 'Đăng nhập', onAction: () => { window.location.href = pageUrl('login'); }
    });
    return;
  }
  const subjectById = Object.fromEntries(data.subjects.filter((s) => s.status === 'active').map((s) => [s.id, s]));
  const available = data.challenges.filter((c) => subjectById[c.subjectId]);
  notice.innerHTML = '';
  layout.classList.remove('hidden');

  let code = '';
  let selectedId = available[0]?.id;
  const active = Object.values(subjectById).sort((a, b) => byStem(a.code, b.code));
  filters.innerHTML = `<button type="button" class="filter-btn" data-code="" aria-pressed="true">Tất cả</button>` +
    active.map((s) => `<button type="button" class="filter-btn" data-code="${escapeHTML(s.code)}" aria-pressed="false"><i style="background:var(--stem-${escapeHTML(s.code.toLowerCase())})"></i>${escapeHTML(s.name)}</button>`).join('');

  const showPanel = () => {
    const challenge = available.find((c) => c.id === selectedId);
    if (!challenge) {
      renderState(panel, 'empty', { title: 'Chọn một thử thách để xem trước' });
      return;
    }
    renderChallengePanel(panel, challenge, subjectById[challenge.subjectId], user);
  };
  const renderList = () => {
    const needle = search.value.trim().toLowerCase();
    const shown = available.filter((c) => (!code || subjectById[c.subjectId].code === code) && (!needle || c.title.toLowerCase().includes(needle)));
    count.textContent = `${shown.length} thử thách`;
    if (shown.length && !shown.some((c) => c.id === selectedId)) selectedId = shown[0].id;
    showPanel();
    if (!shown.length) {
      renderState(list, 'empty', { title: 'Không có thử thách phù hợp', message: 'Thử đổi từ khóa hoặc lĩnh vực.' });
      return;
    }
    list.innerHTML = shown.map((c) => {
      const subject = subjectById[c.subjectId];
      const selected = c.id === selectedId;
      return `
        <article class="card challenge-card ${selected ? 'is-selected' : ''}">
          <div class="flex-between">${subjectTag(subject)}${difficultyHTML(c.difficulty)}</div>
          <h3>${escapeHTML(c.title)}</h3>
          <p class="text-muted">${escapeHTML(c.description)}</p>
          <dl class="challenge-facts">
            <div><dt>Môn</dt><dd>${escapeHTML(subject.name)}</dd></div>
            <div><dt>Thời gian</dt><dd>${minutes(c.timeLimit)}</dd></div>
            <div><dt>Điểm thưởng</dt><dd>${escapeHTML(c.points)}</dd></div>
          </dl>
          <button type="button" class="btn btn-secondary btn-block" data-open="${escapeHTML(c.id)}" aria-pressed="${selected}" aria-controls="challenge-panel">${selected ? 'Đang xem' : 'Xem chi tiết'}</button>
        </article>`;
    }).join('');
  };

  list.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-open]');
    if (!btn) return;
    selectedId = btn.dataset.open;
    renderList();
    list.querySelector(`[data-open="${selectedId}"]`).focus({ preventScroll: true });
    // Trên màn hình hẹp, phần xem trước nằm dưới danh sách nên cần cuộn tới
    if (panel.getBoundingClientRect().top > window.innerHeight * 0.6) panel.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  filters.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-code]');
    if (!btn) return;
    code = btn.dataset.code;
    filters.querySelectorAll('[data-code]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    renderList();
  });
  search.addEventListener('input', debounce(renderList, 200));
  renderList();
}

function renderChallengePanel(panel, challenge, subject, user) {
  const action = !user
    ? `<a class="btn btn-primary btn-block" href="${pageUrl('login')}">Đăng nhập để tham gia</a>`
    : user.role === 'student'
      ? `<a class="btn btn-primary btn-block" href="${pageUrl('student-challenge-arena')}">Vào Đấu trường thử thách</a>`
      : '<p class="text-small text-muted mb-0">Chỉ tài khoản Học sinh mới tham gia được thử thách.</p>';
  panel.innerHTML = `
    <div class="panel-head" style="border-color:var(--stem-${escapeHTML(subject.code.toLowerCase())})">
      <div class="flex">${subjectTag(subject)}<span class="text-small text-muted">${minutes(challenge.timeLimit)}, ${escapeHTML(challenge.points)} điểm</span></div>
      <h2>${escapeHTML(challenge.title)}</h2>
    </div>
    <h3>Tình huống</h3>
    <p>${escapeHTML(challenge.description)}</p>
    <h3>Mục tiêu</h3>
    <p>${escapeHTML(challenge.objective)}</p>
    <h3>Bốn bước thực hiện</h3>
    <ol class="step-list">
      ${(challenge.stages || []).map((stage) => `<li><strong>${escapeHTML(stage.name)}</strong><span>${escapeHTML(stage.prompt)}</span></li>`).join('')}
    </ol>
    ${action}`;
}

/* =====================================================================
   3) GỬI PHẢN HỒI
   ===================================================================== */
async function initTopicFeedback({ user }) {
  const form = document.getElementById('feedback-form');
  const fields = {
    authorName: document.getElementById('fb-name'),
    email: document.getElementById('fb-email'),
    topicTitle: document.getElementById('fb-topic'),
    message: document.getElementById('fb-message'),
    rating: document.getElementById('fb-rating'),
    consent: document.getElementById('fb-consent')
  };
  const counter = document.getElementById('fb-counter');
  const submitBtn = form.querySelector('button[type="submit"]');
  const listBox = document.getElementById('recent-topics');
  const ratingValue = () => Number(form.querySelector('input[name="rating"]:checked')?.value || 0);

  const prefill = () => {
    if (!user) return;
    fields.authorName.value = user.fullName || '';
    fields.email.value = user.email || '';
  };
  const updateCounter = () => { counter.textContent = `${fields.message.value.length}/1000`; };

  const rules = {
    authorName: () => {
      const v = fields.authorName.value.trim();
      if (!v) return 'Vui lòng nhập họ tên.';
      return v.length < 2 ? 'Họ tên cần ít nhất 2 ký tự.' : '';
    },
    email: () => {
      const v = fields.email.value.trim();
      if (!v) return 'Vui lòng nhập email để chúng tôi phản hồi.';
      return isValidEmail(v) ? '' : 'Email chưa đúng định dạng (VD: ten@truong.edu.vn).';
    },
    topicTitle: () => {
      const v = fields.topicTitle.value.trim();
      if (!v) return 'Vui lòng nhập chủ đề.';
      return v.length < 5 ? 'Chủ đề cần ít nhất 5 ký tự.' : '';
    },
    message: () => {
      const length = fields.message.value.trim().length;
      if (!length) return 'Vui lòng nhập nội dung phản hồi.';
      return length < 20 ? `Nội dung cần ít nhất 20 ký tự (hiện có ${length}).` : '';
    },
    rating: () => (ratingValue() ? '' : 'Vui lòng chọn mức độ hài lòng.'),
    consent: () => (fields.consent.checked ? '' : 'Bạn cần đồng ý để chúng tôi lưu phản hồi.')
  };
  const validate = (name) => {
    const message = rules[name]();
    setFieldError(fields[name], message);
    return !message;
  };

  ['authorName', 'email', 'topicTitle', 'message'].forEach((name) => {
    fields[name].addEventListener('blur', () => { if (fields[name].value) validate(name); });
    fields[name].addEventListener('input', () => { if (fields[name].getAttribute('aria-invalid') === 'true') validate(name); });
  });
  ['rating', 'consent'].forEach((name) => fields[name].addEventListener('change', () => validate(name)));
  fields.message.addEventListener('input', updateCounter);
  form.querySelectorAll('[data-topic-suggest]').forEach((chip) => chip.addEventListener('click', () => {
    fields.topicTitle.value = chip.dataset.topicSuggest;
    validate('topicTitle');
    fields.message.focus();
  }));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const invalid = Object.keys(rules).filter((name) => !validate(name));
    if (invalid.length) {
      const first = fields[invalid[0]];
      (first.querySelector('input') || first).focus();
      return;
    }
    submitBtn.disabled = true;
    submitBtn.textContent = 'Đang gửi…';
    try {
      const payload = {
        authorName: fields.authorName.value.trim(),
        email: fields.email.value.trim().toLowerCase(),
        topicTitle: fields.topicTitle.value.trim(),
        message: fields.message.value.trim(),
        rating: ratingValue(),
        status: 'pending',
        createdAt: new Date().toISOString()
      };
      await create('feedbacks', payload);
      await notifyAdmins(payload.topicTitle);
      showToast('Đã gửi phản hồi. Cảm ơn bạn đã góp ý!', 'success');
      form.reset();
      prefill();
      updateCounter();
      loadRecent();
    } catch (error) {
      showToast(`Gửi phản hồi thất bại: ${error.message}`, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Gửi phản hồi';
    }
  });

  async function loadRecent() {
    renderState(listBox, 'loading', { title: 'Đang tải…' });
    try {
      const recent = (await getAll('feedbacks')).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 4);
      if (!recent.length) {
        renderState(listBox, 'empty', { title: 'Chưa có chủ đề nào', message: 'Hãy là người đầu tiên đề xuất.' });
        return;
      }
      // Chỉ hiện tên chủ đề và trạng thái, không công khai tên hay email người gửi
      listBox.innerHTML = `<ul class="topic-list">${recent.map((fb) => `<li><span>${escapeHTML(fb.topicTitle)}</span>${statusBadge(fb.status)}</li>`).join('')}</ul>`;
    } catch (error) {
      renderState(listBox, 'error', { message: error.message, onAction: loadRecent });
    }
  }

  prefill();
  updateCounter();
  loadRecent();
}

async function notifyAdmins(topicTitle) {
  try {
    const admins = await getAll('users', { role: 'admin', status: 'active' });
    for (const admin of admins) {
      await create('notifications', {
        userId: admin.id,
        title: 'Góp ý chủ đề mới',
        message: `Có góp ý chủ đề "${topicTitle}" đang chờ duyệt.`,
        isRead: false,
        createdAt: new Date().toISOString()
      });
    }
  } catch {
    /* Thông báo cho admin là phụ, không làm hỏng luồng gửi phản hồi */
  }
}

/* =====================================================================
   KHỞI CHẠY (đặt cuối tệp để mọi hằng số đã được khai báo)
   ===================================================================== */
const PAGE_META = {
  'visitor-stem-overview': { pageTitle: 'Khám phá STEM', init: initOverview },
  'visitor-challenge-preview': { pageTitle: 'Khám phá thử thách STEM', init: initChallengePreview },
  'visitor-topic-feedback': { pageTitle: 'Gửi phản hồi', init: initTopicFeedback }
};

const page = document.body.dataset.page;
const meta = PAGE_META[page];
const ctx = meta ? initApp({ allowedRoles: ROLES, pageTitle: meta.pageTitle, activeNav: page, layout: 'public' }) : null;
if (ctx) meta.init(ctx);
