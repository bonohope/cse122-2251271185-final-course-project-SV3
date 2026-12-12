# Nội dung Pull Request S1-03

**Nhánh:** `feat/sv3-css-layout` vào `dev`

**Title:** `feat(sv3): implement admin, visitor and profile screens`

## Description

- Implement 8 HTML screens: `profile`, `settings`, `visitor-stem-overview`, `visitor-challenge-preview`, `visitor-topic-feedback`, `admin-dashboard`, `admin-user-management`, `admin-program-config`.
- Add SV3 wireframes in `design/sv3/` (8 PNG).
- Implement admin dashboard and analytics: KPI theo kỳ, biểu đồ đường, cột, donut bằng SVG thuần.
- Implement user management interface: tìm kiếm, lọc, sắp xếp, phân trang, thêm, sửa, vô hiệu hóa, khôi phục, lưu trữ, xuất CSV.
- Implement visitor pages: landing page, xem trước thử thách, form phản hồi.
- Implement profile and settings.
- Add screenshots at 1440px in `screenshots/sv3/` (1440×900) and `screenshots/sv3/full-page/`.
- Verify integration with existing project structure (`initApp()`, `BASE_PATH`, `api.js`).

## Thay đổi ở tệp dùng chung (cần SV1, SV2 xem)

- `js/main.js`: `initApp()` dùng lại `#app-header`, `#app-sidebar`, `#app-footer` nếu HTML có sẵn, nếu không thì tự tạo như trước. Thêm tùy chọn `layout: 'public'`, breadcrumb, nút Đăng xuất trong sidebar, menu mobile cho Khách, `data-nav` cho liên kết.
- `js/api.js`: thêm `DB_VERSION`. Đổi `db.json` thì tăng số này để trình duyệt nạp lại dữ liệu mẫu. Chỉ gửi một yêu cầu thăm dò JSON Server.
- `db.json`, `js/seed-data.js`: 24 người dùng, 7 dự án, 16 nhiệm vụ. Thêm trường `phone`, `difficulty`, `description`, `objective`, `rating`, `startDate`, `endDate`, `allowChallenges`. Không đổi tên hay xóa trường cũ.
- `css/style.css`, `css/responsive.css`: breadcrumb, footer công khai, drawer cho Khách. Phần còn lại nằm trong vùng SV3.

## Cách kiểm tra

1. Mở `pages/visitor-stem-overview.html` bằng Live Server.
2. Bấm nút **DEMO** ở góc trái dưới, chọn `admin01`.
3. Đi qua 8 trang, mở Console.

## Giới hạn đã biết

- Liên kết tới `index`, `login`, `register`, `403`, `notifications` và các trang học sinh báo 404 cho tới khi PR của SV1, SV2 được merge.
- Khi JSON Server tắt, Console có một dòng `ERR_CONNECTION_REFUSED` từ lần thăm dò `localhost:3000`; dữ liệu tự chuyển sang LocalStorage.
- Chưa kiểm thử với JSON Server đang chạy.
