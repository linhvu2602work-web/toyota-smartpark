# Tài liệu Kiến trúc & Đặc tả Kỹ thuật Phần mềm — Toyota SmartPark

Tài liệu đặc tả hệ thống cho đề tài:
**Hệ thống quản lý bãi đỗ xe thông minh sử dụng cảm biến từ trường / siêu âm kết hợp nhận diện biển số tự động (LPR).**

---

## 1. Kiến trúc tổng thể hệ thống (System Architecture)

Hệ thống theo mô hình **Client–Server Event-Driven**, tách biệt lớp trình bày (`public/`), lớp lõi nghiệp vụ & bảo mật dùng chung (`lib/domain.js`), và lớp máy chủ HTTP/SSE (`server.js`).

```mermaid
flowchart LR
  subgraph Edge["Phần cứng & Biên (IoT / LPR)"]
    ESP["Node Cảm biến kép (HMC5883L + Siêu âm 40kHz)"]
    CAM["Camera AI LPR & Thanh chắn Barrier"]
  end

  subgraph Backend["Máy chủ Node.js >= 18 (server.js + lib/domain.js)"]
    API["REST API Gateway & Rate Limiter"]
    AUTH["Auth Core (scrypt + HMAC-SHA256 Cookie)"]
    CORE["Dual-Sensor Fusion & Fee Engine"]
    DB["Atomic JSON Persistence (smartpark-db.json)"]
    SSE["SSE Broadcaster (/api/stream)"]
  end

  subgraph Clients["Ứng dụng Web SPA"]
    CUST["Chủ xe Toyota (Đặt chỗ, LPR, Ví Toyota Pay)"]
    NOC["Quản trị viên NOC (Giám sát 24 ô, Sự cố, API Tester)"]
  end

  ESP -->|"POST /api/iot/telemetry (X-API-Key)"| API
  CAM -->|"POST /api/lpr/event (X-API-Key)"| API
  API --> AUTH
  API --> CORE
  CORE --> DB
  CORE --> SSE
  SSE -->|"event: state_sync (Realtime)"| CUST
  SSE -->|"event: state_sync (Realtime)"| NOC
  CUST <-->|"HTTPS / HttpOnly Cookie"| API
  NOC <-->|"HTTPS / RBAC Admin"| API
```

---

## 2. Sơ đồ tuần tự luồng Xe vào/ra & Cảm biến kép

```mermaid
sequenceDiagram
  actor Driver as Chủ xe Toyota
  participant LPR as Camera AI LPR
  participant API as Server (/api/lpr/event & /api/iot/telemetry)
  participant Sensor as Cảm biến kép (ΔB + Siêu âm)
  participant SSE as SSE Stream (/api/stream)
  participant NOC as Màn hình Admin NOC

  Driver->>LPR: Xe tiến vào làn Cổng Vào
  LPR->>API: POST /api/lpr/event (direction=IN, plate, conf)
  API->>API: Kiểm tra Blacklist & ngưỡng OCR >= 85%
  API->>API: Chọn ô trống / ô đã giữ chỗ -> Chuyển OCCUPIED
  API-->>LPR: 200 OK (barrier=OPEN, bayId)
  API->>SSE: Phát event: state_sync (revision + 1)
  SSE-->>NOC: Cập nhật sơ đồ ô đỗ & log LPR tức thì

  Note over Driver,Sensor: Xe đỗ vào ô được chỉ dẫn
  Sensor->>API: POST /api/iot/telemetry (|ΔB| >= 28µT, d <= 130cm)
  API->>API: evaluateBayFusion() -> Đồng thuận OCCUPIED (99%)
  API->>SSE: Phát event: state_sync
```

---

## 3. Mô hình dữ liệu logic (Logical Data Model / ERD)

| Thực thể | Trường chính | Vai trò trong hệ thống |
| :--- | :--- | :--- |
| **Users** | `id`, `role`, `phone`, `email`, `passwordHash`, `plate`, `vehicleModel`, `rfid`, `balance`, `points` | Lưu thông tin chủ xe/Admin (`passwordHash` chuẩn `scrypt$<salt>$<hash>`, không lưu plaintext). |
| **Lots** | `id`, `name`, `shortName`, `address`, `status`, `gatewayHealth`, `gatewayLatencyMs` | Quản lý từng bãi đỗ trong mạng lưới Toyota SmartPark. |
| **Bays** | `id`, `zone`, `fusionState`, `magneticBase`, `magneticDelta`, `ultrasonicCm`, `fusionConfidence`, `ledColor`, `plate`, `reservedByUserId` | Lưu trạng thái từng ô đỗ (`AVAILABLE`, `OCCUPIED`, `RESERVED`, `MISMATCH`, `MAINTENANCE`). |
| **Cameras** | `id`, `direction`, `barrier`, `lastPlate`, `lastConf`, `latencyMs` | Theo dõi camera AI cổng vào/ra và trạng thái Barrier (`OPEN`, `CLOSED`, `LOCKED`, `JAMMED`). |
| **Sessions** | `id`, `userId`, `plate`, `lotId`, `bayId`, `checkInTs`, `checkOutTs`, `fee`, `status` | Phiên đỗ xe (`ACTIVE` -> `COMPLETED`). |
| **Transactions** | `id`, `userId`, `ts`, `type`, `method`, `title`, `amount`, `status` | Giao dịch trừ phí LPR, nạp tiền ví, thưởng chào mừng (`rbac`-filtered theo người dùng). |
| **LprLogs** | `id`, `ts`, `lotId`, `cameraId`, `direction`, `plate`, `confidence`, `bayId`, `status`, `fee` | Nhật ký từng lượt quét biển số tại cổng. |
| **Alerts & AuditLogs** | `id`, `ts`, `lotId`, `bayId`, `severity`/`actor`, `status`, `detail` | Cảnh báo lệch cảm biến/Blacklist/Gateway và dấu vết kiểm toán hệ thống. |
| **Vouchers & Config** | `code`, `type`, `amount`, `magThreshold`, `ultraThreshold`, `lprMinConfidence`, biểu phí | Tham số cấu hình thuật toán hợp nhất và khuyến mãi. |

---

## 4. Đặc tả REST API & SSE

Tài liệu JSON trực tuyến luôn sẵn có tại endpoint `GET /api/docs`.

| Method | Endpoint | Xác thực | Mô tả & Trạng thái trả về |
| :--- | :--- | :--- | :--- |
| `GET`/`HEAD` | `/api/health` | Public | Trả về trạng thái server, `revision`, `uptimeSec`, `storage: "json-atomic"`. |
| `GET` | `/api/docs` | Public | Danh sách REST API, cơ chế xác thực và payload mẫu. |
| `POST` | `/api/auth/login` | Public | Xác thực `scrypt`, trả `200` + `HttpOnly Cookie (tpk_session)` + `token`; `401` nếu sai; `429` nếu vượt 30 lần/phút. |
| `POST` | `/api/auth/register` | Public | Tạo tài khoản `customer` (`password >= 6`, `scrypt`), tặng 50.000₫, trả `201`; `409` nếu trùng SĐT/email. |
| `POST` | `/api/auth/logout` | Session | Xóa cookie phiên `tpk_session` (`Max-Age=0`). |
| `GET` | `/api/auth/me` | Session | Kiểm tra phiên đang đăng nhập hiện tại (trả `authenticated`, `user`). |
| `GET` | `/api/lots` | Public | Danh sách bãi đỗ, 24 node cảm biến kép và 6 camera LPR. |
| `GET` | `/api/state` | Optional Session | Trạng thái đồng bộ đã lọc theo quyền RBAC (xóa `passwordHash`, ẩn thông tin riêng tư của tài khoản khác). |
| `POST` | `/api/state/sync` | Session Required | Hợp nhất thay đổi từ trình duyệt qua `mergeClientStateSync()`, ghi nguyên tử ra đĩa và phát SSE `state_sync` (`401` nếu chưa đăng nhập). |
| `POST` | `/api/iot/telemetry` | `X-API-Key` hoặc Admin | Kiểm tra biên `magneticDelta` (`-500..500`), `ultrasonicCm` (`0..1000`), chạy `evaluateBayFusion()`, ghi cảnh báo `MISMATCH`, phát SSE (`401`/`403`/`400`/`200`). |
| `POST` | `/api/lpr/event` | `X-API-Key` hoặc Session | Xử lý sự kiện Camera LPR (`IN`/`OUT`), kiểm tra Blacklist (`403`) & OCR (`422`), định tuyến ô/tính phí và trừ ví, phát SSE. |
| `GET` | `/api/stream` | Public | Luồng Server-Sent Events (`event: connected`, `event: tick`, `event: state_sync`) kèm header `X-Accel-Buffering: no`. |

---

## 5. Bảo mật & Phân quyền (Security & RBAC)

1. **Băm mật khẩu an toàn**: Mật khẩu người dùng được băm bằng `crypto.scryptSync` với salt ngẫu nhiên 16 byte (`scrypt$<salt>$<hash>`) và đối chiếu qua `crypto.timingSafeEqual`.
2. **Phiên đăng nhập chống giả mạo**: Cookie `tpk_session` (`HttpOnly`, `SameSite=Lax`, tự bật `Secure` qua HTTPS reverse proxy) hoặc Bearer token ký bằng HMAC-SHA256 kèm thời hạn `exp`.
3. **Kiểm soát truy cập RBAC (`sanitizeStateForClient` & `mergeClientStateSync`)**:
   - Khách hàng chỉ đọc/đồng bộ dữ liệu riêng tư và giao dịch của chính mình; không thể sửa `role`, `passwordHash`, `config`, `vouchers`, hay số dư người khác.
   - API phần cứng `/api/iot/telemetry` yêu cầu `X-API-Key` hợp lệ (so sánh `safeEqual`) hoặc phiên `admin`.
4. **Phòng chống tấn công phổ biến**: Giới hạn tần suất đăng nhập/đăng ký (30 req/phút/IP), giới hạn kích thước JSON (64KB cho auth/IoT, 5MB cho sync), chặn Directory Traversal khi phục vụ tệp tĩnh, thêm HTTP Security Headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`).

---

## 6. Kiểm thử tự động & Định hướng mở rộng PostgreSQL / Volume

### Chạy kiểm thử tự động (Node >= 18)
```bash
npm test
```
Bộ test [`tests/smartpark.test.js`](../tests/smartpark.test.js) kiểm tra toàn bộ hàm lõi (hợp nhất cảm biến kép, tính phí, `scrypt`, HMAC token, validator) và luồng tích hợp HTTP đầy đủ trên máy chủ tạm độc lập.

### Lưu trữ bền vững trên Railway
- Hệ thống ghi nguyên tử (`write tmp -> rename`) ra `$DATA_DIR/smartpark-db.json`. Để giữ dữ liệu qua các lần redeploy trên Railway, gắn một **Railway Volume** tại `/data` và đặt biến môi trường `DATA_DIR=/data`, `SESSION_SECRET`, `IOT_API_KEY`.
- Kiến trúc tách hàm lưu trữ (`loadOrSeedDb` / `persistDb`) tại một điểm duy nhất trong [`server.js`](../server.js), sẵn sàng thay thế bằng PostgreSQL (`DATABASE_URL`) khi mở rộng quy mô lớn hơn.
