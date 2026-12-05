(function () {
  'use strict';
  const TPK = (window.TPK = window.TPK || {});

  TPK.escHtml = function (str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  TPK.fmtMoney = function (n) {
    const num = Math.round(Number(n) || 0);
    return num.toLocaleString('vi-VN') + '₫';
  };

  TPK.fmtNumber = function (n) {
    return Math.round(Number(n) || 0).toLocaleString('vi-VN');
  };

  TPK.fmtTime = function (ts) {
    if (!ts) return '—';
    const d = new Date(ts);
    const pad = (x) => String(x).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  TPK.fmtDateTime = function (ts) {
    if (!ts) return '—';
    const d = new Date(ts);
    const pad = (x) => String(x).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  };

  TPK.fmtDuration = function (ms) {
    const secTotal = Math.max(0, Math.floor((ms || 0) / 1000));
    const h = Math.floor(secTotal / 3600);
    const m = Math.floor((secTotal % 3600) / 60);
    const s = secTotal % 60;
    const pad = (x) => String(x).padStart(2, '0');
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  };

  TPK.normalizePlate = function (plate) {
    return String(plate || '')
      .toUpperCase()
      .replace(/\s+/g, '')
      .trim();
  };

  function makeBay(id, zone, cfg) {
    const isOcc = cfg.state === 'OCCUPIED';
    const isRes = cfg.state === 'RESERVED';
    const magBase = cfg.magBase || 45.2;
    const magDelta = isOcc ? (cfg.magDelta || 38.4) : (cfg.magDelta || 0.6);
    const ultraCm = isOcc ? (cfg.ultraCm || 62) : (cfg.ultraCm || 221);
    return {
      id,
      zone,
      fusionState: cfg.state || 'AVAILABLE',
      magneticBase: magBase,
      magneticVal: Number((magBase + magDelta).toFixed(1)),
      magneticDelta: Number(magDelta.toFixed(1)),
      ultrasonicCm: ultraCm,
      fusionConfidence: cfg.conf || (isOcc || cfg.state === 'AVAILABLE' ? 99 : isRes ? 96 : 64),
      ledColor:
        cfg.state === 'OCCUPIED'
          ? 'red'
          : cfg.state === 'RESERVED'
          ? 'amber'
          : cfg.state === 'MISMATCH'
          ? 'orange'
          : cfg.state === 'MAINTENANCE'
          ? 'gray'
          : 'green',
      sensorBattery: cfg.battery || 94,
      plate: cfg.plate || '',
      vehicleModel: cfg.vehicleModel || '',
      carColor: cfg.carColor || '#DC2626',
      occupiedSince: cfg.occupiedSince || null,
      reservedByUserId: cfg.reservedByUserId || null,
      reservedUntil: cfg.reservedUntil || null
    };
  }

  TPK.createSeedData = function () {
    const now = Date.now();
    const min = 60 * 1000;
    const hr = 60 * min;

    const lots = [
      {
        id: 'TPK-MYDINH-01',
        name: 'Toyota Mỹ Đình SmartHub',
        shortName: 'Mỹ Đình Hub',
        address: '15 Phạm Hùng, Nam Từ Liêm, Hà Nội',
        distanceKm: 1.2,
        mapPos: { x: 24, y: 40 },
        status: 'ONLINE',
        gatewayHealth: 99,
        gatewayLatencyMs: 24,
        cameras: [
          { id: 'CAM-MD-IN', direction: 'IN', label: 'Cổng Vào 01 · LPR AI', status: 'ONLINE', barrier: 'CLOSED', fps: 30, lastPlate: '30K-886.99', lastConf: 98.7, latencyMs: 112 },
          { id: 'CAM-MD-OUT', direction: 'OUT', label: 'Cổng Ra 02 · LPR AI', status: 'ONLINE', barrier: 'CLOSED', fps: 30, lastPlate: '29A-321.08', lastConf: 97.4, latencyMs: 118 }
        ],
        bays: [
          makeBay('A1', 'STD', { state: 'OCCUPIED', plate: '30H-719.04', vehicleModel: 'Toyota Veloz Cross', carColor: '#CBD5E1', magDelta: 36.8, ultraCm: 64, occupiedSince: now - 95 * min }),
          makeBay('A2', 'STD', { state: 'OCCUPIED', plate: '30K-886.99', vehicleModel: 'Toyota Camry 2.5Q', carColor: '#EB0A1E', magDelta: 42.1, ultraCm: 58, occupiedSince: now - 42 * min }),
          makeBay('A3', 'STD', { state: 'AVAILABLE', magDelta: 0.5, ultraCm: 222 }),
          makeBay('A4', 'STD', { state: 'OCCUPIED', plate: '29A-642.19', vehicleModel: 'Toyota Vios G', carColor: '#38BDF8', magDelta: 34.5, ultraCm: 69, occupiedSince: now - 130 * min }),
          makeBay('A5', 'STD', { state: 'AVAILABLE', magDelta: 0.4, ultraCm: 224 }),
          makeBay('A6', 'STD', { state: 'AVAILABLE', magDelta: 0.7, ultraCm: 219 }),
          makeBay('B1', 'EV', { state: 'OCCUPIED', plate: '30K-909.68', vehicleModel: 'Toyota bZ4X EV', carColor: '#06B6D4', magDelta: 45.6, ultraCm: 56, occupiedSince: now - 28 * min }),
          makeBay('B2', 'EV', { state: 'AVAILABLE', magDelta: 0.3, ultraCm: 225 }),
          makeBay('B3', 'EV', { state: 'AVAILABLE', magDelta: 0.8, ultraCm: 220 }),
          makeBay('B4', 'EV', { state: 'OCCUPIED', plate: '51K-452.18', vehicleModel: 'Toyota Innova Cross HEV', carColor: '#94A3B8', magDelta: 40.2, ultraCm: 61, occupiedSince: now - 65 * min }),
          makeBay('V1', 'VIP', { state: 'OCCUPIED', plate: '30K-331.55', vehicleModel: 'Toyota Fortuner Legender', carColor: '#1E293B', magDelta: 49.4, ultraCm: 51, occupiedSince: now - 54 * min }),
          makeBay('V2', 'VIP', { state: 'AVAILABLE', magDelta: 0.5, ultraCm: 223 })
        ]
      },
      {
        id: 'TPK-THANHXUAN-02',
        name: 'Toyota Thanh Xuân Plaza',
        shortName: 'Thanh Xuân',
        address: '315 Trường Chinh, Thanh Xuân, Hà Nội',
        distanceKm: 3.4,
        mapPos: { x: 50, y: 69 },
        status: 'ONLINE',
        gatewayHealth: 98,
        gatewayLatencyMs: 29,
        cameras: [
          { id: 'CAM-TX-IN', direction: 'IN', label: 'Cổng Vào 01 · LPR AI', status: 'ONLINE', barrier: 'CLOSED', fps: 30, lastPlate: '30G-774.12', lastConf: 98.1, latencyMs: 121 },
          { id: 'CAM-TX-OUT', direction: 'OUT', label: 'Cổng Ra 02 · LPR AI', status: 'ONLINE', barrier: 'CLOSED', fps: 30, lastPlate: '30F-112.45', lastConf: 96.8, latencyMs: 125 }
        ],
        bays: [
          makeBay('A1', 'STD', { state: 'OCCUPIED', plate: '30G-774.12', vehicleModel: 'Toyota Altis 1.8V', carColor: '#E2E8F0', magDelta: 37.9, ultraCm: 63, occupiedSince: now - 75 * min }),
          makeBay('A2', 'STD', { state: 'AVAILABLE', magDelta: 0.6, ultraCm: 221 }),
          makeBay('A3', 'STD', { state: 'AVAILABLE', magDelta: 0.5, ultraCm: 223 }),
          makeBay('A4', 'STD', { state: 'OCCUPIED', plate: '30H-223.90', vehicleModel: 'Toyota Raize Turbo', carColor: '#F59E0B', magDelta: 33.6, ultraCm: 71, occupiedSince: now - 110 * min }),
          makeBay('B1', 'EV', { state: 'AVAILABLE', magDelta: 0.4, ultraCm: 226 }),
          makeBay('B2', 'EV', { state: 'OCCUPIED', plate: '30K-601.77', vehicleModel: 'Toyota Yaris Cross HEV', carColor: '#10B981', magDelta: 39.0, ultraCm: 60, occupiedSince: now - 33 * min })
        ]
      },
      {
        id: 'TPK-HOANKIEM-03',
        name: 'Toyota Hoàn Kiếm Tower',
        shortName: 'Hoàn Kiếm',
        address: '48 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội',
        distanceKm: 5.8,
        mapPos: { x: 77, y: 34 },
        status: 'ONLINE',
        gatewayHealth: 97,
        gatewayLatencyMs: 31,
        cameras: [
          { id: 'CAM-HK-IN', direction: 'IN', label: 'Cổng Vào 01 · LPR AI', status: 'ONLINE', barrier: 'CLOSED', fps: 30, lastPlate: '30E-889.11', lastConf: 99.1, latencyMs: 109 },
          { id: 'CAM-HK-OUT', direction: 'OUT', label: 'Cổng Ra 02 · LPR AI', status: 'ONLINE', barrier: 'CLOSED', fps: 30, lastPlate: '29A-502.31', lastConf: 97.9, latencyMs: 115 }
        ],
        bays: [
          makeBay('A1', 'STD', { state: 'OCCUPIED', plate: '30E-889.11', vehicleModel: 'Toyota Hilux Adventure', carColor: '#475569', magDelta: 48.2, ultraCm: 52, occupiedSince: now - 140 * min }),
          makeBay('A2', 'STD', { state: 'AVAILABLE', magDelta: 0.7, ultraCm: 220 }),
          makeBay('A3', 'STD', { state: 'AVAILABLE', magDelta: 0.4, ultraCm: 222 }),
          makeBay('A4', 'STD', { state: 'AVAILABLE', magDelta: 0.6, ultraCm: 224 }),
          makeBay('V1', 'VIP', { state: 'OCCUPIED', plate: '30K-118.88', vehicleModel: 'Toyota Alphard Luxury', carColor: '#0F172A', magDelta: 51.0, ultraCm: 48, occupiedSince: now - 50 * min }),
          makeBay('V2', 'VIP', { state: 'AVAILABLE', magDelta: 0.5, ultraCm: 225 })
        ]
      }
    ];

    const users = [
      {
        id: 'u-minh',
        role: 'customer',
        name: 'Nguyễn Quang Minh',
        phone: '0912345678',
        email: 'minh.nguyen@gmail.com',
        password: '123456',
        vehicleModel: 'Toyota Camry 2.5Q',
        plate: '30K-886.99',
        rfid: 'TOY-RF-8869',
        balance: 420000,
        points: 180,
        totalVisits: 14,
        totalSpent: 495000,
        biometricEnabled: true,
        streakDays: 3,
        lastCheckInDay: null,
        dailyGiftDay: null,
        referralCode: 'TOYOTA-MINH88',
        referralRedeemed: false,
        feedbackRated: false
      },
      {
        id: 'u-linh',
        role: 'customer',
        name: 'Trần Thảo Linh',
        phone: '0987654321',
        email: 'linh.nguyen@gmail.com',
        password: '123456',
        vehicleModel: 'Toyota Corolla Cross Hybrid',
        plate: '30H-512.68',
        rfid: 'TOY-RF-5126',
        balance: 350000,
        points: 90,
        totalVisits: 6,
        totalSpent: 210000,
        biometricEnabled: false,
        streakDays: 1,
        lastCheckInDay: null,
        dailyGiftDay: null,
        referralCode: 'TOYOTA-LINH68',
        referralRedeemed: false,
        feedbackRated: false
      },
      {
        id: 'u-admin',
        role: 'admin',
        name: 'Quản trị viên NOC Toyota',
        phone: '0901000001',
        email: 'admin@toyota-smartpark.vn',
        password: 'admin123',
        vehicleModel: 'Toyota Crown Crossover',
        plate: '29A-000.01',
        rfid: 'TOY-ADM-0001',
        balance: 1000000,
        points: 0,
        totalVisits: 0,
        totalSpent: 0,
        biometricEnabled: true,
        streakDays: 0,
        referralCode: 'TOYOTA-NOC',
        referralRedeemed: true,
        feedbackRated: true
      },
      {
        id: 'u-hoang',
        role: 'customer',
        name: 'Phạm Đức Hoàng',
        phone: '0903456123',
        email: 'hoang.pham@gmail.com',
        password: '123456',
        vehicleModel: 'Toyota bZ4X EV',
        plate: '30K-909.68',
        rfid: 'TOY-RF-9096',
        balance: 680000,
        points: 420,
        totalVisits: 26,
        totalSpent: 1120000,
        biometricEnabled: true,
        streakDays: 5,
        referralCode: 'TOYOTA-BZ4X',
        referralRedeemed: true,
        feedbackRated: true
      },
      {
        id: 'u-lan',
        role: 'customer',
        name: 'Lê Mai Lan',
        phone: '0938112233',
        email: 'lan.le@gmail.com',
        password: '123456',
        vehicleModel: 'Toyota Fortuner Legender',
        plate: '30K-331.55',
        rfid: 'TOY-RF-3315',
        balance: 540000,
        points: 310,
        totalVisits: 19,
        totalSpent: 840000,
        biometricEnabled: false,
        streakDays: 2,
        referralCode: 'TOYOTA-FORTU',
        referralRedeemed: false,
        feedbackRated: true
      }
    ];

    const config = {
      magThreshold: 28,
      ultraThreshold: 130,
      lprMinConfidence: 85,
      freeMinutes: 15,
      firstHourFee: 20000,
      nextHourFee: 15000,
      toyotaDiscountPct: 15,
      reserveHoldMinutes: 15,
      sirenEnabled: true,
      autoResolveEnabled: true
    };

    const vouchers = [
      { code: 'CHAOXETOYOTA', type: 'fixed', amount: 25000, maxCap: 25000, title: 'Chào thành viên Toyota SmartPark', desc: 'Giảm 25.000₫ phí gửi xe đầu tiên tại mọi bãi Toyota.', highlight: true, active: true },
      { code: 'HYBRID20', type: 'percent', amount: 20, maxCap: 40000, title: 'Ưu đãi xe Toyota Hybrid / EV', desc: 'Giảm 20% (tối đa 40.000₫) khi đỗ tại khu B (HEV/EV).', highlight: true, active: true },
      { code: 'LPRFREE', type: 'fixed', amount: 15000, maxCap: 15000, title: 'Trải nghiệm cổng AI LPR không chạm', desc: 'Giảm ngay 15.000₫ khi ra cổng qua nhận diện biển số tự động.', highlight: false, active: true },
      { code: 'CUOITUAN15', type: 'percent', amount: 15, maxCap: 30000, title: 'Ưu đãi cuối tuần Toyota Club', desc: 'Giảm 15% tổng hóa đơn đỗ xe thứ 7 & Chủ Nhật.', highlight: false, active: true }
    ];

    const lprLogs = [
      { id: 'LPR-9041', ts: now - 42 * min, lotId: 'TPK-MYDINH-01', cameraId: 'CAM-MD-IN', direction: 'IN', plate: '30K-886.99', vehicleModel: 'Toyota Camry 2.5Q', confidence: 98.7, latencyMs: 112, bayId: 'A2', status: 'VERIFIED', fee: 0, note: 'Nhận diện chuẩn LPR · Mở barrier 0.4s' },
      { id: 'LPR-9040', ts: now - 54 * min, lotId: 'TPK-MYDINH-01', cameraId: 'CAM-MD-IN', direction: 'IN', plate: '30K-331.55', vehicleModel: 'Toyota Fortuner Legender', confidence: 99.1, latencyMs: 105, bayId: 'V1', status: 'VERIFIED', fee: 0, note: 'Khách VIP hạng Vàng · Định tuyến ô V1' },
      { id: 'LPR-9039', ts: now - 68 * min, lotId: 'TPK-MYDINH-01', cameraId: 'CAM-MD-OUT', direction: 'OUT', plate: '29A-321.08', vehicleModel: 'Toyota Vios E', confidence: 97.4, latencyMs: 118, bayId: 'A5', status: 'PAID', fee: 30000, note: 'Thanh toán tự động Ví Toyota Pay' },
      { id: 'LPR-9038', ts: now - 75 * min, lotId: 'TPK-THANHXUAN-02', cameraId: 'CAM-TX-IN', direction: 'IN', plate: '30G-774.12', vehicleModel: 'Toyota Altis 1.8V', confidence: 98.1, latencyMs: 121, bayId: 'A1', status: 'VERIFIED', fee: 0, note: 'Xác nhận kép ΔB + Siêu âm sau 14s' },
      { id: 'LPR-9037', ts: now - 125 * min, lotId: 'TPK-HOANKIEM-03', cameraId: 'CAM-HK-OUT', direction: 'OUT', plate: '29A-502.31', vehicleModel: 'Toyota Cross 1.8G', confidence: 97.9, latencyMs: 115, bayId: 'A3', status: 'PAID', fee: 45000, note: 'Hoàn tất phiên đỗ xe 2h40m' }
    ];

    const sessions = [
      { id: 'SES-2041', userId: 'u-minh', plate: '30K-886.99', vehicleModel: 'Toyota Camry 2.5Q', lotId: 'TPK-MYDINH-01', bayId: 'A2', checkInTs: now - 42 * min, checkOutTs: null, fee: 0, lprConfIn: 98.7, lprConfOut: null, status: 'ACTIVE', voucherCode: '' },
      { id: 'SES-2035', userId: 'u-minh', plate: '30K-886.99', vehicleModel: 'Toyota Camry 2.5Q', lotId: 'TPK-MYDINH-01', bayId: 'A3', checkInTs: now - 26 * hr, checkOutTs: now - 24 * hr, fee: 30000, lprConfIn: 98.4, lprConfOut: 97.9, status: 'COMPLETED', voucherCode: 'LPRFREE' },
      { id: 'SES-2029', userId: 'u-minh', plate: '30K-886.99', vehicleModel: 'Toyota Camry 2.5Q', lotId: 'TPK-THANHXUAN-02', bayId: 'A2', checkInTs: now - 52 * hr, checkOutTs: now - 49 * hr, fee: 42500, lprConfIn: 99.0, lprConfOut: 98.2, status: 'COMPLETED', voucherCode: '' },
      { id: 'SES-2021', userId: 'u-linh', plate: '30H-512.68', vehicleModel: 'Toyota Corolla Cross Hybrid', lotId: 'TPK-HOANKIEM-03', bayId: 'A4', checkInTs: now - 30 * hr, checkOutTs: now - 28 * hr, fee: 28000, lprConfIn: 97.8, lprConfOut: 98.5, status: 'COMPLETED', voucherCode: 'HYBRID20' }
    ];

    const transactions = [
      { id: 'TX-8821', userId: 'u-minh', ts: now - 24 * hr, type: 'PARKING', method: 'Toyota Pay · LPR', title: 'Phí đỗ xe Toyota Mỹ Đình · Ô A3 (2h00m)', amount: -30000, status: 'SUCCESS' },
      { id: 'TX-8810', userId: 'u-minh', ts: now - 48 * hr, type: 'TOPUP', method: 'VietQR / Techcombank', title: 'Nạp tiền vào ví Toyota Pay', amount: 300000, status: 'SUCCESS' },
      { id: 'TX-8804', userId: 'u-minh', ts: now - 49 * hr, type: 'PARKING', method: 'Toyota Pay · LPR', title: 'Phí đỗ xe Toyota Thanh Xuân · Ô A2 (3h00m)', amount: -42500, status: 'SUCCESS' },
      { id: 'TX-8795', userId: 'u-linh', ts: now - 28 * hr, type: 'PARKING', method: 'Toyota Pay · LPR', title: 'Phí đỗ xe Toyota Hoàn Kiếm · Ô A4', amount: -28000, status: 'SUCCESS' }
    ];

    const feedback = [
      { id: 'FB-101', userId: 'u-hoang', userName: 'Phạm Đức Hoàng', vehicleModel: 'Toyota bZ4X EV', plate: '30K-909.68', topic: 'LPR & Barrier', rating: 5, comment: 'Camera LPR đọc biển xe rất nhanh cả ban đêm, chạy qua cổng chưa đầy 1 giây đã tự động mở Barrier.', ts: now - 16 * hr },
      { id: 'FB-102', userId: 'u-lan', userName: 'Lê Mai Lan', vehicleModel: 'Toyota Fortuner Legender', plate: '30K-331.55', topic: 'Cảm biến tìm chỗ', rating: 5, comment: 'Cảm biến từ trường và siêu âm báo ô trống cực kỳ chính xác, không còn phải chạy lòng vòng tìm chỗ đỗ.', ts: now - 38 * hr },
      { id: 'FB-103', userId: 'u-minh', userName: 'Nguyễn Quang Minh', vehicleModel: 'Toyota Camry 2.5Q', plate: '30K-886.99', topic: 'Ví Toyota Pay', rating: 5, comment: 'Ra cổng tự trừ Ví Toyota Pay và áp dụng ngay ưu đãi chủ xe Toyota, rất tiện lợi và minh bạch.', ts: now - 62 * hr }
    ];

    const alerts = [
      { id: 'ALT-1002', ts: now - 190 * min, lotId: 'TPK-THANHXUAN-02', bayId: 'A3', severity: 'INFO', title: 'Tự hiệu chuẩn nền từ trường ΔB hoàn tất', message: 'Cảm biến từ trường HMC5883L ô A3 tự cập nhật nền 45.2 µT sau dao động nhiễu điện nhẹ.', status: 'RESOLVED' },
      { id: 'ALT-1001', ts: now - 410 * min, lotId: 'TPK-MYDINH-01', bayId: 'CAM-MD-IN', severity: 'WARN', title: 'Biển số bụi nhẹ tại Cổng Vào 01', message: 'OCR LPR đạt 86.2% cho xe 30H-719.04, tự động đối chiếu khớp dữ liệu cảm biến ô A1.', status: 'RESOLVED' }
    ];

    const auditLogs = [
      { id: 'LOG-309', ts: now - 42 * min, actor: 'LPR_ENGINE', lotId: 'TPK-MYDINH-01', action: 'LPR_GATE_IN', detail: 'CAM-MD-IN nhận diện 30K-886.99 (98.7%) -> Chỉ dẫn ô A2' },
      { id: 'LOG-308', ts: now - 41 * min, actor: 'SENSOR_FUSION', lotId: 'TPK-MYDINH-01', action: 'BAY_OCCUPIED', detail: 'Ô A2 xác nhận kép: ΔB=+42.1µT & Siêu âm=58cm (99%)' },
      { id: 'LOG-307', ts: now - 68 * min, actor: 'PAYMENT_CORE', lotId: 'TPK-MYDINH-01', action: 'AUTO_DEBIT', detail: 'Trừ 30.000₫ ví Toyota Pay cho 29A-321.08 · Mở Barrier Ra' },
      { id: 'LOG-306', ts: now - 120 * min, actor: 'SYSTEM_WATCHDOG', lotId: 'ALL', action: 'HEALTH_CHECK', detail: '24/24 cảm biến kép & 6/6 camera LPR hoạt động ổn định' }
    ];

    const notices = [
      { id: 'NTC-01', ts: now - 42 * min, target: 'ALL', severity: 'INFO', title: 'Chào mừng đến Toyota Mỹ Đình SmartHub', body: 'Xe 30K-886.99 đã đỗ an toàn tại ô A2. Cảm biến kép đang giám sát 24/7.' },
      { id: 'NTC-02', ts: now - 180 * min, target: 'ALL', severity: 'INFO', title: 'Ưu đãi chủ xe Toyota Hybrid & EV', body: 'Nhập mã HYBRID20 khi ra cổng để giảm 20% phí đỗ xe tại khu vực B.' }
    ];

    const playbooks = [
      {
        id: 'PB-LPR-BLUR',
        scenarioId: 'LPR_LOW_CONF',
        severity: 'WARN',
        title: 'Biển số mờ / Ngược sáng (<85%)',
        trigger: 'OCR confidence thấp hơn ngưỡng 85% do bùn đất, mưa lớn hoặc chói đèn pha.',
        steps: [
          { label: 'Bật đèn trợ sáng IR', action: 'LPR_BOOST_IR', style: 'secondary' },
          { label: 'Chụp lại đa khung hình', action: 'LPR_RETRY_OCR', style: 'secondary' },
          { label: 'Mở Barrier thủ công', action: 'OPEN_ENTRY_GATE', style: 'ok' }
        ]
      },
      {
        id: 'PB-SENSOR-MISMATCH',
        scenarioId: 'SENSOR_MISMATCH',
        severity: 'WARN',
        title: 'Lệch cảm biến Từ trường / Siêu âm',
        trigger: 'Từ trường ΔB vượt ngưỡng hoặc Siêu âm < 130cm nhưng cảm biến còn lại không khớp (người đi bộ/xe máy/vật cản).',
        steps: [
          { label: 'Hiệu chuẩn Baseline ΔB', action: 'CALIBRATE_BAYS', style: 'secondary' },
          { label: 'Chuyển ô sang Bảo trì', action: 'MAINT_MISMATCH_BAY', style: 'warn' },
          { label: 'Khôi phục trạng thái', action: 'RESTORE_ALL', style: 'ok' }
        ]
      },
      {
        id: 'PB-BARRIER-JAM',
        scenarioId: 'BARRIER_JAM',
        severity: 'DANGER',
        title: 'Kẹt thanh chắn Barrier / Vòng từ',
        trigger: 'Động cơ Barrier báo quá dòng hoặc cảm biến an toàn phát hiện vật cản dưới cần chắn.',
        steps: [
          { label: 'Ngắt động cơ khẩn cấp', action: 'BARRIER_STOP', style: 'danger' },
          { label: 'Mở Barrier thoát xe', action: 'OPEN_EXIT_GATE', style: 'ok' },
          { label: 'Gửi thông báo điều hướng', action: 'BROADCAST_GATE_ALT', style: 'secondary' }
        ]
      },
      {
        id: 'PB-BLACKLIST',
        scenarioId: 'BLACKLIST_ALERT',
        severity: 'DANGER',
        title: 'Cảnh báo xe danh sách đen / Mất an ninh',
        trigger: 'Camera LPR phát hiện biển số thuộc danh sách cảnh báo an ninh hoặc chưa hoàn tất thanh toán kỳ trước.',
        steps: [
          { label: 'Khóa Barrier Cổng Vào', action: 'LOCK_ENTRY_GATE', style: 'danger' },
          { label: 'Kích hoạt còi cảnh báo', action: 'SIREN_ALERT', style: 'warn' },
          { label: 'Xác minh & Mở khóa', action: 'RESTORE_ALL', style: 'ok' }
        ]
      },
      {
        id: 'PB-GW-OFFLINE',
        scenarioId: 'GATEWAY_OFFLINE',
        severity: 'DANGER',
        title: 'Mất kết nối Gateway IoT bãi xe',
        trigger: 'Bộ điều khiển trung tâm LoRaWAN/MQTT không phản hồi gói tin heartbeat > 15 giây.',
        steps: [
          { label: 'Chuyển mạch dự phòng 4G', action: 'GW_FAILOVER', style: 'secondary' },
          { label: 'Mở tự do tránh ùn tắc', action: 'OPEN_BOTH_GATES', style: 'warn' },
          { label: 'Đồng bộ lại toàn trạm', action: 'RESTORE_ALL', style: 'ok' }
        ]
      },
      {
        id: 'PB-OVERSTAY',
        scenarioId: 'OVERSTAY_DOUBLE',
        severity: 'INFO',
        title: 'Đỗ lấn vạch / Quá giờ giữ chỗ',
        trigger: 'Siêu âm phát hiện xe đỗ lệch giữa 2 ô hoặc hết thời gian giữ chỗ 15 phút.',
        steps: [
          { label: 'Nháy đèn LED định hướng', action: 'FLASH_BAY_LEDS', style: 'secondary' },
          { label: 'Gửi nhắc nhở tới chủ xe', action: 'BROADCAST_OVERSTAY', style: 'warn' },
          { label: 'Thu hồi giữ chỗ hết hạn', action: 'CLEAR_RESERVATIONS', style: 'ok' }
        ]
      }
    ];

    const revenueSeries = [
      { label: 'T2', value: 2450000 },
      { label: 'T3', value: 2890000 },
      { label: 'T4', value: 2640000 },
      { label: 'T5', value: 3180000 },
      { label: 'T6', value: 3650000 },
      { label: 'T7', value: 4120000 },
      { label: 'CN', value: 3890000 }
    ];

    const spendingSeries = [
      { label: 'T2', value: 0 },
      { label: 'T3', value: 35000 },
      { label: 'T4', value: 20000 },
      { label: 'T5', value: 0 },
      { label: 'T6', value: 42500 },
      { label: 'T7', value: 30000 },
      { label: 'CN', value: 18000 }
    ];

    const telemetryHistory = {};
    lots.forEach((lot) => {
      const pts = [];
      for (let i = 24; i >= 0; i--) {
        const occCount = lot.bays.filter((b) => b.fusionState === 'OCCUPIED').length;
        const avgDelta = Number((22 + occCount * 2.1 + Math.sin(i * 0.45) * 3.2).toFixed(1));
        const avgDist = Math.round(135 - occCount * 6.5 + Math.cos(i * 0.4) * 8);
        pts.push({ ts: now - i * 2000, deltaB: avgDelta, distCm: avgDist });
      }
      telemetryHistory[lot.id] = pts;
    });

    return {
      version: 1,
      lots,
      users,
      config,
      vouchers,
      blacklistPlates: ['30E-999.99', '29X-404.00'],
      lprLogs,
      sessions,
      transactions,
      feedback,
      alerts,
      auditLogs,
      notices,
      playbooks,
      revenueSeries,
      spendingSeries,
      telemetryHistory,
      currentUserId: null,
      selectedLotId: 'TPK-MYDINH-01',
      selectedBayId: 'A2',
      activePass: null,
      lprStep: 0,
      lastLprResult: {
        lotId: 'TPK-MYDINH-01',
        direction: 'IN',
        plate: '30K-886.99',
        vehicleModel: 'Toyota Camry 2.5Q',
        confidence: 98.7,
        latencyMs: 112,
        bayId: 'A2',
        status: 'VERIFIED',
        barrier: 'OPEN',
        note: 'Sẵn sàng mô phỏng nhận diện biển số & cảm biến kép'
      },
      checklistDone: ['login']
    };
  };
})();
