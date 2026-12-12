# StemQuest – Hệ thống hỗ trợ giảng dạy và học tập môn STEM tích hợp

> Bài tập lớn **CSE122 – Phát triển ứng dụng Web cơ bản** · Đề tài **BTL-36**

StemQuest là ứng dụng web đa trang giúp giáo viên thiết kế **dự án liên môn S-T-E-M** (Khoa học · Công nghệ · Kỹ thuật · Toán học), học sinh giải **thử thách 4 bước** (Quan sát → Giả thuyết → Thực hiện → Kết luận), và quản trị viên điều phối tài khoản, phân môn, huy hiệu.

**Công nghệ:** HTML5 semantic · CSS3 (Custom Properties, Grid, Flexbox) · Vanilla JavaScript ES6 Modules · Canvas 2D · SVG inline · JSON Server (mock API) với fallback LocalStorage.
Không dùng Bootstrap, Tailwind, jQuery, Chart.js hay bất kỳ thư viện UI nào.

---

## 1. Phân công 24 màn hình (8 / 8 / 8)

| # | SV1 – Học sinh + Dùng chung | SV2 – Giáo viên + Dùng chung | SV3 – Quản trị + Khách + Dùng chung |
|---|---|---|---|
| 1 | `index.html` | `pages/register.html` | `pages/profile.html` |
| 2 | `pages/login.html` | `pages/forgot-password.html` | `pages/settings.html` |
| 3 | `pages/403.html` | `pages/notifications.html` | `pages/visitor-stem-overview.html` |
| 4 | `pages/404.html` | `pages/teacher-dashboard.html` | `pages/visitor-challenge-preview.html` |
| 5 | `pages/student-dashboard.html` | `pages/teacher-project-design.html` | `pages/visitor-topic-feedback.html` |
| 6 | `pages/student-challenge-arena.html` | `pages/teacher-challenge-manage.html` | `pages/admin-dashboard.html` |
| 7 | `pages/student-project.html` | `pages/teacher-grading.html` | `pages/admin-user-management.html` |
| 8 | `pages/student-submission.html` | `pages/teacher-leaderboard.html` | `pages/admin-program-config.html` |

| | Tệp JS phụ trách | Thực thể `db.json` |
|---|---|---|
| **SV1** | `js/main.js`, `modules/auth.js`, `modules/student-dashboard.js`, `modules/student-arena.js`, `modules/student-project.js`, `modules/student-submission.js` | projects (R), tasks (C/R/U), challenges (R), submissions (C/R/U), scores (R) |
| **SV2** | `js/leaderboard.js`, `modules/teacher-dashboard.js`, `modules/teacher-projects.js`, `modules/teacher-challenges.js`, `modules/teacher-grading.js`, `modules/notifications.js` | projects, tasks, challenges (C/R/U/D mềm), submissions (R/U), scores (C/R/U) |
| **SV3** | `js/api.js`, `modules/admin-dashboard.js`, `modules/admin-users.js`, `modules/admin-config.js`, `modules/visitor.js`, `modules/profile-settings.js` | users (C/R/U/D mềm), subjects (R/U/vô hiệu hóa), badges (C/R/U/D mềm), feedbacks (C/R/U), programConfig (R/U), thống kê toàn bộ |

Tệp dùng chung (`css/style.css`, `css/responsive.css`, `db.json`, `js/seed-data.js`) chỉ sửa khi cả nhóm đã thống nhất, mỗi người tự giữ tệp `css/pages/*.css` và `js/modules/*.js` của mình để tránh xung đột Git.

## 2. Tài khoản demo

| Vai trò | Tên đăng nhập | Mật khẩu |
|---|---|---|
| Học sinh | `student01` | `123456` |
| Giáo viên | `teacher01` | `123456` |
| Quản trị viên | `admin01` | `123456` |

Ngoài ra có `student02` (hoạt động), `student03` (**đã khóa**), `teacher02` (**đã lưu trữ**) để trình diễn các trạng thái tài khoản.

Nút **● DEMO** ở góc trái dưới mỗi trang cho phép: đăng nhập nhanh theo vai trò, bật `forceError` / `forceEmpty`, tăng độ trễ để quay video trạng thái loading, và nạp lại dữ liệu mẫu. Có thể ẩn nút này trong **Cài đặt**.

## 3. Cách chạy

> ⚠️ **Không mở bằng `file://`** (nhấp đúp tệp HTML). Trình duyệt chặn ES6 Modules khi không có máy chủ, trang sẽ trắng.

### Cách 1 – Chỉ cần Live Server (dữ liệu lưu LocalStorage)
1. Mở thư mục dự án bằng VS Code, cài extension **Live Server**.
2. Chuột phải `index.html` → **Open with Live Server**.
3. `js/api.js` thử gọi `http://localhost:3000` trong 800 ms; không có server thì tự động đọc/ghi LocalStorage (dữ liệu mồi từ `js/seed-data.js`).

### Cách 2 – Live Server + JSON Server (dữ liệu ghi thẳng vào `db.json`)
```bash
npx json-server@0.17.4 --watch db.json --port 3000
```
Giữ cửa sổ terminal này, sau đó mở trang bằng Live Server như Cách 1. Trang **Cài đặt → Dữ liệu & Demo** cho biết đang dùng nguồn dữ liệu nào.

> Dùng đúng phiên bản `0.17.4`: bản 1.x đổi cú pháp lọc và cách xử lý ID.

### Đồng bộ `db.json` → `js/seed-data.js`
Sau khi sửa `db.json`, sinh lại tệp seed (PowerShell, chạy ở thư mục gốc):
```powershell
$raw = Get-Content db.json -Raw -Encoding UTF8; $out = "// Tệp sinh tự động từ db.json — KHÔNG sửa tay.`nexport const DEFAULT_DB = " + $raw.TrimEnd() + ";`n"; [IO.File]::WriteAllText("$PWD\js\seed-data.js", $out, (New-Object Text.UTF8Encoding $false))
```
Sau đó tăng `DB_VERSION` trong `js/api.js` để mọi trình duyệt tự nạp lại dữ liệu mới, hoặc bấm **Nạp lại dữ liệu mẫu** (thanh DEMO hoặc trang Cài đặt) trên máy của bạn.

## 4. Cấu trúc thư mục

```
├── index.html               # Trang chủ (root)
├── db.json                  # Mock API cho JSON Server
├── pages/                   # 23 trang HTML
├── css/
│   ├── style.css            # Design System + component dùng chung
│   ├── responsive.css       # Tablet ≤1024px, Mobile ≤768px
│   └── pages/               # visitor.css, student.css, teacher.css, admin.css
├── js/
│   ├── seed-data.js         # DEFAULT_DB = nội dung db.json
│   ├── api.js               # getAll/getById/create/update/softDelete + fallback
│   ├── main.js              # initApp, Role Guard, Toast, Modal, renderState
│   ├── leaderboard.js       # Canvas xếp hạng (SV2)
│   └── modules/             # Mỗi trang một module
├── docs/  design/  assets/
```

## 5. Hợp đồng kỹ thuật chính

- Mọi trang gọi `initApp({ allowedRoles, pageTitle, activeNav })` từ `js/main.js`; khung `header/sidebar/footer` được dựng động.
- Mọi đường dẫn đi qua `BASE_PATH` (`'.'` ở root, `'..'` trong `pages/`) – chạy đúng trên Live Server và GitHub Pages.
- Mọi chuỗi người dùng nhập khi đưa vào DOM phải qua `escapeHTML()`.
- Không xóa cứng: dùng `softDelete(resource, id, 'archived' | 'disabled')` (PATCH `status`).
- 9 trạng thái UI: `.state-loading`, `.state-empty`, `.state-error`, `.badge-success`, `.badge-pending`, `.badge-rejected`, `.badge-completed`, `.badge-disabled`, `.badge-archived`.

## 6. Quy ước commit (Conventional Commits)

| Tiền tố | Dùng khi | Ví dụ |
|---|---|---|
| `feat:` | Thêm chức năng | `feat: thêm modal khóa tài khoản ở admin-user-management` |
| `fix:` | Sửa lỗi | `fix: sửa lỗi lọc người dùng theo trạng thái` |
| `style:` | Chỉ đổi giao diện/định dạng | `style: chỉnh khoảng cách thẻ thử thách trên mobile` |
| `refactor:` | Tái cấu trúc, không đổi hành vi | `refactor: tách hàm vẽ biểu đồ cột trong admin-dashboard` |
| `docs:` | Tài liệu | `docs: cập nhật bảng tài khoản demo trong README` |

Mỗi SV làm trên nhánh riêng (`sv1/...`, `sv2/...`, `sv3/...`) và tạo Pull Request vào `main`.
