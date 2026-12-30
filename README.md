# Chùa Xuân Phước — Website & Hệ thống Quản trị Nội dung (CMS)

Ứng dụng web và hệ thống quản trị nội dung (CMS) dành cho **Chùa Xuân Phước** (P7VX+88V, ĐT611, thôn Phước Chánh, Quế Sơn Trung, Đà Nẵng, Việt Nam), xây dựng theo kiến trúc Full-stack: **Node.js + Express + React 19 + TypeScript + Tailwind CSS v4**.

Hệ thống hỗ trợ 2 chế độ lưu trữ dữ liệu linh hoạt:
- **JSON cục bộ** (`data/temple-db.json`): chạy ngay khi chưa cấu hình cơ sở dữ liệu.
- **MySQL / MariaDB** (tương thích hoàn toàn với **CloudPanel**): chỉ cần điền thông tin `.env` và đặt `DB_DRIVER=mysql`.

---

## Tính năng chính

- **Trang công khai**: Giới thiệu & lịch sử chùa, lịch Phật sự & khóa tu (có đăng ký tham dự), pháp thoại & tin tức, thư viện hình ảnh, thông tin cúng dường (tự động ẩn nếu để trống).
- **Đăng ký Quy y & quản lý Phật tử**: Tách riêng Phật tử đã quy y và đơn chờ quy y; hỗ trợ tình trạng **Sống / Chết** (kèm ngày tháng mất Âm lịch khi chọn *Chết*).
- **Đăng ký, tra cứu & duyệt bản nháp Cầu an / Cầu siêu**:
  - Tự động cấp **Số đăng ký** (`XP-CA-xxxx` / `XP-CS-xxxx`) khi gửi sớ.
  - Tra cứu công khai theo **tên trai chủ** (đối với sớ công khai) hoặc **Số đăng ký** (tra được cả sớ nội bộ; luôn ẩn SĐT và địa chỉ).
  - Gia đình có thể gửi **bản nháp chỉnh sửa** sau khi xác minh đúng Số đăng ký + SĐT đã đăng ký. Nội dung mới **không tự ghi đè** — chỉ cập nhật chính thức và đổi ngày cập nhật sau khi quản trị viên bấm **Duyệt & Lưu bản mới** trong CMS.
- **Quản trị CMS**: Quản lý bài viết, lịch Phật sự, thư viện ảnh (tải ảnh lên hoặc dán URL), hộp thư & đăng ký khóa tu, Phật tử & Quy y, sớ Cầu an/Cầu siêu (có xuất CSV in sớ & duyệt bản nháp), cài đặt chùa, xuất bản sao lưu JSON và tải `schema.sql`.

---

## Yêu cầu hệ thống

- **Node.js**: Khuyến nghị **v22.18+** hoặc **v24+** (nếu dùng Node v20 / v22.x cũ, xem lưu ý chạy bằng `npx tsx server.ts` ở bước 6).
- **npm** đi kèm Node.js.
- **Git**.
- **MySQL 8.0+** hoặc **MariaDB 10.6+** (có sẵn trên CloudPanel).
- **PM2** (khuyến nghị để giữ ứng dụng chạy nền trên máy chủ CloudPanel).

---

## 1. Tải mã nguồn từ Git & cài đặt

Đăng nhập SSH vào máy chủ (hoặc terminal trên máy cá nhân) và di chuyển vào thư mục chứa website (trên CloudPanel thường là `/home/<site-user>/htdocs/<domain>`):

```bash
git clone <URL_REPOSITORY_CUA_BAN> chua-xuan-phuoc
cd chua-xuan-phuoc
npm install
```

Tạo file biến môi trường `.env` từ file mẫu:

```bash
cp .env.example .env
```

---

## 2. Chạy thử trên máy cá nhân (chế độ JSON)

Mặc định trong `.env` đang để `DB_DRIVER=json`, dữ liệu lưu tại `data/temple-db.json`:

```bash
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`. Khi chưa đặt `ADMIN_PASSWORD` trong `.env`, lần đầu vào CMS bạn sẽ được yêu cầu tạo mật khẩu quản trị.

---

## 3. Tạo cơ sở dữ liệu MySQL / MariaDB trên CloudPanel

1. Đăng nhập bảng điều khiển **CloudPanel**.
2. Chọn site của bạn → vào tab **Databases**.
3. Bấm **Add Database**:
   - **Database Name**: ví dụ `chua_xuan_phuoc`
   - **Database User**: ví dụ `chua_xp_user`
   - **Database Password**: tạo mật khẩu mạnh và lưu lại cẩn thận.
4. Bấm **Create**.

> **Lưu ý về mã hóa**: ứng dụng sử dụng `utf8mb4_unicode_ci` để lưu đầy đủ tiếng Việt có dấu. Schema trong `database/schema.sql` đã khai báo sẵn chuẩn này cho toàn bộ bảng.

---

## 4. Cấu hình `.env` kết nối CSDL & bảo mật

Mở file `.env` trên máy chủ (`nano .env`) và cập nhật các thông số sau:

```env
NODE_ENV=production
PORT=3000
APP_URL="https://ten-mien-cua-ban.vn"

# Mật khẩu đăng nhập trang quản trị CMS (nên đặt tối thiểu 12 ký tự mạnh)
ADMIN_PASSWORD="MAT_KHAU_QUAN_TRI_MANH"

# Bật chế độ kết nối MySQL / MariaDB
DB_DRIVER=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=chua_xuan_phuoc
DB_USER=chua_xp_user
DB_PASSWORD="MAT_KHAU_DATABASE_VUA_TAO"
```

> Không commit file `.env` lên Git và không chia sẻ mật khẩu công khai.

---

## 5. Khởi tạo bảng & chuyển dữ liệu từ JSON sang MySQL / MariaDB

### Cách A: Chuyển toàn bộ dữ liệu từ file JSON hiện có (khuyến nghị)

1. Nếu bạn đã nhập liệu ở chế độ JSON (hoặc trên bản xem trước), vào **CMS → CSDL & CloudPanel** để tải file sao lưu JSON, rồi đặt file đó tại `data/temple-db.json` trên máy chủ.
2. Chạy lệnh migrate:

```bash
npm run migrate:mysql
```

Lệnh này sẽ tự động:
- Tạo đầy đủ các bảng từ `database/schema.sql` (nếu chưa có).
- Chuyển cài đặt chùa, bài viết, lịch Phật sự, thư viện ảnh, lời nhắn, đăng ký khóa tu, hồ sơ Phật tử/Quy y và danh sách Cầu an/Cầu siêu (kể cả bản nháp chờ duyệt) vào MySQL / MariaDB.

### Cách B: Chỉ tạo bảng mới (dữ liệu mẫu mặc định)

Khi bạn bật `DB_DRIVER=mysql` và khởi động ứng dụng, backend sẽ tự chạy `database/schema.sql` (bao gồm cả việc bổ sung cột `pending_edit_json` nếu nâng cấp từ bảng cũ) và nạp dữ liệu mẫu khi bảng `site_settings` đang trống.

Nếu muốn import thủ công qua phpMyAdmin / CloudPanel, bạn cũng có thể dùng trực tiếp file `database/schema.sql`.

---

## 6. Build & chạy Production trên CloudPanel

### Bước 6.1: Build giao diện & server

```bash
npm run build
npm run build:server
```

- `npm run build` tạo giao diện tĩnh tại `dist/` (bao gồm cả ảnh trong `src/assets/`).
- `npm run build:server` đóng gói `server.ts` thành `server.js` thuần JavaScript để chạy ổn định trên **mọi phiên bản Node.js (18 / 20 / 22 / 24)** mà không bị lỗi `ERR_UNKNOWN_FILE_EXTENSION ".ts"`.

### Bước 6.2: Cấu hình Site Node.js / Reverse Proxy trên CloudPanel

1. Trong CloudPanel, chọn **Add Site → Create a Node.js Site** (hoặc **Reverse Proxy** nếu tự quản lý PM2).
2. Đặt **App Port** trùng chính xác với `PORT` trong `.env` (mặc định `3000`).
3. Đảm bảo Nginx trỏ về `http://127.0.0.1:3000` (dùng `127.0.0.1` thay vì `localhost` để tránh lỗi IPv6 `::1`).
4. Bật chứng chỉ SSL (Let's Encrypt) trong tab **SSL/TLS**.

### Bước 6.3: Khởi chạy server giữ nền bằng PM2

Chạy tại đúng thư mục dự án (thay `<PATH>` bằng đường dẫn thực tế, ví dụ `/home/<site-user>/htdocs/<domain>`):

```bash
pm2 delete chua-xuan-phuoc 2>/dev/null || true
NODE_ENV=production pm2 start server.js --name chua-xuan-phuoc --cwd "$(pwd)"
pm2 save
```

*(Để PM2 tự khởi động lại khi reboot VPS, chạy `pm2 startup` và làm theo lệnh hiển thị trên màn hình. Nếu dùng trực tiếp ô **Start Command** của CloudPanel thay cho PM2, hãy điền `npm run start:prod` và nhớ đặt `NODE_ENV=production`.)*

### Kiểm tra sau khi chạy

1. Kiểm tra trực tiếp cổng nội bộ trước:
   ```bash
   curl -i http://127.0.0.1:3000/api/public/bootstrap
   ```
   Phải trả về `HTTP/1.1 200 OK`.
2. Mở `https://ten-mien-cua-ban.vn` kiểm tra giao diện công khai.
3. Đăng nhập **CMS** → mở mục **CSDL & CloudPanel**: xác nhận trạng thái hiển thị **MySQL / MariaDB (CloudPanel)** và **Đã kết nối**.
4. Xem log máy chủ nếu cần kiểm tra:
   ```bash
   pm2 logs chua-xuan-phuoc --lines 50
   ```

---

## 7. Cập nhật phiên bản mới từ Git

Mỗi khi có mã nguồn mới trên Git, chạy các lệnh sau tại thư mục dự án:

```bash
git pull origin main
npm install
npm run build
npm run build:server
pm2 restart chua-xuan-phuoc --update-env
```

*(Nhớ thay `main` bằng tên nhánh Git của bạn nếu khác. Nếu có thay đổi cấu trúc bảng, backend sẽ tự kiểm tra khi khởi động lại; nên sao lưu database trên CloudPanel trước khi cập nhật lớn.)*

---

## 8. Một số lệnh hữu ích khác

| Lệnh | Mô tả |
| :--- | :--- |
| `npm run dev` | Chạy môi trường phát triển (Express + Vite middleware tại cổng `3000`) |
| `npm run build` | Build frontend production ra thư mục `dist/` |
| `npm run build:server` | Đóng gói backend `server.ts` thành `server.js` để chạy trên mọi bản Node.js |
| `npm run start:prod` | Chạy backend production (`NODE_ENV=production node server.js`) |
| `npm run lint` | Kiểm tra kiểu dữ liệu TypeScript (`tsc --noEmit`) |
| `npm run migrate:mysql` | Tạo bảng và đồng bộ dữ liệu từ `data/temple-db.json` sang MySQL/MariaDB |
| `npm run start` | Chạy `node server.ts` (yêu cầu Node.js v22.18+) |

---

## Xử lý sự cố thường gặp

### Lỗi `502 Bad Gateway` trên CloudPanel

Lỗi 502 nghĩa là **Nginx không kết nối được vào cổng Node.js**. Kiểm tra lần lượt 4 bước sau qua SSH:

1. **Xem ứng dụng có đang chạy hay vừa crash không**:
   ```bash
   pm2 status
   pm2 logs chua-xuan-phuoc --lines 50
   ```
   - Nếu thấy `ERR_UNKNOWN_FILE_EXTENSION ".ts"` hoặc lỗi cú pháp TypeScript → chạy `npm run build:server` rồi khởi động `server.js` như bước 6.3.
   - Nếu thấy `Cannot find package 'vite'` → bạn đang thiếu `NODE_ENV=production` khi chạy server.
2. **Kiểm tra cổng đang lắng nghe và có khớp CloudPanel App Port không**:
   ```bash
   curl -i http://127.0.0.1:3000/api/public/bootstrap
   ss -tlnp | grep 3000
   ```
   Đảm bảo `PORT` trong file `.env` trùng **chính xác** với **App Port** cấu hình trong site trên CloudPanel (nếu CloudPanel đặt cổng khác, sửa `PORT` trong `.env` cho khớp rồi `pm2 restart chua-xuan-phuoc --update-env`).
3. **Kiểm tra Nginx upstream IPv4 vs IPv6**:
   Trong **CloudPanel → Vhost** của site, nếu thấy `proxy_pass http://localhost:3000;`, hãy đổi thành `proxy_pass http://127.0.0.1:3000;` (trùng đúng cổng đang chạy) rồi lưu lại.
4. **Kiểm tra log Nginx** nếu Node đã trả về `200` trên `127.0.0.1:3000` mà tên miền vẫn 502:
   ```bash
   tail -n 30 /home/<site-user>/logs/nginx/error.log
   ```

### Các lỗi khác

- **CMS vẫn báo đang chạy JSON dù đã sửa `.env`**:
  Kiểm tra lại `DB_DRIVER=mysql`, `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, sau đó chạy `pm2 logs chua-xuan-phuoc` để xem thông báo lỗi cụ thể từ MySQL/MariaDB (khi kết nối lỗi, hệ thống sẽ tự tạm chuyển về chế độ JSON để web không bị sập).
- **Ảnh tải lên không lưu được**:
  Đảm bảo người dùng chạy Node.js có quyền ghi vào thư mục `uploads/` (và `data/` nếu dùng chế độ JSON).
- **Quên mật khẩu quản trị CMS**:
  Đặt hoặc đổi giá trị `ADMIN_PASSWORD` trong file `.env`, sau đó `pm2 restart chua-xuan-phuoc --update-env`.
