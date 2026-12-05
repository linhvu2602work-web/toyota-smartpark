'use strict';

const crypto = require('crypto');

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function normalizePlate(plate) {
  return String(plate || '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .trim();
}

function fmtMoneyPlain(n) {
  const num = Math.round(Number(n) || 0);
  return num.toLocaleString('vi-VN') + '₫';
}

function hashPassword(password, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password || ''), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !storedHash.startsWith('scrypt$')) {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3 || !parts[1] || !parts[2]) return false;
  try {
    const expected = Buffer.from(parts[2], 'hex');
    const actual = crypto.scryptSync(String(password || ''), parts[1], 64);
    if (expected.length === 0 || expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch (_) {
    return false;
  }
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, Buffer.alloc(bufA.length));
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(payload, secret, ttlMs) {
  const now = Date.now();
  const body = Object.assign(
    {
      iat: now,
      exp: now + (Number(ttlMs) || SESSION_TTL_MS)
    },
    payload
  );
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', String(secret)).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token, secret) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', String(secret)).update(encoded).digest('base64url');
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload || !payload.uid || Number(payload.exp || 0) <= Date.now()) {
      return null;
    }
    return payload;
  } catch (_) {
    return null;
  }
}

function evaluateBayFusion(bay, config, nowTs) {
  const now = Number(nowTs) || Date.now();
  if (bay.fusionState === 'MAINTENANCE') {
    bay.ledColor = 'gray';
    bay.fusionConfidence = 100;
    return bay;
  }
  if (bay.fusionState === 'RESERVED') {
    if (bay.reservedUntil && now > bay.reservedUntil) {
      bay.fusionState = 'AVAILABLE';
      bay.reservedByUserId = null;
      bay.reservedUntil = null;
      bay.ledColor = 'green';
      bay.fusionConfidence = 99;
    } else {
      bay.ledColor = 'amber';
      bay.fusionConfidence = 97;
      return bay;
    }
  }

  const magHit = Math.abs(Number(bay.magneticDelta) || 0) >= Number(config.magThreshold);
  const ultraHit = Number(bay.ultrasonicCm) <= Number(config.ultraThreshold);

  if (magHit && ultraHit) {
    bay.fusionState = 'OCCUPIED';
    bay.ledColor = 'red';
    bay.fusionConfidence = 99;
  } else if (magHit !== ultraHit) {
    bay.fusionState = 'MISMATCH';
    bay.ledColor = 'orange';
    bay.fusionConfidence = 58;
  } else {
    bay.fusionState = 'AVAILABLE';
    bay.ledColor = 'green';
    bay.fusionConfidence = 99;
  }
  return bay;
}

function getTier(points) {
  const p = Number(points) || 0;
  if (p >= 600) return { name: 'Kim cương', icon: '💎', extraPct: 15, nextAt: 600, pct: 100 };
  if (p >= 300) return { name: 'Vàng', icon: '🥇', extraPct: 10, nextAt: 600, pct: Math.round(((p - 300) / 300) * 100) };
  if (p >= 100) return { name: 'Bạc', icon: '🥈', extraPct: 5, nextAt: 300, pct: Math.round(((p - 100) / 200) * 100) };
  return { name: 'Đồng', icon: '🥉', extraPct: 0, nextAt: 100, pct: Math.round((p / 100) * 100) };
}

function calculateFee(durationMs, user, config, vouchers, voucherCode) {
  const cfg = config || {
    freeMinutes: 15,
    firstHourFee: 20000,
    nextHourFee: 15000,
    toyotaDiscountPct: 15
  };
  const mins = Math.max(1, Math.ceil((Number(durationMs) || 0) / 60000));
  let baseFee = 0;
  if (mins > cfg.freeMinutes) {
    const hours = Math.ceil(mins / 60);
    baseFee = cfg.firstHourFee + Math.max(0, hours - 1) * cfg.nextHourFee;
  }

  const isToyota = Boolean(user && /toyota/i.test(user.vehicleModel || ''));
  const toyotaDiscount = isToyota ? Math.round((baseFee * cfg.toyotaDiscountPct) / 100) : 0;
  const tier = getTier(user ? user.points : 0);
  const tierDiscount = Math.round(((baseFee - toyotaDiscount) * tier.extraPct) / 100);

  let voucherDiscount = 0;
  if (voucherCode && Array.isArray(vouchers)) {
    const normCode = String(voucherCode).toUpperCase().trim();
    const v = vouchers.find((item) => item.active && item.code === normCode);
    if (v) {
      const afterBase = Math.max(0, baseFee - toyotaDiscount - tierDiscount);
      if (v.type === 'fixed') {
        voucherDiscount = Math.min(afterBase, v.amount);
      } else {
        voucherDiscount = Math.min(afterBase, v.maxCap || 999999, Math.round((afterBase * v.amount) / 100));
      }
    }
  }

  const finalFee = Math.max(0, baseFee - toyotaDiscount - tierDiscount - voucherDiscount);
  return { minutes: mins, baseFee, toyotaDiscount, tierDiscount, voucherDiscount, finalFee };
}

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

function createSeedState(nowTs) {
  const now = Number(nowTs) || Date.now();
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
      passwordHash: hashPassword('123456'),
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
      passwordHash: hashPassword('123456'),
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
      passwordHash: hashPassword('admin123'),
      vehicleModel: 'Toyota Crown Crossover',
      plate: '29A-000.01',
      rfid: 'TOY-ADM-0001',
      balance: 1000000,
      points: 0,
      totalVisits: 0,
      totalSpent: 0,
      biometricEnabled: true,
      streakDays: 0,
      lastCheckInDay: null,
      dailyGiftDay: null,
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
      passwordHash: hashPassword('123456'),
      vehicleModel: 'Toyota bZ4X EV',
      plate: '30K-909.68',
      rfid: 'TOY-RF-9096',
      balance: 680000,
      points: 420,
      totalVisits: 26,
      totalSpent: 1120000,
      biometricEnabled: true,
      streakDays: 5,
      lastCheckInDay: null,
      dailyGiftDay: null,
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
      passwordHash: hashPassword('123456'),
      vehicleModel: 'Toyota Fortuner Legender',
      plate: '30K-331.55',
      rfid: 'TOY-RF-3315',
      balance: 540000,
      points: 310,
      totalVisits: 19,
      totalSpent: 840000,
      biometricEnabled: false,
      streakDays: 2,
      lastCheckInDay: null,
      dailyGiftDay: null,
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
    revision: 1,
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
}

function sanitizeUser(user, opts) {
  if (!user || typeof user !== 'object') return null;
  const redact = Boolean(opts && opts.redactPrivate);
  const copy = Object.assign({}, user);
  delete copy.passwordHash;
  delete copy.password;
  if (redact) {
    const phoneStr = String(copy.phone || '');
    copy.phone = phoneStr.length >= 3 ? '***' + phoneStr.slice(-3) : '***';
    copy.email = '';
    copy.balance = 0;
    copy.rfid = 'HIDDEN';
  }
  return copy;
}

function sanitizeStateForClient(state, viewerUser) {
  const clone = JSON.parse(JSON.stringify(state));
  delete clone.currentUserId;
  const isAdmin = Boolean(viewerUser && viewerUser.role === 'admin');
  const viewerId = viewerUser ? viewerUser.id : null;

  clone.users = Array.isArray(clone.users)
    ? clone.users.map((u) => sanitizeUser(u, { redactPrivate: !isAdmin && u.id !== viewerId }))
    : [];

  if (!isAdmin) {
    clone.transactions = Array.isArray(clone.transactions)
      ? clone.transactions.filter((t) => viewerId && t.userId === viewerId)
      : [];
  }
  return clone;
}

function validateTelemetryPayload(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Payload phải là JSON object.' };
  }
  const lotId = String(body.lotId || '').trim();
  const bayId = String(body.bayId || '').trim();
  const magneticDelta = Number(body.magneticDelta);
  const ultrasonicCm = Number(body.ultrasonicCm);
  const hasBattery = body.sensorBattery !== undefined && body.sensorBattery !== null && body.sensorBattery !== '';
  const sensorBattery = hasBattery ? Number(body.sensorBattery) : null;

  if (!lotId || !bayId) {
    return { ok: false, error: 'Thiếu lotId hoặc bayId.' };
  }
  if (!Number.isFinite(magneticDelta) || magneticDelta < -500 || magneticDelta > 500) {
    return { ok: false, error: 'magneticDelta không hợp lệ (khoảng -500 đến 500 µT).' };
  }
  if (!Number.isFinite(ultrasonicCm) || ultrasonicCm < 0 || ultrasonicCm > 1000) {
    return { ok: false, error: 'ultrasonicCm không hợp lệ (khoảng 0 đến 1000 cm).' };
  }
  if (hasBattery && (!Number.isFinite(sensorBattery) || sensorBattery < 0 || sensorBattery > 100)) {
    return { ok: false, error: 'sensorBattery phải nằm trong khoảng 0–100%.' };
  }

  return {
    ok: true,
    data: {
      lotId,
      bayId,
      magneticDelta: Number(magneticDelta.toFixed(1)),
      ultrasonicCm: Math.round(ultrasonicCm),
      sensorBattery: sensorBattery !== null ? Math.round(sensorBattery) : null
    }
  };
}

function validateLprEventPayload(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Payload phải là JSON object.' };
  }
  const lotId = String(body.lotId || 'TPK-MYDINH-01').trim();
  const direction = String(body.direction || 'IN').toUpperCase().trim();
  const plate = normalizePlate(body.plate);
  const bayId = body.bayId ? String(body.bayId).trim() : 'AUTO';
  const voucherCode = body.voucherCode ? String(body.voucherCode).trim().toUpperCase() : '';
  const hasConf = body.confidence !== undefined && body.confidence !== null && body.confidence !== '';
  const confidence = hasConf ? Number(body.confidence) : 98.5;
  const hasLatency = body.latencyMs !== undefined && body.latencyMs !== null && body.latencyMs !== '';
  const latencyMs = hasLatency ? Number(body.latencyMs) : 112;

  if (direction !== 'IN' && direction !== 'OUT') {
    return { ok: false, error: 'direction phải là IN hoặc OUT.' };
  }
  if (!plate || plate.length < 4) {
    return { ok: false, error: 'Biển số xe (plate) không hợp lệ.' };
  }
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 100) {
    return { ok: false, error: 'confidence phải trong khoảng 0–100%.' };
  }
  if (!Number.isFinite(latencyMs) || latencyMs < 1 || latencyMs > 10000) {
    return { ok: false, error: 'latencyMs phải trong khoảng 1–10000 ms.' };
  }

  return {
    ok: true,
    data: {
      lotId,
      direction,
      plate,
      bayId,
      voucherCode,
      confidence: Number(confidence.toFixed(1)),
      latencyMs: Math.round(latencyMs),
      forceLowConf: Boolean(body.forceLowConf),
      forceBlacklist: Boolean(body.forceBlacklist)
    }
  };
}

function appendAudit(state, actor, lotId, action, detail) {
  state.auditLogs.unshift({
    id: 'LOG-' + Math.floor(1000 + Math.random() * 9000),
    ts: Date.now(),
    actor,
    lotId,
    action,
    detail
  });
  if (state.auditLogs.length > 80) state.auditLogs.length = 80;
}

function appendAlert(state, lotId, bayId, severity, title, message) {
  const alert = {
    id: 'ALT-' + Math.floor(1000 + Math.random() * 9000),
    ts: Date.now(),
    lotId,
    bayId,
    severity,
    title,
    message,
    status: 'NEW'
  };
  state.alerts.unshift(alert);
  if (state.alerts.length > 50) state.alerts.length = 50;
  return alert;
}

function applyIoTTelemetry(state, data) {
  const lot = state.lots.find((l) => l.id === data.lotId);
  if (!lot) {
    return { ok: false, statusCode: 404, error: `Không tìm thấy bãi đỗ ${data.lotId}.` };
  }
  const bay = lot.bays.find((b) => b.id === data.bayId);
  if (!bay) {
    return { ok: false, statusCode: 404, error: `Không tìm thấy ô đỗ ${data.bayId} tại ${lot.id}.` };
  }

  const prevState = bay.fusionState;
  bay.magneticDelta = Number(data.magneticDelta.toFixed(1));
  bay.magneticVal = Number((bay.magneticBase + bay.magneticDelta).toFixed(1));
  bay.ultrasonicCm = Math.round(data.ultrasonicCm);
  if (data.sensorBattery !== null && data.sensorBattery !== undefined) {
    bay.sensorBattery = data.sensorBattery;
  }

  evaluateBayFusion(bay, state.config);

  const hist = (state.telemetryHistory[lot.id] = state.telemetryHistory[lot.id] || []);
  const sumDelta = lot.bays.reduce((s, b) => s + (Number(b.magneticDelta) || 0), 0);
  const sumDist = lot.bays.reduce((s, b) => s + (Number(b.ultrasonicCm) || 0), 0);
  hist.push({
    ts: Date.now(),
    deltaB: Number((sumDelta / Math.max(1, lot.bays.length)).toFixed(1)),
    distCm: Math.round(sumDist / Math.max(1, lot.bays.length))
  });
  if (hist.length > 26) hist.shift();

  if (bay.fusionState === 'MISMATCH' && prevState !== 'MISMATCH') {
    appendAlert(
      state,
      lot.id,
      bay.id,
      'WARN',
      `Lệch cảm biến kép từ IoT Gateway tại ô ${bay.id}`,
      `Node ${bay.id} gửi ΔB=${bay.magneticDelta}µT, Siêu âm=${bay.ultrasonicCm}cm -> MISMATCH.`
    );
  }

  appendAudit(
    state,
    'IOT_GATEWAY',
    lot.id,
    'IOT_TELEMETRY',
    `Node ${bay.id}: ΔB=${bay.magneticDelta}µT, d=${bay.ultrasonicCm}cm -> ${bay.fusionState}`
  );
  state.revision = (Number(state.revision) || 1) + 1;

  return {
    ok: true,
    lotId: lot.id,
    bayId: bay.id,
    magneticDelta: bay.magneticDelta,
    ultrasonicCm: bay.ultrasonicCm,
    fusionState: bay.fusionState,
    ledColor: bay.ledColor,
    fusionConfidence: bay.fusionConfidence,
    revision: state.revision
  };
}

function applyLprEvent(state, data) {
  const lot = state.lots.find((l) => l.id === data.lotId);
  if (!lot) {
    return { ok: false, statusCode: 404, error: `Không tìm thấy bãi đỗ ${data.lotId}.` };
  }

  const plate = normalizePlate(data.plate);
  const matchedUser = state.users.find((u) => normalizePlate(u.plate) === plate) || null;
  const vehicleModel = matchedUser ? matchedUser.vehicleModel : 'Xe Toyota (Khách vãng lai)';
  const cam = lot.cameras.find((c) => c.direction === data.direction) || lot.cameras[0];
  const conf = data.forceLowConf ? 74.2 : data.confidence;
  const latencyMs = data.latencyMs;

  cam.lastPlate = plate;
  cam.lastConf = conf;
  cam.latencyMs = latencyMs;

  const isBlacklist = Boolean(data.forceBlacklist) || state.blacklistPlates.includes(plate);
  if (isBlacklist) {
    cam.barrier = 'LOCKED';
    state.lastLprResult = {
      lotId: lot.id,
      cameraId: cam.id,
      direction: data.direction,
      plate,
      vehicleModel,
      confidence: conf,
      latencyMs,
      bayId: '—',
      status: 'BLACKLIST',
      barrier: 'CLOSED',
      note: `CẢNH BÁO: Biển số ${plate} thuộc danh sách chặn an ninh!`
    };
    appendAlert(state, lot.id, cam.id, 'DANGER', `Xe danh sách đen tại ${cam.id}`, `Phát hiện biển số ${plate}. Barrier tự động khóa.`);
    appendAudit(state, 'LPR_API', lot.id, 'BLACKLIST_BLOCK', `Khóa cổng đối với biển số ${plate}`);
    state.revision = (Number(state.revision) || 1) + 1;
    return {
      ok: false,
      statusCode: 403,
      code: 'BLACKLIST',
      error: `Biển số ${plate} nằm trong danh sách đen! Barrier đã khóa.`,
      revision: state.revision
    };
  }

  if (conf < state.config.lprMinConfidence) {
    cam.barrier = 'CLOSED';
    state.lastLprResult = {
      lotId: lot.id,
      cameraId: cam.id,
      direction: data.direction,
      plate,
      vehicleModel,
      confidence: conf,
      latencyMs,
      bayId: '—',
      status: 'LOW_CONF',
      barrier: 'CLOSED',
      note: `Độ tin cậy ${conf}% < ngưỡng ${state.config.lprMinConfidence}%. Cần bật đèn IR hoặc mở thủ công.`
    };
    appendAlert(state, lot.id, cam.id, 'WARN', `Biển số mờ tại ${cam.id}`, `Biển ${plate} chỉ đạt OCR ${conf}% (< ${state.config.lprMinConfidence}%).`);
    appendAudit(state, 'LPR_API', lot.id, 'LPR_LOW_CONF', `Biển số ${plate} mờ (${conf}%) tại ${cam.id}`);
    state.revision = (Number(state.revision) || 1) + 1;
    return {
      ok: false,
      statusCode: 422,
      code: 'LOW_CONF',
      error: `Độ tin cậy OCR chỉ đạt ${conf}% (< ${state.config.lprMinConfidence}%).`,
      revision: state.revision
    };
  }

  if (data.direction === 'IN') {
    const existingActive = state.sessions.find((s) => s.status === 'ACTIVE' && normalizePlate(s.plate) === plate);
    if (existingActive) {
      return {
        ok: false,
        statusCode: 409,
        code: 'ALREADY_IN',
        error: `Xe ${plate} đang có phiên đỗ hoạt động tại ô ${existingActive.bayId}.`
      };
    }

    let targetBay = null;
    if (data.bayId && data.bayId !== 'AUTO') {
      const candidate = lot.bays.find((b) => b.id === data.bayId);
      if (
        candidate &&
        (candidate.fusionState === 'AVAILABLE' ||
          (candidate.fusionState === 'RESERVED' && matchedUser && candidate.reservedByUserId === matchedUser.id))
      ) {
        targetBay = candidate;
      }
    }
    if (!targetBay && matchedUser) {
      targetBay = lot.bays.find((b) => b.fusionState === 'RESERVED' && b.reservedByUserId === matchedUser.id);
    }
    if (!targetBay) {
      targetBay = lot.bays.find((b) => b.fusionState === 'AVAILABLE');
    }
    if (!targetBay) {
      return { ok: false, statusCode: 409, code: 'LOT_FULL', error: `${lot.name} hiện đã hết chỗ trống.` };
    }

    const now = Date.now();
    targetBay.fusionState = 'OCCUPIED';
    targetBay.plate = plate;
    targetBay.vehicleModel = vehicleModel;
    targetBay.carColor = /camry/i.test(vehicleModel) ? '#EB0A1E' : /hybrid|bz4x/i.test(vehicleModel) ? '#06B6D4' : '#94A3B8';
    targetBay.occupiedSince = now;
    targetBay.reservedByUserId = null;
    targetBay.reservedUntil = null;
    targetBay.magneticDelta = 39.2;
    targetBay.magneticVal = Number((targetBay.magneticBase + 39.2).toFixed(1));
    targetBay.ultrasonicCm = 58;
    targetBay.ledColor = 'red';
    targetBay.fusionConfidence = 99;

    cam.barrier = 'OPEN';
    state.sessions.unshift({
      id: 'SES-' + Math.floor(2100 + Math.random() * 7000),
      userId: matchedUser ? matchedUser.id : 'guest',
      plate,
      vehicleModel,
      lotId: lot.id,
      bayId: targetBay.id,
      checkInTs: now,
      checkOutTs: null,
      fee: 0,
      lprConfIn: conf,
      lprConfOut: null,
      status: 'ACTIVE',
      voucherCode: data.voucherCode || ''
    });

    state.lprLogs.unshift({
      id: 'LPR-' + Math.floor(9100 + Math.random() * 900),
      ts: now,
      lotId: lot.id,
      cameraId: cam.id,
      direction: 'IN',
      plate,
      vehicleModel,
      confidence: conf,
      latencyMs,
      bayId: targetBay.id,
      status: 'VERIFIED',
      fee: 0,
      note: `API LPR cấp ô ${targetBay.id} · Cảm biến kép xác nhận`
    });

    state.lastLprResult = {
      lotId: lot.id,
      cameraId: cam.id,
      direction: 'IN',
      plate,
      vehicleModel,
      confidence: conf,
      latencyMs,
      bayId: targetBay.id,
      status: 'VERIFIED',
      barrier: 'OPEN',
      note: `Đã mở Barrier vào · Chỉ dẫn tới ô ${targetBay.id} (Zone ${targetBay.zone})`
    };

    appendAudit(state, 'LPR_API', lot.id, 'LPR_GATE_IN', `${cam.id} cho xe ${plate} vào ô ${targetBay.id} (${conf}%)`);
    state.revision = (Number(state.revision) || 1) + 1;

    return {
      ok: true,
      direction: 'IN',
      lotId: lot.id,
      bayId: targetBay.id,
      plate,
      confidence: conf,
      barrier: 'OPEN',
      revision: state.revision
    };
  }

  // OUT
  const activeSession = state.sessions.find((s) => s.status === 'ACTIVE' && normalizePlate(s.plate) === plate) || null;
  let bay = null;
  if (activeSession) {
    const foundLot = state.lots.find((l) => l.id === activeSession.lotId);
    bay = foundLot ? foundLot.bays.find((b) => b.id === activeSession.bayId) : null;
  } else {
    state.lots.some((l) => {
      const b = l.bays.find((x) => x.fusionState === 'OCCUPIED' && normalizePlate(x.plate) === plate);
      if (b) {
        bay = b;
        return true;
      }
      return false;
    });
  }

  const now = Date.now();
  const startTs = activeSession ? activeSession.checkInTs : (bay && bay.occupiedSince) || (now - 48 * 60000);
  const feeBreakdown = calculateFee(
    now - startTs,
    matchedUser,
    state.config,
    state.vouchers,
    data.voucherCode || (activeSession && activeSession.voucherCode)
  );

  if (matchedUser) {
    if (matchedUser.balance < feeBreakdown.finalFee) {
      return {
        ok: false,
        statusCode: 402,
        code: 'INSUFFICIENT_BALANCE',
        error: `Số dư Ví Toyota Pay (${fmtMoneyPlain(matchedUser.balance)}) không đủ thanh toán ${fmtMoneyPlain(feeBreakdown.finalFee)}.`,
        feeBreakdown
      };
    }
    matchedUser.balance -= feeBreakdown.finalFee;
    matchedUser.totalVisits += 1;
    matchedUser.totalSpent += feeBreakdown.finalFee;
    matchedUser.points += 15;
    state.transactions.unshift({
      id: 'TX-' + Math.floor(1000 + Math.random() * 9000),
      userId: matchedUser.id,
      ts: now,
      type: 'PARKING',
      method: 'Toyota Pay · LPR',
      title: `Phí đỗ xe ${lot.shortName} · ${feeBreakdown.minutes} phút`,
      amount: -feeBreakdown.finalFee,
      status: 'SUCCESS'
    });
  }

  const revLast = state.revenueSeries[state.revenueSeries.length - 1];
  if (revLast) revLast.value += feeBreakdown.finalFee;

  if (bay) {
    bay.fusionState = 'AVAILABLE';
    bay.plate = '';
    bay.vehicleModel = '';
    bay.occupiedSince = null;
    bay.magneticDelta = 0.5;
    bay.magneticVal = Number((bay.magneticBase + 0.5).toFixed(1));
    bay.ultrasonicCm = 223;
    bay.ledColor = 'green';
    bay.fusionConfidence = 99;
  }

  if (activeSession) {
    activeSession.checkOutTs = now;
    activeSession.fee = feeBreakdown.finalFee;
    activeSession.lprConfOut = conf;
    activeSession.status = 'COMPLETED';
  } else {
    state.sessions.unshift({
      id: 'SES-' + Math.floor(2100 + Math.random() * 7000),
      userId: matchedUser ? matchedUser.id : 'guest',
      plate,
      vehicleModel,
      lotId: lot.id,
      bayId: bay ? bay.id : 'A1',
      checkInTs: startTs,
      checkOutTs: now,
      fee: feeBreakdown.finalFee,
      lprConfIn: 98.0,
      lprConfOut: conf,
      status: 'COMPLETED',
      voucherCode: data.voucherCode || ''
    });
  }

  cam.barrier = 'OPEN';
  state.lprLogs.unshift({
    id: 'LPR-' + Math.floor(9100 + Math.random() * 900),
    ts: now,
    lotId: lot.id,
    cameraId: cam.id,
    direction: 'OUT',
    plate,
    vehicleModel,
    confidence: conf,
    latencyMs,
    bayId: bay ? bay.id : '—',
    status: 'PAID',
    fee: feeBreakdown.finalFee,
    note: `Thanh toán tự động ${fmtMoneyPlain(feeBreakdown.finalFee)} · +15 điểm Toyota Club`
  });

  state.lastLprResult = {
    lotId: lot.id,
    cameraId: cam.id,
    direction: 'OUT',
    plate,
    vehicleModel,
    confidence: conf,
    latencyMs,
    bayId: bay ? bay.id : '—',
    status: 'PAID',
    barrier: 'OPEN',
    feeBreakdown,
    note: `Đã trừ ${fmtMoneyPlain(feeBreakdown.finalFee)} · Mở Barrier ra thành công`
  };

  appendAudit(state, 'PAYMENT_CORE', lot.id, 'LPR_GATE_OUT', `Xe ${plate} ra cổng ${cam.id} · Thu ${fmtMoneyPlain(feeBreakdown.finalFee)}`);
  state.revision = (Number(state.revision) || 1) + 1;

  return {
    ok: true,
    direction: 'OUT',
    lotId: lot.id,
    bayId: bay ? bay.id : '—',
    plate,
    confidence: conf,
    feeBreakdown,
    barrier: 'OPEN',
    revision: state.revision
  };
}

function mergeClientStateSync(serverState, incomingState, sessionUser) {
  if (!incomingState || typeof incomingState !== 'object') return serverState;
  const isAdmin = Boolean(sessionUser && sessionUser.role === 'admin');
  const sharedArrayKeys = ['lots', 'sessions', 'lprLogs', 'alerts', 'auditLogs', 'notices', 'revenueSeries', 'feedback'];
  sharedArrayKeys.forEach((key) => {
    if (Array.isArray(incomingState[key])) {
      serverState[key] = incomingState[key];
    }
  });
  if (incomingState.telemetryHistory && typeof incomingState.telemetryHistory === 'object') {
    serverState.telemetryHistory = incomingState.telemetryHistory;
  }
  if (incomingState.lastLprResult && typeof incomingState.lastLprResult === 'object') {
    serverState.lastLprResult = incomingState.lastLprResult;
  }
  if (typeof incomingState.lprStep === 'number') {
    serverState.lprStep = incomingState.lprStep;
  }

  if (isAdmin) {
    if (incomingState.config && typeof incomingState.config === 'object') {
      serverState.config = Object.assign({}, serverState.config, incomingState.config);
    }
    if (Array.isArray(incomingState.vouchers)) serverState.vouchers = incomingState.vouchers;
    if (Array.isArray(incomingState.blacklistPlates)) serverState.blacklistPlates = incomingState.blacklistPlates;
    if (Array.isArray(incomingState.playbooks)) serverState.playbooks = incomingState.playbooks;
    if (Array.isArray(incomingState.transactions)) serverState.transactions = incomingState.transactions;

    if (Array.isArray(incomingState.users)) {
      const existingById = new Map(serverState.users.map((u) => [u.id, u]));
      serverState.users = incomingState.users.map((inc) => {
        const existing = existingById.get(inc.id);
        const merged = Object.assign({}, existing || {}, inc);
        delete merged.password;
        if (existing) {
          merged.role = existing.role;
          merged.passwordHash = existing.passwordHash;
        } else if (!merged.passwordHash) {
          merged.passwordHash = hashPassword(crypto.randomBytes(12).toString('hex'));
        }
        return merged;
      });
    }
  } else if (sessionUser) {
    if (Array.isArray(incomingState.users)) {
      const incSelf = incomingState.users.find((u) => u && u.id === sessionUser.id);
      const srvIdx = serverState.users.findIndex((u) => u.id === sessionUser.id);
      if (incSelf && srvIdx >= 0) {
        const srvSelf = serverState.users[srvIdx];
        const safeFields = [
          'name',
          'phone',
          'email',
          'plate',
          'vehicleModel',
          'balance',
          'points',
          'totalVisits',
          'totalSpent',
          'biometricEnabled',
          'streakDays',
          'lastCheckInDay',
          'dailyGiftDay',
          'referralRedeemed',
          'feedbackRated'
        ];
        safeFields.forEach((field) => {
          if (incSelf[field] !== undefined) {
            srvSelf[field] = incSelf[field];
          }
        });
      }
    }
    if (Array.isArray(incomingState.transactions)) {
      const otherTx = serverState.transactions.filter((t) => t.userId !== sessionUser.id);
      const selfTx = incomingState.transactions.filter((t) => t && t.userId === sessionUser.id);
      serverState.transactions = selfTx.concat(otherTx).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    }
  }

  serverState.revision = (Number(serverState.revision) || 1) + 1;
  return serverState;
}

module.exports = {
  SESSION_TTL_MS,
  normalizePlate,
  hashPassword,
  verifyPassword,
  safeEqual,
  signSessionToken,
  verifySessionToken,
  evaluateBayFusion,
  getTier,
  calculateFee,
  createSeedState,
  sanitizeUser,
  sanitizeStateForClient,
  validateTelemetryPayload,
  validateLprEventPayload,
  applyIoTTelemetry,
  applyLprEvent,
  mergeClientStateSync
};
