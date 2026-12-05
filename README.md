# Toyota SmartPark — Hệ thống quản lý bãi đỗ xe thông minh LPR & Cảm biến kép

Ứng dụng web quản lý bãi đỗ xe thông minh thương hiệu **Toyota**, được thiết kế theo phong cách **Neo-Glass Mobility** (hỗ trợ giao diện Sáng/Tối và chế độ khung điện thoại) cho đề tài:

> **Hệ thống quản lý bãi đỗ xe thông minh sử dụng cảm biến từ trường / siêu âm kết hợp nhận diện biển số tự động (LPR).**

---

## 1. Cách mở và chạy ứng dụng

### Cách A — Chạy trực tiếp trên Windows bằng PowerShell (khuyên dùng)
Mở PowerShell tại thư mục dự án và chạy:
```powershell
.\start-local.ps1
```
Sau đó mở trình duyệt tại: **http://localhost:8080**

### Cách B — Mở trực tiếp không cần server
Mở thẳng file `public/index.html` bằng Chrome / Microsoft Edge. Toàn bộ dữ liệu cảm biến kép, LPR, Ví Toyota Pay và lưu trữ `localStorage` chạy mượt mà ngay trong trình duyệt.

### Cách C — Deploy lên Railway qua GitHub (để mọi người truy cập online)
Dự án kèm sẵn `package.json` và `server.js` (zero-dependency Node.js `>= 18` với SSE `/api/stream` và REST `/api/state/sync`), Railway sẽ tự động nhận diện và chạy `node server.js`:
1. Đẩy mã nguồn lên repository GitHub (`git push -u origin main`).
2. Vào Railway (`https://railway.app`) -> **New Project** -> **Deploy from GitHub repo** -> chọn repository dự án.
3. Sau khi build xong, vào **Settings -> Networking -> Generate Domain** để lấy đường dẫn công khai `https://<domain>.up.railway.app`.
4. Kiểm tra server tại `/api/health` và truy cập ứng dụng tại `/#home`.

Chạy thử trực tiếp bằng Node.js nếu máy đã cài Node `>= 18`:
```bash
npm start
```

---

## 2. Tài khoản Demo có sẵn (chạm 1 lần ở màn hình Đăng nhập)

| Vai trò | Tài khoản / SĐT | Mật khẩu | Mô tả |
| :--- | :--- | :--- | :--- |
| **Chủ xe Toyota** | `0912345678` hoặc `minh.nguyen@gmail.com` | `123456` | Nguyễn Quang Minh · Toyota Camry 2.5Q (`30K-886.99`) · Đang đỗ tại ô A2 Mỹ Đình |
| **Chủ xe Toyota** | `0987654321` hoặc `linh.nguyen@gmail.com` | `123456` | Trần Thảo Linh · Toyota Corolla Cross Hybrid (`30H-512.68`) · Đang ngoài bãi |
| **Quản trị NOC** | `admin@toyota-smartpark.vn` hoặc `0901000001` | `admin123` | Trung tâm điều hành NOC — toàn quyền giám sát 24 ô, 6 camera LPR, mô phỏng sự cố |

---

## 3. Kiến trúc kỹ thuật chính

1. **Hợp nhất cảm biến kép (Dual-Sensor Fusion)**:
   - **Cảm biến từ trường (AMR/HMC5883L)**: Phát hiện biến thiên từ trường `|ΔB| ≥ 28 µT` do khung sắt từ ô tô gây ra.
   - **Cảm biến siêu âm 40kHz**: Đo khoảng cách tới vật thể `d ≤ 130 cm`.
   - Chỉ xác nhận **Có xe (OCCUPIED)** khi cả hai cảm biến đồng thuận, tự động cảnh báo **Lệch cảm biến (MISMATCH)** nếu chỉ 1 cảm biến kích hoạt.
2. **Nhận diện biển số tự động (AI LPR)**:
   - Mô phỏng pipeline 5 bước trực quan: Chụp ảnh & OCR -> Đối chiếu xe Toyota / Blacklist -> Định tuyến ô / Tính phí -> Xác nhận cảm biến kép -> Đóng/mở thanh chắn Barrier & Thanh toán Ví Toyota Pay.
3. **2 phân hệ riêng biệt**:
   - **Khách hàng (4 mục điều hướng chính + Tài khoản góc phải)**: Trang chủ (banner slide & giới thiệu công nghệ), Bản đồ & Sơ đồ bãi 24 ô (gộp quản lý Xe & Cảm biến), Cổng LPR & Vé QR, Thanh toán & Lịch sử (+ Xuất CSV), cùng thẻ Avatar mở Tài khoản & nút Đăng xuất nhanh.
   - **Admin NOC (5 mục điều hướng chính)**: Tổng quan NOC, Mạng lưới bãi đỗ, Đội cảm biến & 6 Camera LPR, Giám sát & 6 Kịch bản xử lý sự cố (+ Web Siren), Khách hàng & Doanh thu (+ CSV).
