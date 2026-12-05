(function () {
  'use strict';
  const TPK = (window.TPK = window.TPK || {});

  const STORAGE_KEY = 'toyota_smartpark_v1';
  const THEME_KEY = 'toyota_smartpark_theme';
  const CLIENT_ID = 'cli-' + Math.random().toString(36).slice(2, 10);

  let state = null;
  let tickTimer = null;
  let simTickCount = 0;
  let syncDebounceTimer = null;
  let sseInstance = null;

  const ui = {
    theme: 'dark',
    mobilePreview: false,
    drawerOpen: false,
    authMode: 'password',
    authReviewIdx: 0,
    heroSlideIdx: 0,
    otpSentPhone: '',
    guideTab: 'customer',
    alertFilter: 'ALL',
    savingsKmPerDay: 25,
    connectionMode: 'IoT Engine',
    serverBacked: false,
    authenticated: false,
    lastRevision: 0,
    lprPreviewPhoto: null,
    lastIoTResponse: null,
    lprBusy: false,
    checklistSteps: [
      { id: 'login', title: 'Đăng nhập Toyota SmartPark', desc: 'Truy cập bằng tài khoản Demo hoặc khách mới', route: 'home' },
      { id: 'lots', title: 'Xem sơ đồ bãi & Cảm biến kép', desc: 'Kiểm tra từ trường ΔB và siêu âm 24 ô đỗ', route: 'lots' },
      { id: 'lpr', title: 'Mô phỏng cổng AI LPR & Vé QR', desc: 'Quét biển số xe ra/vào và mở Barrier tự động', route: 'lpr' },
      { id: 'wallet', title: 'Quản lý Ví Toyota Pay', desc: 'Nạp tiền hoặc kiểm tra hóa đơn tự động', route: 'wallet' },
      { id: 'rewards', title: 'Khám phá Toyota Club & Ưu đãi', desc: 'Điểm danh, mở quà và tính tiết kiệm đỗ xe', route: 'rewards' }
    ]
  };

  function loadState() {
    try {
      const savedTheme = localStorage.getItem(THEME_KEY);
      if (savedTheme === 'light' || savedTheme === 'dark') {
        ui.theme = savedTheme;
      }
      document.documentElement.setAttribute('data-theme', ui.theme);

      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 1 && Array.isArray(parsed.lots) && Array.isArray(parsed.users)) {
          state = parsed;
          return;
        }
      }
    } catch (_) {}
    state = TPK.createSeedData();
    saveState({ localOnly: true });
  }

  function scheduleRemoteSync() {
    if (window.location.protocol === 'file:' || !ui.serverBacked || !ui.authenticated) return;
    if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(() => {
      syncDebounceTimer = null;
      syncRemoteState();
    }, 300);
  }

  function saveState(opts) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
    if (!(opts && opts.localOnly)) {
      scheduleRemoteSync();
    }
  }

  function notifyListeners(kind) {
    if (TPK.App && typeof TPK.App.onEngineEvent === 'function') {
      TPK.App.onEngineEvent(kind);
    }
  }

  function addAudit(actor, lotId, action, detail) {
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

  function addAlert(lotId, bayId, severity, title, message) {
    const item = {
      id: 'ALT-' + Math.floor(1000 + Math.random() * 9000),
      ts: Date.now(),
      lotId,
      bayId,
      severity,
      title,
      message,
      status: 'NEW'
    };
    state.alerts.unshift(item);
    if (state.alerts.length > 50) state.alerts.length = 50;
    if (severity === 'DANGER' || severity === 'WARN') {
      playSirenBeep(severity === 'DANGER' ? 2 : 1);
    }
    return item;
  }

  function playSirenBeep(pulses) {
    if (!state || !state.config || !state.config.sirenEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const count = pulses || 1;
      for (let i = 0; i < count; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(i % 2 === 0 ? 780 : 620, ctx.currentTime + i * 0.22);
        gain.gain.setValueAtTime(0.06, ctx.currentTime + i * 0.22);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.22 + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.22);
        osc.stop(ctx.currentTime + i * 0.22 + 0.2);
      }
    } catch (_) {}
  }

  function evaluateBayFusion(bay) {
    if (bay.fusionState === 'MAINTENANCE') {
      bay.ledColor = 'gray';
      bay.fusionConfidence = 100;
      return;
    }
    if (bay.fusionState === 'RESERVED') {
      if (bay.reservedUntil && Date.now() > bay.reservedUntil) {
        bay.fusionState = 'AVAILABLE';
        bay.reservedByUserId = null;
        bay.reservedUntil = null;
        bay.ledColor = 'green';
        bay.fusionConfidence = 99;
      } else {
        bay.ledColor = 'amber';
        bay.fusionConfidence = 97;
        return;
      }
    }
    const cfg = state.config;
    const magHit = Math.abs(bay.magneticDelta) >= cfg.magThreshold;
    const ultraHit = bay.ultrasonicCm <= cfg.ultraThreshold;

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
  }

  function tickSensors() {
    simTickCount += 1;
    const now = Date.now();
    state.lots.forEach((lot) => {
      if (lot.status === 'OFFLINE') return;
      let sumDelta = 0;
      let sumDist = 0;

      lot.bays.forEach((bay) => {
        if (bay.fusionState === 'OCCUPIED') {
          const jitterMag = (Math.random() - 0.5) * 0.7;
          const jitterDist = Math.round((Math.random() - 0.5) * 2);
          bay.magneticDelta = Number(Math.max(30, Math.min(55, bay.magneticDelta + jitterMag)).toFixed(1));
          bay.ultrasonicCm = Math.max(44, Math.min(78, bay.ultrasonicCm + jitterDist));
        } else if (bay.fusionState === 'AVAILABLE' || bay.fusionState === 'RESERVED') {
          const jitterMag = (Math.random() - 0.5) * 0.4;
          const jitterDist = Math.round((Math.random() - 0.5) * 2);
          bay.magneticDelta = Number(Math.max(0.1, Math.min(3.5, bay.magneticDelta + jitterMag)).toFixed(1));
          bay.ultrasonicCm = Math.max(214, Math.min(229, bay.ultrasonicCm + jitterDist));
        }
        bay.magneticVal = Number((bay.magneticBase + bay.magneticDelta).toFixed(1));
        evaluateBayFusion(bay);
        sumDelta += bay.magneticDelta;
        sumDist += bay.ultrasonicCm;
      });

      if (simTickCount % 2 === 0) {
        const hist = (state.telemetryHistory[lot.id] = state.telemetryHistory[lot.id] || []);
        hist.push({
          ts: now,
          deltaB: Number((sumDelta / Math.max(1, lot.bays.length)).toFixed(1)),
          distCm: Math.round(sumDist / Math.max(1, lot.bays.length))
        });
        if (hist.length > 26) hist.shift();
      }
    });

    if (simTickCount % 10 === 0) {
      saveState({ localOnly: true });
    }
    if (TPK.App && typeof TPK.App.patchLiveElements === 'function') {
      TPK.App.patchLiveElements();
    }
  }

  function applyRemoteSnapshot(remoteData) {
    if (!remoteData || !remoteData.state) return false;
    const remote = remoteData.state;
    const prevUserId = state ? state.currentUserId : null;
    const prevLot = state ? state.selectedLotId : null;
    const prevBay = state ? state.selectedBayId : null;
    const prevPass = state ? state.activePass : null;
    const prevSpending = state ? state.spendingSeries : null;
    const prevChecklist = state ? state.checklistDone : ['login'];

    const copyKeys = [
      'lots',
      'users',
      'config',
      'vouchers',
      'blacklistPlates',
      'lprLogs',
      'sessions',
      'transactions',
      'feedback',
      'alerts',
      'auditLogs',
      'notices',
      'playbooks',
      'revenueSeries',
      'telemetryHistory',
      'lastLprResult',
      'lprStep',
      'revision'
    ];
    copyKeys.forEach((k) => {
      if (remote[k] !== undefined) state[k] = remote[k];
    });
    state.currentUserId = prevUserId && state.users.some((u) => u.id === prevUserId) ? prevUserId : null;
    if (prevLot && state.lots.some((l) => l.id === prevLot)) state.selectedLotId = prevLot;
    if (prevBay) state.selectedBayId = prevBay;
    if (prevPass) state.activePass = prevPass;
    if (prevSpending) state.spendingSeries = prevSpending;
    state.checklistDone = Array.isArray(prevChecklist) ? prevChecklist : ['login'];

    ui.lastRevision = Number(remoteData.revision || remote.revision || ui.lastRevision || 1);
    saveState({ localOnly: true });
    return true;
  }

  async function pullRemoteState() {
    if (window.location.protocol === 'file:' || !ui.serverBacked) return false;
    try {
      const res = await fetch('/api/state', { cache: 'no-store', credentials: 'same-origin' });
      if (!res.ok) return false;
      const data = await res.json();
      if (data && data.ok && data.state) {
        return applyRemoteSnapshot(data);
      }
    } catch (_) {}
    return false;
  }

  function connectSseStream() {
    if (sseInstance) {
      try {
        sseInstance.close();
      } catch (_) {}
    }
    try {
      const es = new EventSource('/api/stream');
      sseInstance = es;
      es.addEventListener('connected', () => {
        ui.connectionMode = 'SSE Live';
        notifyListeners('connection');
      });
      es.addEventListener('state_sync', (ev) => {
        try {
          const payload = JSON.parse(ev.data || '{}');
          if (payload.sourceClientId === CLIENT_ID) return;
          if (payload.revision && Number(payload.revision) === ui.lastRevision) return;
        } catch (_) {}
        pullRemoteState().then((ok) => {
          if (ok) notifyListeners('sync');
        });
      });
      es.onerror = () => {
        ui.connectionMode = 'IoT Engine';
        notifyListeners('connection');
      };
    } catch (_) {}
  }

  async function probeBackend() {
    if (window.location.protocol === 'file:') {
      ui.serverBacked = false;
      ui.connectionMode = 'IoT Engine';
      return;
    }
    try {
      const healthRes = await fetch('/api/health', { cache: 'no-store', credentials: 'same-origin' });
      const data = healthRes.ok ? await healthRes.json() : null;
      if (!data || !data.ok || data.mode !== 'node-sse') {
        ui.serverBacked = false;
        ui.connectionMode = 'IoT Engine';
        return;
      }

      ui.serverBacked = true;
      ui.connectionMode = 'SSE Live';

      const prevUserId = state.currentUserId;
      try {
        const meRes = await fetch('/api/auth/me', { cache: 'no-store', credentials: 'same-origin' });
        if (meRes.ok) {
          const meData = await meRes.json();
          if (meData && meData.ok) {
            if (meData.authenticated && meData.user) {
              ui.authenticated = true;
              state.currentUserId = meData.user.id;
            } else {
              ui.authenticated = false;
              state.currentUserId = null;
            }
          }
        }
      } catch (_) {}

      await pullRemoteState();
      connectSseStream();
      notifyListeners(prevUserId !== state.currentUserId ? 'auth' : 'sync');
    } catch (_) {
      ui.serverBacked = false;
      ui.connectionMode = 'IoT Engine';
    }
  }

  function syncRemoteState() {
    if (syncDebounceTimer) {
      clearTimeout(syncDebounceTimer);
      syncDebounceTimer = null;
    }
    if (window.location.protocol === 'file:' || !ui.serverBacked || !ui.authenticated) return;
    try {
      fetch('/api/state/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ clientId: CLIENT_ID, state })
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && data.ok && data.revision) {
            ui.lastRevision = Number(data.revision);
          }
        })
        .catch(() => {});
    } catch (_) {}
  }

  function getCurrentUser() {
    if (!state.currentUserId) return null;
    return state.users.find((u) => u.id === state.currentUserId) || null;
  }

  function getTier(points) {
    const p = Number(points) || 0;
    if (p >= 600) return { name: 'Kim cương', icon: '💎', extraPct: 15, nextAt: 600, pct: 100 };
    if (p >= 300) return { name: 'Vàng', icon: '🥇', extraPct: 10, nextAt: 600, pct: Math.round(((p - 300) / 300) * 100) };
    if (p >= 100) return { name: 'Bạc', icon: '🥈', extraPct: 5, nextAt: 300, pct: Math.round(((p - 100) / 200) * 100) };
    return { name: 'Đồng', icon: '🥉', extraPct: 0, nextAt: 100, pct: Math.round((p / 100) * 100) };
  }

  function calculateFee(durationMs, user, voucherCode) {
    const cfg = state.config;
    const mins = Math.max(1, Math.ceil((durationMs || 0) / 60000));
    let baseFee = 0;
    if (mins > cfg.freeMinutes) {
      const hours = Math.ceil(mins / 60);
      baseFee = cfg.firstHourFee + Math.max(0, hours - 1) * cfg.nextHourFee;
    }
    const isToyota = user && /toyota/i.test(user.vehicleModel || '');
    const toyotaDiscount = isToyota ? Math.round((baseFee * cfg.toyotaDiscountPct) / 100) : 0;
    const tier = getTier(user ? user.points : 0);
    const tierDiscount = Math.round(((baseFee - toyotaDiscount) * tier.extraPct) / 100);

    let voucherDiscount = 0;
    if (voucherCode) {
      const v = state.vouchers.find((item) => item.active && item.code === String(voucherCode).toUpperCase().trim());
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

  function getActiveSessionForUser(user) {
    if (!user) return null;
    const plate = TPK.normalizePlate(user.plate);
    return state.sessions.find((s) => s.status === 'ACTIVE' && (s.userId === user.id || TPK.normalizePlate(s.plate) === plate)) || null;
  }

  function getBayById(lotId, bayId) {
    const lot = state.lots.find((l) => l.id === lotId);
    if (!lot) return { lot: null, bay: null };
    const bay = lot.bays.find((b) => b.id === bayId) || null;
    return { lot, bay };
  }

  function markChecklist(id) {
    if (!state.checklistDone.includes(id)) {
      state.checklistDone.push(id);
      saveState();
    }
  }

  function loginWithPassword(identifier, password) {
    const idClean = String(identifier || '').trim().toLowerCase();
    const user = state.users.find(
      (u) => u.phone.toLowerCase() === idClean || u.email.toLowerCase() === idClean
    );
    if (!user) return { ok: false, error: 'Không tìm thấy tài khoản với số điện thoại hoặc Gmail này.' };
    if (user.password !== String(password || '')) {
      return { ok: false, error: 'Mật khẩu chưa chính xác. Thử dùng tài khoản Demo bên dưới.' };
    }
    state.currentUserId = user.id;
    markChecklist('login');
    saveState();
    return { ok: true, user };
  }

  function sendOtp(phone) {
    const clean = String(phone || '').replace(/\s+/g, '');
    const user = state.users.find((u) => u.phone === clean);
    if (!user) return { ok: false, error: 'Số điện thoại chưa đăng ký trong hệ thống Toyota SmartPark.' };
    ui.otpSentPhone = clean;
    return { ok: true, otpHint: '246810' };
  }

  function loginWithOtp(phone, otp) {
    const clean = String(phone || '').replace(/\s+/g, '');
    const user = state.users.find((u) => u.phone === clean);
    if (!user) return { ok: false, error: 'Số điện thoại không hợp lệ.' };
    if (String(otp || '').trim() !== '246810') {
      return { ok: false, error: 'Mã OTP chưa đúng (OTP demo là 246810).' };
    }
    state.currentUserId = user.id;
    markChecklist('login');
    saveState();
    return { ok: true, user };
  }

  function registerAccount(payload) {
    const name = String(payload.name || '').trim();
    const phone = String(payload.phone || '').replace(/\s+/g, '');
    const plate = TPK.normalizePlate(payload.plate);
    const vehicleModel = String(payload.vehicleModel || 'Toyota Vios 1.5G').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    const password = String(payload.password || '');

    if (!name || !phone || !plate || !email || password.length < 6) {
      return { ok: false, error: 'Vui lòng điền đầy đủ thông tin và mật khẩu tối thiểu 6 ký tự.' };
    }
    if (state.users.some((u) => u.phone === phone || u.email.toLowerCase() === email)) {
      return { ok: false, error: 'Số điện thoại hoặc Gmail đã tồn tại.' };
    }
    const newUser = {
      id: 'u-' + Date.now(),
      role: 'customer',
      name,
      phone,
      email,
      password,
      vehicleModel,
      plate,
      rfid: 'TOY-RF-' + Math.floor(1000 + Math.random() * 9000),
      balance: 50000,
      points: 50,
      totalVisits: 0,
      totalSpent: 0,
      biometricEnabled: false,
      streakDays: 0,
      lastCheckInDay: null,
      dailyGiftDay: null,
      referralCode: 'TOYOTA-' + Math.floor(1000 + Math.random() * 9000),
      referralRedeemed: false,
      feedbackRated: false
    };
    state.users.push(newUser);
    state.currentUserId = newUser.id;
    state.transactions.unshift({
      id: 'TX-' + Math.floor(1000 + Math.random() * 9000),
      userId: newUser.id,
      ts: Date.now(),
      type: 'BONUS',
      method: 'Toyota Welcome',
      title: 'Quà chào mừng thành viên mới Toyota SmartPark',
      amount: 50000,
      status: 'SUCCESS'
    });
    markChecklist('login');
    saveState();
    return { ok: true, user: newUser };
  }

  function startGuestTrial() {
    const num = Math.floor(100 + Math.random() * 899);
    const guest = {
      id: 'u-guest-' + Date.now(),
      role: 'customer',
      name: `Khách Toyota #${num}`,
      phone: `0990000${num}`,
      email: `guest${num}@toyota-demo.vn`,
      password: 'guest',
      vehicleModel: 'Toyota Corolla Altis 1.8HEV',
      plate: `30K-${num}.88`,
      rfid: `TOY-GST-${num}`,
      balance: 150000,
      points: 60,
      totalVisits: 0,
      totalSpent: 0,
      biometricEnabled: false,
      streakDays: 0,
      lastCheckInDay: null,
      dailyGiftDay: null,
      referralCode: `TOYOTA-G${num}`,
      referralRedeemed: false,
      feedbackRated: false
    };
    state.users.push(guest);
    state.currentUserId = guest.id;
    markChecklist('login');
    saveState();
    return { ok: true, user: guest };
  }

  async function loginWithPasswordAsync(identifier, password) {
    if (!ui.serverBacked) {
      return loginWithPassword(identifier, password);
    }
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ identifier, password })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return { ok: false, error: (data && data.error) || 'Đăng nhập thất bại.' };
      }
      ui.authenticated = true;
      await pullRemoteState();
      state.currentUserId = data.user.id;
      if (!state.checklistDone.includes('login')) state.checklistDone.push('login');
      saveState({ localOnly: true });
      return { ok: true, user: getCurrentUser() || data.user };
    } catch (err) {
      return { ok: false, error: 'Lỗi kết nối máy chủ xác thực: ' + err.message };
    }
  }

  async function registerAccountAsync(payload) {
    if (!ui.serverBacked) {
      return registerAccount(payload);
    }
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(Object.assign({}, payload, { clientId: CLIENT_ID }))
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return { ok: false, error: (data && data.error) || 'Đăng ký thất bại.' };
      }
      ui.authenticated = true;
      await pullRemoteState();
      state.currentUserId = data.user.id;
      if (!state.checklistDone.includes('login')) state.checklistDone.push('login');
      saveState({ localOnly: true });
      return { ok: true, user: getCurrentUser() || data.user };
    } catch (err) {
      return { ok: false, error: 'Lỗi kết nối máy chủ đăng ký: ' + err.message };
    }
  }

  function logout() {
    state.currentUserId = null;
    ui.authenticated = false;
    saveState({ localOnly: true });
  }

  async function logoutAsync() {
    logout();
    if (ui.serverBacked) {
      try {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      } catch (_) {}
    }
  }

  function setLprPreviewPhoto(dataUrl) {
    ui.lprPreviewPhoto = dataUrl || null;
  }

  function clearLprPreviewPhoto() {
    ui.lprPreviewPhoto = null;
  }

  async function sendIoTTelemetry(payload) {
    const lotId = String((payload && payload.lotId) || state.selectedLotId || 'TPK-MYDINH-01').trim();
    const bayId = String((payload && payload.bayId) || 'A3').trim();
    const magneticDelta = Number(payload && payload.magneticDelta);
    const ultrasonicCm = Number(payload && payload.ultrasonicCm);
    const hasBat = payload && payload.sensorBattery !== undefined && payload.sensorBattery !== null && payload.sensorBattery !== '';
    const sensorBattery = hasBat ? Number(payload.sensorBattery) : 95;

    if (!Number.isFinite(magneticDelta) || !Number.isFinite(ultrasonicCm)) {
      return { ok: false, status: 400, error: 'Vui lòng nhập giá trị ΔB (µT) và Siêu âm (cm) hợp lệ.' };
    }

    if (ui.serverBacked) {
      try {
        const res = await fetch('/api/iot/telemetry', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': 'TPK-IOT-DEMO-2026'
          },
          credentials: 'same-origin',
          body: JSON.stringify({
            lotId,
            bayId,
            magneticDelta,
            ultrasonicCm,
            sensorBattery,
            clientId: CLIENT_ID
          })
        });
        const body = await res.json();
        ui.lastIoTResponse = { status: res.status, ts: Date.now(), body };
        if (res.ok && body && body.ok) {
          await pullRemoteState();
        }
        return { ok: Boolean(res.ok && body && body.ok), status: res.status, body, error: body && body.error };
      } catch (err) {
        const body = { ok: false, error: err.message };
        ui.lastIoTResponse = { status: 0, ts: Date.now(), body };
        return { ok: false, status: 0, body, error: err.message };
      }
    }

    const { lot, bay } = getBayById(lotId, bayId);
    if (!lot || !bay) {
      const body = { ok: false, error: `Không tìm thấy ô ${bayId} tại ${lotId}.` };
      ui.lastIoTResponse = { status: 404, ts: Date.now(), body };
      return { ok: false, status: 404, body, error: body.error };
    }

    const prevState = bay.fusionState;
    bay.magneticDelta = Number(magneticDelta.toFixed(1));
    bay.magneticVal = Number((bay.magneticBase + bay.magneticDelta).toFixed(1));
    bay.ultrasonicCm = Math.round(ultrasonicCm);
    bay.sensorBattery = Math.round(sensorBattery);
    evaluateBayFusion(bay);
    if (bay.fusionState === 'MISMATCH' && prevState !== 'MISMATCH') {
      addAlert(
        lot.id,
        bay.id,
        'WARN',
        `Lệch cảm biến kép từ IoT Gateway tại ô ${bay.id}`,
        `Node ${bay.id} gửi ΔB=${bay.magneticDelta}µT, Siêu âm=${bay.ultrasonicCm}cm -> MISMATCH.`
      );
    }
    addAudit('IOT_GATEWAY', lot.id, 'IOT_TELEMETRY', `Node ${bay.id}: ΔB=${bay.magneticDelta}µT, d=${bay.ultrasonicCm}cm -> ${bay.fusionState}`);
    saveState({ localOnly: true });

    const body = {
      ok: true,
      mode: 'local-powershell-fallback',
      lotId: lot.id,
      bayId: bay.id,
      magneticDelta: bay.magneticDelta,
      ultrasonicCm: bay.ultrasonicCm,
      fusionState: bay.fusionState,
      ledColor: bay.ledColor,
      fusionConfidence: bay.fusionConfidence
    };
    ui.lastIoTResponse = { status: 200, ts: Date.now(), body };
    return { ok: true, status: 200, body };
  }

  function updateProfile(data) {
    const user = getCurrentUser();
    if (!user) return { ok: false, error: 'Chưa đăng nhập.' };
    user.name = String(data.name || user.name).trim();
    user.phone = String(data.phone || user.phone).trim();
    user.plate = TPK.normalizePlate(data.plate || user.plate);
    user.vehicleModel = String(data.vehicleModel || user.vehicleModel).trim();
    user.email = String(data.email || user.email).trim();
    saveState();
    return { ok: true };
  }

  function reserveBay(lotId, bayId) {
    const user = getCurrentUser();
    if (!user) return { ok: false, error: 'Vui lòng đăng nhập.' };
    const { lot, bay } = getBayById(lotId, bayId);
    if (!lot || !bay) return { ok: false, error: 'Không tìm thấy ô đỗ.' };
    if (bay.fusionState !== 'AVAILABLE') {
      return { ok: false, error: `Ô ${bay.id} hiện không trống (${bay.fusionState}).` };
    }
    // Clear any prior reservation by this user
    state.lots.forEach((l) => {
      l.bays.forEach((b) => {
        if (b.reservedByUserId === user.id && b.fusionState === 'RESERVED') {
          b.fusionState = 'AVAILABLE';
          b.reservedByUserId = null;
          b.reservedUntil = null;
          b.ledColor = 'green';
        }
      });
    });
    bay.fusionState = 'RESERVED';
    bay.reservedByUserId = user.id;
    bay.reservedUntil = Date.now() + state.config.reserveHoldMinutes * 60000;
    bay.ledColor = 'amber';
    bay.fusionConfidence = 98;
    addAudit(user.name, lot.id, 'RESERVE_BAY', `Đặt giữ chỗ ô ${bay.id} cho biển số ${user.plate} (${state.config.reserveHoldMinutes} phút)`);
    generateQrPass(lot.id, bay.id);
    saveState();
    return { ok: true, bay };
  }

  function cancelReservation(lotId, bayId) {
    const { lot, bay } = getBayById(lotId, bayId);
    if (!lot || !bay) return { ok: false };
    bay.fusionState = 'AVAILABLE';
    bay.reservedByUserId = null;
    bay.reservedUntil = null;
    bay.ledColor = 'green';
    saveState();
    return { ok: true };
  }

  function generateQrPass(lotId, bayId) {
    const user = getCurrentUser();
    if (!user) return null;
    const raw = JSON.stringify({ u: user.id, p: user.plate, l: lotId, b: bayId || 'AUTO', t: Date.now() });
    let token = '';
    try {
      token = 'TPKQR-' + btoa(unescape(encodeURIComponent(raw))).slice(0, 26).toUpperCase();
    } catch (_) {
      token = 'TPKQR-' + Math.random().toString(36).slice(2, 14).toUpperCase();
    }
    state.activePass = {
      token,
      lotId,
      bayId: bayId || 'AUTO',
      plate: user.plate,
      expiresAt: Date.now() + 5 * 60 * 1000
    };
    saveState();
    return state.activePass;
  }

  function simulateLprGate(opts, onStep) {
    if (ui.lprBusy) return Promise.resolve({ ok: false, error: 'Cổng LPR đang xử lý lượt xe trước.' });
    const lot = state.lots.find((l) => l.id === opts.lotId) || state.lots[0];
    const direction = opts.direction === 'OUT' ? 'OUT' : 'IN';
    const plate = TPK.normalizePlate(opts.plate);
    if (!plate) return Promise.resolve({ ok: false, error: 'Vui lòng nhập biển số xe hợp lệ.' });

    const matchedUser = state.users.find((u) => TPK.normalizePlate(u.plate) === plate) || getCurrentUser();
    const vehicleModel = matchedUser && TPK.normalizePlate(matchedUser.plate) === plate
      ? matchedUser.vehicleModel
      : 'Xe Toyota (Khách vãng lai)';

    ui.lprBusy = true;
    state.lprStep = 1;
    if (onStep) onStep(1);

    const stepDelay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    return (async () => {
      try {
        await stepDelay(280);
        state.lprStep = 2;
        if (onStep) onStep(2);

        const isBlacklist = Boolean(opts.forceBlacklist) || state.blacklistPlates.includes(plate);
        const conf = opts.forceLowConf ? 74.2 : Number((96.8 + Math.random() * 2.9).toFixed(1));
        const latencyMs = Math.round(98 + Math.random() * 34);
        const cam = lot.cameras.find((c) => c.direction === direction) || lot.cameras[0];

        cam.lastPlate = plate;
        cam.lastConf = conf;
        cam.latencyMs = latencyMs;

        if (isBlacklist) {
          cam.barrier = 'LOCKED';
          state.lastLprResult = {
            lotId: lot.id,
            cameraId: cam.id,
            direction,
            plate,
            vehicleModel,
            confidence: conf,
            latencyMs,
            bayId: '—',
            status: 'BLACKLIST',
            barrier: 'CLOSED',
            note: `CẢNH BÁO: Biển số ${plate} thuộc danh sách chặn an ninh!`
          };
          addAlert(lot.id, cam.id, 'DANGER', `Xe danh sách đen tại ${cam.id}`, `Phát hiện biển số ${plate}. Barrier tự động khóa.`);
          addAudit('LPR_AI', lot.id, 'BLACKLIST_BLOCK', `Khóa cổng đối với biển số ${plate}`);
          state.lprStep = 2;
          saveState();
          return { ok: false, error: `Cảnh báo an ninh: Biển số ${plate} nằm trong danh sách đen! Barrier đã khóa.` };
        }

        if (conf < state.config.lprMinConfidence) {
          cam.barrier = 'CLOSED';
          state.lastLprResult = {
            lotId: lot.id,
            cameraId: cam.id,
            direction,
            plate,
            vehicleModel,
            confidence: conf,
            latencyMs,
            bayId: '—',
            status: 'LOW_CONF',
            barrier: 'CLOSED',
            note: `Độ tin cậy ${conf}% < ngưỡng ${state.config.lprMinConfidence}%. Cần bật đèn IR hoặc mở thủ công.`
          };
          addAlert(lot.id, cam.id, 'WARN', `Biển số mờ tại ${cam.id}`, `Biển ${plate} chỉ đạt OCR ${conf}% (< ${state.config.lprMinConfidence}%).`);
          addAudit('LPR_AI', lot.id, 'LPR_LOW_CONF', `Biển số ${plate} mờ (${conf}%) tại ${cam.id}`);
          saveState();
          return { ok: false, error: `Độ tin cậy OCR chỉ đạt ${conf}% (< ${state.config.lprMinConfidence}%). Vui lòng thử chụp lại hoặc nhờ điều hành viên mở cổng.` };
        }

        await stepDelay(300);
        state.lprStep = 3;
        if (onStep) onStep(3);

        if (direction === 'IN') {
          const existingActive = state.sessions.find(
            (s) => s.status === 'ACTIVE' && TPK.normalizePlate(s.plate) === plate
          );
          if (existingActive) {
            return { ok: false, error: `Xe ${plate} hiện đang có phiên đỗ hoạt động tại ô ${existingActive.bayId}. Hãy chuyển sang mô phỏng CỔNG RA.` };
          }

          let targetBay = null;
          if (opts.bayId && opts.bayId !== 'AUTO') {
            const candidate = lot.bays.find((b) => b.id === opts.bayId);
            if (candidate && (candidate.fusionState === 'AVAILABLE' || (candidate.fusionState === 'RESERVED' && matchedUser && candidate.reservedByUserId === matchedUser.id))) {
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
            return { ok: false, error: `${lot.name} hiện đã hết chỗ trống!` };
          }

          await stepDelay(280);
          state.lprStep = 4;
          if (onStep) onStep(4);

          targetBay.fusionState = 'OCCUPIED';
          targetBay.plate = plate;
          targetBay.vehicleModel = vehicleModel;
          targetBay.carColor = /camry/i.test(vehicleModel) ? '#EB0A1E' : /hybrid|bz4x/i.test(vehicleModel) ? '#06B6D4' : '#94A3B8';
          targetBay.occupiedSince = Date.now();
          targetBay.reservedByUserId = null;
          targetBay.reservedUntil = null;
          targetBay.magneticDelta = Number((36 + Math.random() * 12).toFixed(1));
          targetBay.magneticVal = Number((targetBay.magneticBase + targetBay.magneticDelta).toFixed(1));
          targetBay.ultrasonicCm = Math.round(52 + Math.random() * 18);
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
            checkInTs: Date.now(),
            checkOutTs: null,
            fee: 0,
            lprConfIn: conf,
            lprConfOut: null,
            status: 'ACTIVE',
            voucherCode: opts.voucherCode || ''
          });

          state.lprLogs.unshift({
            id: 'LPR-' + Math.floor(9100 + Math.random() * 900),
            ts: Date.now(),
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
            note: `Cấp ô ${targetBay.id} · Cảm biến kép ΔB + Siêu âm xác nhận`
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

          addAudit('LPR_AI', lot.id, 'LPR_GATE_IN', `${cam.id} cho xe ${plate} vào ô ${targetBay.id} (${conf}%)`);
          await stepDelay(280);
          state.lprStep = 5;
          if (onStep) onStep(5);
          markChecklist('lpr');
          saveState();
          syncRemoteState();

          setTimeout(() => {
            if (cam.barrier === 'OPEN') {
              cam.barrier = 'CLOSED';
              saveState();
              notifyListeners('barrier');
            }
          }, 2600);

          return { ok: true, direction: 'IN', bayId: targetBay.id, plate, conf };
        }

        // DIRECTION === 'OUT'
        const activeSession = state.sessions.find(
          (s) => s.status === 'ACTIVE' && TPK.normalizePlate(s.plate) === plate
        );
        let bay = null;
        if (activeSession) {
          const found = getBayById(activeSession.lotId, activeSession.bayId);
          bay = found.bay;
        } else {
          state.lots.some((l) => {
            const b = l.bays.find((x) => x.fusionState === 'OCCUPIED' && TPK.normalizePlate(x.plate) === plate);
            if (b) {
              bay = b;
              return true;
            }
            return false;
          });
        }

        const startTs = activeSession ? activeSession.checkInTs : (bay && bay.occupiedSince) || (Date.now() - 48 * 60000);
        const feeCalc = calculateFee(Date.now() - startTs, matchedUser, opts.voucherCode || (activeSession && activeSession.voucherCode));

        await stepDelay(280);
        state.lprStep = 4;
        if (onStep) onStep(4);

        if (matchedUser) {
          if (matchedUser.balance < feeCalc.finalFee) {
            return { ok: false, error: `Số dư Ví Toyota Pay (${TPK.fmtMoney(matchedUser.balance)}) không đủ thanh toán ${TPK.fmtMoney(feeCalc.finalFee)}. Vui lòng nạp thêm ví!` };
          }
          matchedUser.balance -= feeCalc.finalFee;
          matchedUser.totalVisits += 1;
          matchedUser.totalSpent += feeCalc.finalFee;
          matchedUser.points += 15;
          state.transactions.unshift({
            id: 'TX-' + Math.floor(1000 + Math.random() * 9000),
            userId: matchedUser.id,
            ts: Date.now(),
            type: 'PARKING',
            method: 'Toyota Pay · LPR',
            title: `Phí đỗ xe ${lot.shortName} · ${feeCalc.minutes} phút`,
            amount: -feeCalc.finalFee,
            status: 'SUCCESS'
          });
        }

        // Update 7-day revenue & spending chart (today = last item)
        const revLast = state.revenueSeries[state.revenueSeries.length - 1];
        if (revLast) revLast.value += feeCalc.finalFee;
        const spendLast = state.spendingSeries[state.spendingSeries.length - 1];
        if (spendLast && matchedUser && matchedUser.id === state.currentUserId) {
          spendLast.value += feeCalc.finalFee;
        }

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
          activeSession.checkOutTs = Date.now();
          activeSession.fee = feeCalc.finalFee;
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
            checkOutTs: Date.now(),
            fee: feeCalc.finalFee,
            lprConfIn: 98.0,
            lprConfOut: conf,
            status: 'COMPLETED',
            voucherCode: opts.voucherCode || ''
          });
        }

        cam.barrier = 'OPEN';
        state.lprLogs.unshift({
          id: 'LPR-' + Math.floor(9100 + Math.random() * 900),
          ts: Date.now(),
          lotId: lot.id,
          cameraId: cam.id,
          direction: 'OUT',
          plate,
          vehicleModel,
          confidence: conf,
          latencyMs,
          bayId: bay ? bay.id : '—',
          status: 'PAID',
          fee: feeCalc.finalFee,
          note: `Thanh toán tự động ${TPK.fmtMoney(feeCalc.finalFee)} · +15 điểm Toyota Club`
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
          feeBreakdown: feeCalc,
          note: `Đã trừ ${TPK.fmtMoney(feeCalc.finalFee)} · Mở Barrier ra thành công`
        };

        addAudit('PAYMENT_CORE', lot.id, 'LPR_GATE_OUT', `Xe ${plate} ra cổng ${cam.id} · Thu ${TPK.fmtMoney(feeCalc.finalFee)}`);
        await stepDelay(280);
        state.lprStep = 5;
        if (onStep) onStep(5);
        markChecklist('lpr');
        saveState();
        syncRemoteState();

        setTimeout(() => {
          if (cam.barrier === 'OPEN') {
            cam.barrier = 'CLOSED';
            saveState();
            notifyListeners('barrier');
          }
        }, 2600);

        return { ok: true, direction: 'OUT', plate, conf, feeBreakdown: feeCalc };
      } finally {
        ui.lprBusy = false;
      }
    })();
  }

  function topUpWallet(amount, method) {
    const user = getCurrentUser();
    const val = Math.round(Number(amount) || 0);
    if (!user || val < 10000) return { ok: false, error: 'Số tiền nạp tối thiểu 10.000₫.' };
    user.balance += val;
    state.transactions.unshift({
      id: 'TX-' + Math.floor(1000 + Math.random() * 9000),
      userId: user.id,
      ts: Date.now(),
      type: 'TOPUP',
      method: method || 'VietQR / Ngân hàng',
      title: `Nạp tiền vào ví Toyota Pay (${method || 'VietQR'})`,
      amount: val,
      status: 'SUCCESS'
    });
    addAudit(user.name, 'WALLET', 'TOPUP', `Nạp ${TPK.fmtMoney(val)} qua ${method}`);
    markChecklist('wallet');
    saveState();
    return { ok: true, balance: user.balance };
  }

  function claimDailyCheckIn() {
    const user = getCurrentUser();
    if (!user) return { ok: false };
    const today = new Date().toISOString().slice(0, 10);
    if (user.lastCheckInDay === today) {
      return { ok: false, error: 'Bạn đã điểm danh hôm nay rồi. Hẹn gặp lại ngày mai!' };
    }
    user.lastCheckInDay = today;
    user.streakDays = ((user.streakDays || 0) % 7) + 1;
    const pts = user.streakDays === 7 ? 20 : 5;
    user.points += pts;
    markChecklist('rewards');
    saveState();
    return { ok: true, pts, streakDays: user.streakDays };
  }

  function openDailyGiftBox() {
    const user = getCurrentUser();
    if (!user) return { ok: false };
    const today = new Date().toISOString().slice(0, 10);
    if (user.dailyGiftDay === today) {
      return { ok: false, error: 'Hôm nay bạn đã mở hộp quà Toyota rồi!' };
    }
    user.dailyGiftDay = today;
    const rewards = [
      { pts: 15, money: 10000, label: '+15 điểm & +10.000₫ vào ví' },
      { pts: 25, money: 0, label: '+25 điểm Toyota Club' },
      { pts: 10, money: 15000, label: '+10 điểm & +15.000₫ phí gửi xe' }
    ];
    const pick = rewards[Math.floor(Math.random() * rewards.length)];
    user.points += pick.pts;
    if (pick.money > 0) {
      user.balance += pick.money;
      state.transactions.unshift({
        id: 'TX-' + Math.floor(1000 + Math.random() * 9000),
        userId: user.id,
        ts: Date.now(),
        type: 'BONUS',
        method: 'Toyota Gift Box',
        title: 'Quà mở hộp may mắn hằng ngày',
        amount: pick.money,
        status: 'SUCCESS'
      });
    }
    markChecklist('rewards');
    saveState();
    return { ok: true, rewardText: pick.label };
  }

  function redeemPointsItem(costPts, rewardMoney, title) {
    const user = getCurrentUser();
    if (!user) return { ok: false };
    if (user.points < costPts) {
      return { ok: false, error: `Bạn cần ${costPts} điểm (hiện có ${user.points} điểm).` };
    }
    user.points -= costPts;
    user.balance += rewardMoney;
    state.transactions.unshift({
      id: 'TX-' + Math.floor(1000 + Math.random() * 9000),
      userId: user.id,
      ts: Date.now(),
      type: 'BONUS',
      method: 'Đổi điểm Toyota Club',
      title,
      amount: rewardMoney,
      status: 'SUCCESS'
    });
    saveState();
    return { ok: true };
  }

  function applyReferral(code) {
    const user = getCurrentUser();
    if (!user) return { ok: false };
    if (user.referralRedeemed) return { ok: false, error: 'Bạn đã sử dụng mã giới thiệu rồi.' };
    const clean = String(code || '').trim().toUpperCase();
    if (!clean || clean === user.referralCode) {
      return { ok: false, error: 'Mã giới thiệu không hợp lệ hoặc trùng mã của bạn.' };
    }
    user.referralRedeemed = true;
    user.balance += 20000;
    user.points += 20;
    state.transactions.unshift({
      id: 'TX-' + Math.floor(1000 + Math.random() * 9000),
      userId: user.id,
      ts: Date.now(),
      type: 'BONUS',
      method: 'Giới thiệu bạn bè',
      title: `Thưởng nhập mã giới thiệu ${clean}`,
      amount: 20000,
      status: 'SUCCESS'
    });
    saveState();
    return { ok: true };
  }

  function submitFeedback(payload) {
    const user = getCurrentUser();
    if (!user) return { ok: false };
    const rating = Math.max(1, Math.min(5, Number(payload.rating) || 5));
    const topic = String(payload.topic || 'Chung');
    const comment = String(payload.comment || '').trim();
    if (!comment) return { ok: false, error: 'Vui lòng nhập nội dung góp ý.' };

    state.feedback.unshift({
      id: 'FB-' + Math.floor(100 + Math.random() * 900),
      userId: user.id,
      userName: user.name,
      plate: user.plate,
      topic,
      rating,
      comment,
      ts: Date.now()
    });
    let bonusMsg = 'Đã ghi nhận đánh giá của bạn!';
    if (!user.feedbackRated) {
      user.feedbackRated = true;
      user.points += 20;
      user.balance += 15000;
      state.transactions.unshift({
        id: 'TX-' + Math.floor(1000 + Math.random() * 9000),
        userId: user.id,
        ts: Date.now(),
        type: 'BONUS',
        method: 'Thưởng Góp ý',
        title: 'Tri ân đóng góp ý kiến Toyota SmartPark',
        amount: 15000,
        status: 'SUCCESS'
      });
      bonusMsg = 'Cảm ơn bạn! Đã cộng +20 điểm & +15.000₫ vào ví Toyota Pay.';
    }
    saveState();
    return { ok: true, message: bonusMsg };
  }

  // Admin NOC controls
  function triggerScenario(lotId, scenarioId) {
    const lot = state.lots.find((l) => l.id === lotId) || state.lots[0];
    const camIn = lot.cameras[0];
    const camOut = lot.cameras[1] || lot.cameras[0];

    if (scenarioId === 'NORMAL') {
      return executePlaybookStep(lot.id, 'RESTORE_ALL');
    }

    if (scenarioId === 'LPR_LOW_CONF') {
      camIn.lastPlate = '30K-??6.99';
      camIn.lastConf = 73.5;
      camIn.barrier = 'CLOSED';
      state.lastLprResult = {
        lotId: lot.id,
        cameraId: camIn.id,
        direction: 'IN',
        plate: '30K-??6.99',
        vehicleModel: 'Chưa xác định',
        confidence: 73.5,
        latencyMs: 146,
        bayId: '—',
        status: 'LOW_CONF',
        barrier: 'CLOSED',
        note: 'OCR dưới 85% do lóa đèn pha. Đề xuất bật IR hoặc mở thủ công.'
      };
      addAlert(lot.id, camIn.id, 'WARN', 'Camera LPR độ tin cậy thấp (73.5%)', `Biển số xe vào ${camIn.id} bị mờ/chói sáng.`);
      addAudit('NOC_SIM', lot.id, 'SCENARIO_LPR_BLUR', `Mô phỏng biển mờ tại ${camIn.id}`);
    } else if (scenarioId === 'SENSOR_MISMATCH') {
      const bay = lot.bays.find((b) => b.fusionState === 'AVAILABLE') || lot.bays[2] || lot.bays[0];
      bay.magneticDelta = 34.5;
      bay.magneticVal = Number((bay.magneticBase + 34.5).toFixed(1));
      bay.ultrasonicCm = 216;
      bay.fusionState = 'MISMATCH';
      bay.ledColor = 'orange';
      bay.fusionConfidence = 56;
      addAlert(lot.id, bay.id, 'WARN', `Lệch cảm biến kép tại ô ${bay.id}`, `Từ trường ΔB=+34.5µT nhưng siêu âm đo 216cm (trống). Cần hiệu chuẩn!`);
      addAudit('NOC_SIM', lot.id, 'SCENARIO_MISMATCH', `Kích hoạt lệch cảm biến tại ô ${bay.id}`);
    } else if (scenarioId === 'BARRIER_JAM') {
      camOut.barrier = 'JAMMED';
      state.lastLprResult = Object.assign({}, state.lastLprResult, {
        lotId: lot.id,
        cameraId: camOut.id,
        direction: 'OUT',
        status: 'JAMMED',
        barrier: 'JAMMED',
        note: 'Động cơ Barrier Cổng Ra báo quá dòng — Cần ngắt & xả mở khẩn cấp.'
      });
      addAlert(lot.id, camOut.id, 'DANGER', `Kẹt thanh chắn Barrier ${camOut.id}`, 'Cảm biến quang phát hiện thanh chắn kẹt góc -22°.');
      addAudit('NOC_SIM', lot.id, 'SCENARIO_BARRIER_JAM', `Mô phỏng kẹt Barrier tại ${camOut.id}`);
    } else if (scenarioId === 'BLACKLIST_ALERT') {
      camIn.lastPlate = '30E-999.99';
      camIn.lastConf = 98.9;
      camIn.barrier = 'LOCKED';
      state.lastLprResult = {
        lotId: lot.id,
        cameraId: camIn.id,
        direction: 'IN',
        plate: '30E-999.99',
        vehicleModel: 'Xe cảnh báo an ninh',
        confidence: 98.9,
        latencyMs: 108,
        bayId: '—',
        status: 'BLACKLIST',
        barrier: 'CLOSED',
        note: 'Xe 30E-999.99 thuộc Blacklist! Đã khóa Barrier & hú còi.'
      };
      addAlert(lot.id, camIn.id, 'DANGER', 'Phát hiện xe Blacklist 30E-999.99', `Camera ${camIn.id} đã tự động khóa Barrier.`);
      addAudit('NOC_SIM', lot.id, 'SCENARIO_BLACKLIST', 'Kích hoạt kịch bản xe Blacklist 30E-999.99');
    } else if (scenarioId === 'GATEWAY_OFFLINE') {
      lot.status = 'OFFLINE';
      lot.gatewayHealth = 0;
      lot.gatewayLatencyMs = 999;
      addAlert(lot.id, 'GW-CORE', 'DANGER', `Mất kết nối Gateway IoT ${lot.shortName}`, 'Không nhận được gói tin heartbeat MQTT > 15 giây.');
      addAudit('NOC_SIM', lot.id, 'SCENARIO_OFFLINE', `Mô phỏng mất mạng Gateway ${lot.id}`);
    } else if (scenarioId === 'OVERSTAY_DOUBLE') {
      const bay = lot.bays.find((b) => b.fusionState === 'OCCUPIED') || lot.bays[0];
      bay.ultrasonicCm = 112;
      addAlert(lot.id, bay.id, 'INFO', `Cảnh báo đỗ lệch vạch ô ${bay.id}`, 'Sóng siêu âm phát hiện xe lệch tâm cảm biến.');
      addAudit('NOC_SIM', lot.id, 'SCENARIO_OVERSTAY', `Cảnh báo đỗ lệch ô ${bay.id}`);
    }

    saveState();
    return { ok: true };
  }

  function executePlaybookStep(lotId, action, targetBayId) {
    const lot = state.lots.find((l) => l.id === lotId) || state.lots[0];
    const camIn = lot.cameras[0];
    const camOut = lot.cameras[1] || lot.cameras[0];
    let msg = 'Đã thực thi lệnh điều khiển NOC.';

    switch (action) {
      case 'LPR_BOOST_IR':
        camIn.lastConf = 94.6;
        msg = `Đã tăng công suất đèn hồng ngoại IR trên ${camIn.id} (OCR -> 94.6%).`;
        break;
      case 'LPR_RETRY_OCR':
        camIn.lastPlate = '30K-886.99';
        camIn.lastConf = 98.4;
        state.lastLprResult.plate = '30K-886.99';
        state.lastLprResult.confidence = 98.4;
        state.lastLprResult.status = 'VERIFIED';
        msg = 'Đã chụp lại đa khung hình LPR thành công (98.4%).';
        break;
      case 'OPEN_ENTRY_GATE':
        camIn.barrier = 'OPEN';
        state.lastLprResult.barrier = 'OPEN';
        state.lastLprResult.status = 'VERIFIED';
        msg = `Đã mở Barrier ${camIn.id}.`;
        break;
      case 'OPEN_EXIT_GATE':
        camOut.barrier = 'OPEN';
        state.lastLprResult.barrier = 'OPEN';
        state.lastLprResult.status = 'VERIFIED';
        msg = `Đã mở Barrier ${camOut.id} giải phóng làn xe.`;
        break;
      case 'OPEN_BOTH_GATES':
        camIn.barrier = 'OPEN';
        camOut.barrier = 'OPEN';
        msg = 'Đã mở cả 2 Barrier Vào/Ra chế độ dự phòng.';
        break;
      case 'LOCK_ENTRY_GATE':
        camIn.barrier = 'LOCKED';
        msg = `Đã khóa cứng Barrier ${camIn.id}.`;
        break;
      case 'BARRIER_STOP':
        camOut.barrier = 'CLOSED';
        msg = 'Đã ngắt mô-tơ Barrier khẩn cấp và đưa về trạng thái an toàn.';
        break;
      case 'CALIBRATE_BAYS':
        lot.bays.forEach((b) => {
          if (b.fusionState === 'MISMATCH') {
            b.magneticDelta = 0.5;
            b.magneticVal = Number((b.magneticBase + 0.5).toFixed(1));
            b.ultrasonicCm = 222;
            b.fusionState = 'AVAILABLE';
            b.ledColor = 'green';
            b.fusionConfidence = 99;
          }
        });
        msg = `Đã hiệu chuẩn lại Baseline từ trường cho các ô lỗi tại ${lot.shortName}.`;
        break;
      case 'MAINT_MISMATCH_BAY':
        lot.bays.forEach((b) => {
          if (b.fusionState === 'MISMATCH' || b.id === targetBayId) {
            b.fusionState = 'MAINTENANCE';
            b.ledColor = 'gray';
          }
        });
        msg = 'Đã chuyển ô đỗ lệch cảm biến sang trạng thái Bảo trì.';
        break;
      case 'GW_FAILOVER':
        lot.status = 'ONLINE';
        lot.gatewayHealth = 95;
        lot.gatewayLatencyMs = 46;
        msg = `Đã chuyển mạch Gateway ${lot.shortName} sang SIM 4G dự phòng.`;
        break;
      case 'SIREN_ALERT':
        playSirenBeep(3);
        msg = 'Đã phát còi cảnh báo an ninh tại cổng bãi.';
        break;
      case 'FLASH_BAY_LEDS':
        msg = 'Đã gửi lệnh nháy LED chỉ dẫn trên thanh gờ cảm biến.';
        break;
      case 'BROADCAST_GATE_ALT':
        broadcastNotice({ title: `Điều hướng cổng ${lot.shortName}`, body: 'Quý khách vui lòng di chuyển sang làn Cổng Ra số 02 trong lúc kỹ thuật kiểm tra Barrier.', severity: 'WARN', target: lot.id });
        msg = 'Đã phát thông báo điều hướng tới ứng dụng khách hàng.';
        break;
      case 'BROADCAST_OVERSTAY':
        broadcastNotice({ title: 'Nhắc nhở đỗ đúng vạch', body: 'Hệ thống cảm biến phát hiện xe đỗ lệch vạch hoặc sắp hết giờ giữ chỗ.', severity: 'WARN', target: lot.id });
        msg = 'Đã gửi thông báo nhắc nhở tới chủ xe.';
        break;
      case 'CLEAR_RESERVATIONS':
        lot.bays.forEach((b) => {
          if (b.fusionState === 'RESERVED') {
            b.fusionState = 'AVAILABLE';
            b.reservedByUserId = null;
            b.reservedUntil = null;
            b.ledColor = 'green';
          }
        });
        msg = 'Đã thu hồi các ô giữ chỗ quá hạn.';
        break;
      case 'RESTORE_ALL':
      default:
        lot.status = 'ONLINE';
        lot.gatewayHealth = 99;
        lot.gatewayLatencyMs = 24;
        lot.cameras.forEach((c) => {
          c.status = 'ONLINE';
          c.barrier = 'CLOSED';
          if (c.lastConf < 85) c.lastConf = 98.4;
        });
        lot.bays.forEach((b) => {
          if (b.fusionState === 'MISMATCH' || b.fusionState === 'MAINTENANCE') {
            b.magneticDelta = 0.5;
            b.magneticVal = Number((b.magneticBase + 0.5).toFixed(1));
            b.ultrasonicCm = 222;
            b.fusionState = 'AVAILABLE';
            b.ledColor = 'green';
            b.fusionConfidence = 99;
          }
        });
        if (state.config.autoResolveEnabled) {
          state.alerts.forEach((a) => {
            if (a.lotId === lot.id && a.status !== 'RESOLVED') a.status = 'RESOLVED';
          });
        }
        state.lastLprResult = Object.assign({}, state.lastLprResult, {
          status: 'VERIFIED',
          barrier: 'CLOSED',
          confidence: 98.7,
          note: `Toàn bộ ${lot.shortName} đã khôi phục trạng thái vận hành chuẩn.`
        });
        msg = `Đã reset cảnh báo và khôi phục toàn bộ ${lot.shortName}.`;
        break;
    }

    addAudit('admin', lot.id, action, msg);
    saveState();
    return { ok: true, message: msg };
  }

  function controlBarrier(lotId, camId, action) {
    const lot = state.lots.find((l) => l.id === lotId) || state.lots[0];
    const cam = lot.cameras.find((c) => c.id === camId) || lot.cameras[0];
    cam.barrier = action;
    addAudit('admin', lot.id, `BARRIER_${action}`, `Điều khiển ${cam.id} -> ${action}`);
    saveState();
    return { ok: true };
  }

  function calibrateBaySensor(lotId, bayId) {
    const { lot, bay } = getBayById(lotId, bayId);
    if (!lot || !bay) return { ok: false };
    if (bay.fusionState === 'OCCUPIED') {
      bay.magneticDelta = 40.2;
      bay.ultrasonicCm = 60;
      bay.fusionConfidence = 99;
    } else {
      bay.fusionState = 'AVAILABLE';
      bay.magneticDelta = 0.4;
      bay.ultrasonicCm = 223;
      bay.ledColor = 'green';
      bay.fusionConfidence = 99;
    }
    bay.magneticVal = Number((bay.magneticBase + bay.magneticDelta).toFixed(1));
    addAudit('admin', lot.id, 'CALIBRATE_BAY', `Hiệu chuẩn cảm biến kép ô ${bay.id}`);
    saveState();
    return { ok: true };
  }

  function setBayMaintenance(lotId, bayId, enabled) {
    const { lot, bay } = getBayById(lotId, bayId);
    if (!lot || !bay) return { ok: false };
    if (enabled) {
      bay.fusionState = 'MAINTENANCE';
      bay.ledColor = 'gray';
    } else {
      bay.fusionState = bay.plate ? 'OCCUPIED' : 'AVAILABLE';
      bay.ledColor = bay.plate ? 'red' : 'green';
    }
    addAudit('admin', lot.id, enabled ? 'BAY_MAINT_ON' : 'BAY_MAINT_OFF', `Ô ${bay.id} -> ${bay.fusionState}`);
    saveState();
    return { ok: true };
  }

  function updateConfig(newCfg) {
    Object.keys(newCfg).forEach((k) => {
      if (k in state.config) {
        const val = typeof state.config[k] === 'boolean' ? Boolean(newCfg[k]) : Number(newCfg[k]);
        if (!Number.isNaN(val)) state.config[k] = val;
      }
    });
    addAudit('admin', 'SYSTEM', 'UPDATE_CONFIG', 'Cập nhật ngưỡng cảm biến kép, LPR & bảng giá đỗ xe');
    saveState();
    return { ok: true };
  }

  function broadcastNotice(payload) {
    const title = String(payload.title || '').trim();
    const body = String(payload.body || '').trim();
    if (!title || !body) return { ok: false, error: 'Vui lòng nhập tiêu đề và nội dung thông báo.' };
    state.notices.unshift({
      id: 'NTC-' + Math.floor(100 + Math.random() * 900),
      ts: Date.now(),
      target: payload.target || 'ALL',
      severity: payload.severity || 'INFO',
      title,
      body
    });
    if (state.notices.length > 30) state.notices.length = 30;
    addAudit('admin', payload.target || 'ALL', 'BROADCAST', title);
    saveState();
    return { ok: true };
  }

  function creditCustomerWallet(userId, amount) {
    const user = state.users.find((u) => u.id === userId);
    const val = Math.round(Number(amount) || 0);
    if (!user || val <= 0) return { ok: false, error: 'Số tiền không hợp lệ.' };
    user.balance += val;
    state.transactions.unshift({
      id: 'TX-' + Math.floor(1000 + Math.random() * 9000),
      userId: user.id,
      ts: Date.now(),
      type: 'ADMIN_CREDIT',
      method: 'Admin NOC',
      title: 'Cộng tiền hỗ trợ từ Quản trị viên Toyota',
      amount: val,
      status: 'SUCCESS'
    });
    addAudit('admin', 'WALLET', 'CREDIT_USER', `Cộng ${TPK.fmtMoney(val)} cho ${user.name}`);
    saveState();
    return { ok: true };
  }

  function createVoucher(payload) {
    const code = String(payload.code || '').trim().toUpperCase();
    const title = String(payload.title || '').trim();
    const amount = Number(payload.amount) || 0;
    if (!code || !title || amount <= 0) {
      return { ok: false, error: 'Vui lòng nhập mã code, tiêu đề và mức giảm hợp lệ.' };
    }
    if (state.vouchers.some((v) => v.code === code)) {
      return { ok: false, error: `Mã ưu đãi ${code} đã tồn tại.` };
    }
    state.vouchers.unshift({
      code,
      type: payload.type === 'percent' ? 'percent' : 'fixed',
      amount,
      maxCap: Number(payload.maxCap) || amount,
      title,
      desc: payload.desc || 'Ưu đãi phát hành từ Toyota SmartPark NOC.',
      highlight: Boolean(payload.highlight),
      active: true
    });
    addAudit('admin', 'PROMO', 'CREATE_VOUCHER', `Phát hành mã ${code}`);
    saveState();
    return { ok: true };
  }

  function acknowledgeAlert(id) {
    const a = state.alerts.find((x) => x.id === id);
    if (a && a.status === 'NEW') a.status = 'ACK';
    saveState();
  }

  function resolveAlert(id) {
    const a = state.alerts.find((x) => x.id === id);
    if (a) a.status = 'RESOLVED';
    saveState();
  }

  function clearNotices() {
    state.notices = [];
    saveState();
  }

  function exportCsv(filename, headers, rows) {
    const esc = (cell) => {
      const s = String(cell === null || cell === undefined ? '' : cell);
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const lines = [headers.map(esc).join(',')].concat(rows.map((r) => r.map(esc).join(',')));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function setTheme(theme) {
    ui.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', ui.theme);
    try {
      localStorage.setItem(THEME_KEY, ui.theme);
    } catch (_) {}
  }

  function resetDemoData() {
    const currentId = state ? state.currentUserId : null;
    state = TPK.createSeedData();
    if (currentId && state.users.some((u) => u.id === currentId)) {
      state.currentUserId = currentId;
    }
    saveState();
  }

  function init() {
    loadState();
    probeBackend();
    if (!tickTimer) {
      tickTimer = setInterval(tickSensors, 1000);
    }
  }

  TPK.Engine = {
    init,
    getState: () => state,
    saveState,
    pullRemoteState,
    getUi: () => ui,
    setTheme,
    getCurrentUser,
    getTier,
    calculateFee,
    getActiveSessionForUser,
    getBayById,
    markChecklist,
    loginWithPassword,
    loginWithPasswordAsync,
    sendOtp,
    loginWithOtp,
    registerAccount,
    registerAccountAsync,
    startGuestTrial,
    logout,
    logoutAsync,
    setLprPreviewPhoto,
    clearLprPreviewPhoto,
    sendIoTTelemetry,
    updateProfile,
    reserveBay,
    cancelReservation,
    generateQrPass,
    simulateLprGate,
    topUpWallet,
    claimDailyCheckIn,
    openDailyGiftBox,
    redeemPointsItem,
    applyReferral,
    submitFeedback,
    triggerScenario,
    executePlaybookStep,
    controlBarrier,
    calibrateBaySensor,
    setBayMaintenance,
    updateConfig,
    broadcastNotice,
    creditCustomerWallet,
    createVoucher,
    acknowledgeAlert,
    resolveAlert,
    clearNotices,
    playSirenBeep,
    exportCsv,
    resetDemoData
  };
})();
