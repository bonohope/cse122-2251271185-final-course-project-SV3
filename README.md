# StemQuest – Hệ thống hỗ trợ dạy và học STEM tích hợp

Bài tập lớn **CSE122 – Phát triển ứng dụng Web cơ bản** · Đề tài **BTL-36**

Công nghệ: HTML5, CSS3, JavaScript ES6 Modules, dữ liệu lưu localStorage.

## Thành viên

| SV | Phụ trách |
|---|---|
| SV1 | Học sinh + index, login, 403, 404 |
| SV2 | Giáo viên + register, forgot-password, notifications |
| SV3 | Quản trị viên + Khách + profile, settings |

## Cấu trúc thư mục

```
├── db.json          # Dữ liệu mẫu
├── pages/           # Các trang HTML
├── css/
│   ├── style.css    # Biến :root + Base / Layout / Components / Utilities
│   └── pages/       # CSS riêng từng trang
├── js/
│   ├── api.js       # CRUD + localStorage
│   └── modules/     # JS riêng từng trang
├── docs/  design/  assets/
```

## Cách chạy

Mở thư mục bằng VS Code → chuột phải tệp HTML → **Open with Live Server**.
Không mở bằng `file://` vì ES6 Modules và `fetch('db.json')` sẽ bị chặn.

## Tài khoản demo

| Vai trò | Tên đăng nhập | Mật khẩu |
|---|---|---|
| Học sinh | `student01` | `123456` |
| Giáo viên | `teacher01` | `123456` |
| Quản trị viên | `admin01` | `123456` |

## Quy ước Git

- Nhánh: `main` ← `dev` ← `feat/sv1-*`, `feat/sv2-*`, `feat/sv3-*`
- Commit: `feat(sv3): ...`, `fix(sv1): ...`, `style(sv2): ...`, `docs: ...`
