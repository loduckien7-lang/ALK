# Bản tin công nghệ & Tin tức tổng hợp

Bài tập lớn môn **Lập trình ứng dụng Web cơ bản** (Đề tài số 10 — Nhóm 13, 3 sinh viên, 9 trang HTML).

## Công nghệ sử dụng

- **Frontend:** HTML5, CSS3, Bootstrap 5.3.3, JavaScript (ES6+ Modules)
- **Dữ liệu tin tức:** Public News API (VnExpress RSS qua rss2json) kết hợp dữ liệu dự phòng `data/fallback-news.json`
- **Backend / Lưu trữ:** Firebase Authentication & Cloud Firestore
- **Triển khai:** GitHub Pages (toàn bộ 9 file `.html` đặt tại thư mục gốc)

## Demo trực tuyến (GitHub Pages)

- **Trang web trực tuyến:** https://loduckien7-lang.github.io/ALK/

## Hướng dẫn chạy cục bộ

Vì dự án sử dụng ES Modules (`<script type="module">`) và `fetch()`, cần mở qua máy chủ HTTP cục bộ thay vì mở trực tiếp bằng `file://`:

- **Cách 1 (VS Code Live Server):** Cài tiện ích **Live Server**, nhấp chuột phải vào `index.html` và chọn **Open with Live Server**.
- **Cách 2 (Python HTTP Server):** Chạy lệnh sau tại thư mục gốc dự án rồi truy cập `http://localhost:5500/`:
  ```bash
  python -m http.server 5500
  ```

## Cấu trúc 9 trang HTML

1. `index.html` — Trang chủ nổi bật
2. `login.html` — Trang Đăng nhập
3. `register.html` — Trang Đăng ký
4. `category.html` — Chuyên mục & Tìm kiếm tin tức
5. `article-detail.html` — Chi tiết bài báo & Bình luận
6. `bookmarks.html` — Bài viết đã lưu đọc sau
7. `profile.html` — Hồ sơ cá nhân & Chủ đề quan tâm
8. `reading-history.html` — Lịch sử đọc & Quản lý tin đóng góp
9. `submit-news.html` — Đóng góp tin / liên kết hay

## Phân công 3 thành viên

| Thành viên | Vai trò | Trang phụ trách |
| :--- | :--- | :--- |
| **Thành viên 1 — Đỗ Tấn Lộc** | UI/UX & Xác thực | `index.html`, `login.html`, `register.html` |
| **Thành viên 2 — Lò Đức Kiên** | Nghiệp vụ chính & API | `category.html`, `article-detail.html`, `bookmarks.html` |
| **Thành viên 3 — Nguyễn Phúc Anh** | Quản lý cá nhân & CRUD | `profile.html`, `reading-history.html`, `submit-news.html` |
