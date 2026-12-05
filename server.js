'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const domain = require('./lib/domain');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin'
};

function parseCookies(cookieHeader) {
  const map = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return map;
  const parts = cookieHeader.split(';');
  for (let i = 0; i < parts.length; i++) {
    const idx = parts[i].indexOf('=');
    if (idx <= 0) continue;
    const key = parts[i].slice(0, idx).trim();
    const rawVal = parts[i].slice(idx + 1).trim();
    try {
      map[key] = decodeURIComponent(rawVal);
    } catch (_) {
      map[key] = rawVal;
    }
  }
  return map;
}

function isHttpsRequest(req) {
  const proto = String((req.headers && req.headers['x-forwarded-proto']) || '').toLowerCase();
  return proto === 'https' || Boolean(req.socket && req.socket.encrypted);
}

function getClientIp(req) {
  const xff = req.headers && req.headers['x-forwarded-for'];
  if (xff) {
    const first = String(xff).split(',')[0].trim();
    if (first) return first;
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function loadOrCreateSecret(dataDir) {
  const secretFile = path.join(dataDir, '.session-secret');
  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const fresh = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, fresh, 'utf8');
    return fresh;
  } catch (_) {
    return crypto.randomBytes(32).toString('hex');
  }
}

function createAppServer(options) {
  const opts = options || {};
  const PUBLIC_DIR = path.resolve(opts.publicDir || path.join(__dirname, 'public'));
  const DATA_DIR = path.resolve(opts.dataDir || process.env.DATA_DIR || path.join(__dirname, 'data'));
  const DB_FILE = path.join(DATA_DIR, 'smartpark-db.json');
  const LEGACY_STATE_FILE = path.join(DATA_DIR, 'smartpark-state.json');
  const IOT_API_KEY = String(opts.iotApiKey || process.env.IOT_API_KEY || 'TPK-IOT-DEMO-2026');
  const SESSION_SECRET = String(opts.sessionSecret || process.env.SESSION_SECRET || loadOrCreateSecret(DATA_DIR));

  const sseClients = new Set();
  const rateBuckets = new Map();
  let dbState = null;

  function persistDb() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(dbState, null, 2), 'utf8');
      fs.renameSync(tmpFile, DB_FILE);
    } catch (err) {
      console.warn('[server] Could not persist database:', err.message);
    }
  }

  function migrateLoadedState(rawState) {
    let changed = false;
    if (!rawState.revision) {
      rawState.revision = 1;
      changed = true;
    }
    if (Array.isArray(rawState.users)) {
      rawState.users.forEach((u) => {
        if (!u.passwordHash && u.password) {
          u.passwordHash = domain.hashPassword(u.password);
          changed = true;
        }
        if ('password' in u) {
          delete u.password;
          changed = true;
        }
      });
    }
    if ('currentUserId' in rawState) {
      delete rawState.currentUserId;
      changed = true;
    }
    return changed;
  }

  function loadOrSeedDb() {
    try {
      if (fs.existsSync(DB_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
        if (parsed && Array.isArray(parsed.lots) && Array.isArray(parsed.users)) {
          dbState = parsed;
          if (migrateLoadedState(dbState)) persistDb();
          return;
        }
      }
      if (fs.existsSync(LEGACY_STATE_FILE)) {
        const legacy = JSON.parse(fs.readFileSync(LEGACY_STATE_FILE, 'utf8'));
        if (legacy && Array.isArray(legacy.lots) && Array.isArray(legacy.users)) {
          dbState = legacy;
          migrateLoadedState(dbState);
          persistDb();
          return;
        }
      }
    } catch (err) {
      console.warn('[server] Could not load database, re-seeding:', err.message);
    }
    dbState = domain.createSeedState();
    persistDb();
  }

  loadOrSeedDb();

  function checkRateLimit(req, limitCount, windowMs) {
    const ip = getClientIp(req);
    const now = Date.now();
    const bucket = (rateBuckets.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (bucket.length >= limitCount) {
      rateBuckets.set(ip, bucket);
      return false;
    }
    bucket.push(now);
    rateBuckets.set(ip, bucket);
    return true;
  }

  function getSessionUser(req) {
    let token = '';
    const authHeader = String((req.headers && req.headers.authorization) || '');
    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else {
      const cookies = parseCookies(req.headers && req.headers.cookie);
      if (cookies.tpk_session) token = cookies.tpk_session;
    }
    if (!token) return null;
    const payload = domain.verifySessionToken(token, SESSION_SECRET);
    if (!payload) return null;
    return dbState.users.find((u) => u.id === payload.uid) || null;
  }

  function setSessionCookie(req, token, maxAgeSec) {
    const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
    return `tpk_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}${secureFlag}`;
  }

  function broadcastSse(eventName, payload) {
    const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(data);
      } catch (_) {
        sseClients.delete(res);
      }
    }
  }

  function sendJson(res, statusCode, body, extraHeaders) {
    const raw = JSON.stringify(body);
    const headers = Object.assign(
      {},
      SECURITY_HEADERS,
      {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(raw),
        'Cache-Control': 'no-store'
      },
      extraHeaders || {}
    );
    res.writeHead(statusCode, headers);
    res.end(raw);
  }

  function readJsonBody(req, res, limitBytes, onDone) {
    let body = '';
    let finished = false;
    req.on('data', (chunk) => {
      if (finished) return;
      body += chunk;
      if (Buffer.byteLength(body, 'utf8') > limitBytes) {
        finished = true;
        sendJson(res, 413, { ok: false, error: 'Payload too large' });
        req.destroy();
      }
    });
    req.on('end', () => {
      if (finished) return;
      finished = true;
      try {
        const parsed = body.trim() ? JSON.parse(body) : {};
        onDone(null, parsed);
      } catch (err) {
        sendJson(res, 400, { ok: false, error: 'JSON không hợp lệ: ' + err.message });
      }
    });
    req.on('error', (err) => {
      if (finished) return;
      finished = true;
      onDone(err, null);
    });
  }

  function serveStatic(reqMethod, reqPath, res) {
    let cleanPath = reqPath.split('?')[0];
    try {
      cleanPath = decodeURIComponent(cleanPath);
    } catch (_) {
      res.writeHead(400, Object.assign({}, SECURITY_HEADERS, { 'Content-Type': 'text/plain; charset=utf-8' }));
      res.end('Bad Request');
      return;
    }

    if (cleanPath === '/' || cleanPath === '') {
      cleanPath = '/index.html';
    }
    const relPath = cleanPath.replace(/^[/\\]+/, '');
    const fullPath = path.resolve(PUBLIC_DIR, relPath);

    if (fullPath !== PUBLIC_DIR && !fullPath.startsWith(PUBLIC_DIR + path.sep)) {
      res.writeHead(403, Object.assign({}, SECURITY_HEADERS, { 'Content-Type': 'text/plain; charset=utf-8' }));
      res.end('Forbidden');
      return;
    }

    fs.stat(fullPath, (statErr, stats) => {
      if (statErr || !stats.isFile()) {
        res.writeHead(404, Object.assign({}, SECURITY_HEADERS, { 'Content-Type': 'text/plain; charset=utf-8' }));
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(
        200,
        Object.assign({}, SECURITY_HEADERS, {
          'Content-Type': contentType,
          'Content-Length': stats.size,
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300'
        })
      );
      if (reqMethod === 'HEAD') {
        res.end();
        return;
      }
      const stream = fs.createReadStream(fullPath);
      stream.on('error', () => {
        if (!res.headersSent) {
          res.writeHead(500, Object.assign({}, SECURITY_HEADERS, { 'Content-Type': 'text/plain; charset=utf-8' }));
        }
        res.end();
      });
      stream.pipe(res);
    });
  }

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if ((req.method === 'GET' || req.method === 'HEAD') && urlPath === '/api/health') {
      const raw = JSON.stringify({
        ok: true,
        service: 'toyota-smartpark',
        mode: 'node-sse',
        revision: dbState.revision || 1,
        uptimeSec: Math.round(process.uptime()),
        storage: 'json-atomic',
        timestamp: Date.now()
      });
      res.writeHead(
        200,
        Object.assign({}, SECURITY_HEADERS, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(raw),
          'Cache-Control': 'no-store'
        })
      );
      res.end(req.method === 'HEAD' ? undefined : raw);
      return;
    }

    if (req.method === 'GET' && urlPath === '/api/docs') {
      return sendJson(res, 200, {
        ok: true,
        service: 'Toyota SmartPark IoT & LPR Platform API',
        version: '2.0.0',
        authentication: [
          'HttpOnly Cookie: tpk_session (HMAC-SHA256)',
          'Header Authorization: Bearer <token>',
          'Device Header X-API-Key: <IOT_API_KEY>'
        ],
        endpoints: [
          { method: 'GET', path: '/api/health', auth: 'Public', desc: 'Kiểm tra trạng thái server và revision' },
          { method: 'POST', path: '/api/auth/login', auth: 'Public', desc: 'Đăng nhập scrypt + cấp phiên HttpOnly Cookie & Bearer token' },
          { method: 'POST', path: '/api/auth/register', auth: 'Public', desc: 'Đăng ký tài khoản chủ xe mới (hash scrypt)' },
          { method: 'POST', path: '/api/auth/logout', auth: 'Session', desc: 'Đăng xuất và thu hồi cookie phiên' },
          { method: 'GET', path: '/api/auth/me', auth: 'Session', desc: 'Lấy thông tin người dùng hiện tại' },
          { method: 'GET', path: '/api/lots', auth: 'Public', desc: 'Danh sách bãi đỗ, 24 cảm biến kép và 6 camera LPR' },
          { method: 'GET', path: '/api/state', auth: 'Optional Session', desc: 'Trạng thái đồng bộ đã lọc theo quyền RBAC' },
          { method: 'POST', path: '/api/state/sync', auth: 'Session Required', desc: 'Đồng bộ thay đổi từ client lên server và phát SSE' },
          { method: 'POST', path: '/api/iot/telemetry', auth: 'X-API-Key or Admin Session', desc: 'Nhận gói tin cảm biến từ trường ΔB + siêu âm từ ESP32/Gateway' },
          { method: 'POST', path: '/api/lpr/event', auth: 'X-API-Key or Session', desc: 'Nhận sự kiện nhận diện biển số từ Camera AI LPR (IN/OUT)' },
          { method: 'GET', path: '/api/stream', auth: 'Public', desc: 'Server-Sent Events đồng bộ realtime đa thiết bị' }
        ],
        sampleTelemetry: {
          lotId: 'TPK-MYDINH-01',
          bayId: 'A3',
          magneticDelta: 41.5,
          ultrasonicCm: 59,
          sensorBattery: 95
        },
        sampleLprEvent: {
          lotId: 'TPK-MYDINH-01',
          direction: 'IN',
          plate: '30H-512.68',
          confidence: 98.9,
          bayId: 'AUTO'
        }
      });
    }

    if (req.method === 'POST' && urlPath === '/api/auth/login') {
      if (!checkRateLimit(req, 30, 60000)) {
        return sendJson(res, 429, { ok: false, error: 'Quá nhiều lần thử đăng nhập. Vui lòng chờ 1 phút.' });
      }
      return readJsonBody(req, res, 64 * 1024, (err, body) => {
        if (err) return;
        const idClean = String(body.identifier || '').trim().toLowerCase();
        const pw = String(body.password || '');
        if (!idClean || !pw) {
          return sendJson(res, 400, { ok: false, error: 'Vui lòng nhập tài khoản và mật khẩu.' });
        }
        const user = dbState.users.find(
          (u) => u.phone.toLowerCase() === idClean || u.email.toLowerCase() === idClean
        );
        if (!user || !domain.verifyPassword(pw, user.passwordHash)) {
          return sendJson(res, 401, { ok: false, error: 'Tài khoản hoặc mật khẩu chưa chính xác.' });
        }
        const token = domain.signSessionToken({ uid: user.id, role: user.role }, SESSION_SECRET);
        const cookieVal = setSessionCookie(req, token, Math.floor(domain.SESSION_TTL_MS / 1000));
        return sendJson(
          res,
          200,
          { ok: true, token, user: domain.sanitizeUser(user), revision: dbState.revision },
          { 'Set-Cookie': cookieVal }
        );
      });
    }

    if (req.method === 'POST' && urlPath === '/api/auth/register') {
      if (!checkRateLimit(req, 30, 60000)) {
        return sendJson(res, 429, { ok: false, error: 'Quá nhiều yêu cầu đăng ký. Vui lòng chờ 1 phút.' });
      }
      return readJsonBody(req, res, 64 * 1024, (err, body) => {
        if (err) return;
        const name = String(body.name || '').trim();
        const phone = String(body.phone || '').replace(/\s+/g, '');
        const plate = domain.normalizePlate(body.plate);
        const vehicleModel = String(body.vehicleModel || 'Toyota Vios 1.5G').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');

        if (!name || !phone || !plate || !email || password.length < 6) {
          return sendJson(res, 400, {
            ok: false,
            error: 'Vui lòng điền đầy đủ thông tin và mật khẩu tối thiểu 6 ký tự.'
          });
        }
        if (dbState.users.some((u) => u.phone === phone || u.email.toLowerCase() === email)) {
          return sendJson(res, 409, { ok: false, error: 'Số điện thoại hoặc Gmail đã tồn tại.' });
        }

        const newUser = {
          id: 'u-' + Date.now(),
          role: 'customer',
          name,
          phone,
          email,
          passwordHash: domain.hashPassword(password),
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

        dbState.users.push(newUser);
        dbState.transactions.unshift({
          id: 'TX-' + Math.floor(1000 + Math.random() * 9000),
          userId: newUser.id,
          ts: Date.now(),
          type: 'BONUS',
          method: 'Toyota Welcome',
          title: 'Quà chào mừng thành viên mới Toyota SmartPark',
          amount: 50000,
          status: 'SUCCESS'
        });
        dbState.revision = (Number(dbState.revision) || 1) + 1;
        persistDb();
        broadcastSse('state_sync', {
          revision: dbState.revision,
          updatedAt: Date.now(),
          sourceClientId: body.clientId || null,
          reason: 'user_register'
        });

        const token = domain.signSessionToken({ uid: newUser.id, role: newUser.role }, SESSION_SECRET);
        const cookieVal = setSessionCookie(req, token, Math.floor(domain.SESSION_TTL_MS / 1000));
        return sendJson(
          res,
          201,
          { ok: true, token, user: domain.sanitizeUser(newUser), revision: dbState.revision },
          { 'Set-Cookie': cookieVal }
        );
      });
    }

    if (req.method === 'POST' && urlPath === '/api/auth/logout') {
      const cookieVal = setSessionCookie(req, '', 0);
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookieVal });
    }

    if (req.method === 'GET' && urlPath === '/api/auth/me') {
      const user = getSessionUser(req);
      return sendJson(res, 200, {
        ok: true,
        authenticated: Boolean(user),
        user: user ? domain.sanitizeUser(user) : null
      });
    }

    if (req.method === 'GET' && urlPath === '/api/lots') {
      return sendJson(res, 200, {
        ok: true,
        revision: dbState.revision || 1,
        lots: dbState.lots
      });
    }

    if (req.method === 'GET' && urlPath === '/api/state') {
      const viewer = getSessionUser(req);
      return sendJson(res, 200, {
        ok: true,
        hasState: true,
        revision: dbState.revision || 1,
        state: domain.sanitizeStateForClient(dbState, viewer)
      });
    }

    if (req.method === 'POST' && urlPath === '/api/state/sync') {
      const sessionUser = getSessionUser(req);
      if (!sessionUser) {
        return sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập hợp lệ để đồng bộ trạng thái.' });
      }
      return readJsonBody(req, res, 5 * 1024 * 1024, (err, parsed) => {
        if (err) return;
        if (parsed && parsed.state && typeof parsed.state === 'object') {
          domain.mergeClientStateSync(dbState, parsed.state, sessionUser);
          persistDb();
          broadcastSse('state_sync', {
            revision: dbState.revision,
            updatedAt: Date.now(),
            sourceClientId: parsed.clientId || null,
            reason: 'client_sync'
          });
        }
        return sendJson(res, 200, { ok: true, revision: dbState.revision, timestamp: Date.now() });
      });
    }

    if (req.method === 'POST' && urlPath === '/api/iot/telemetry') {
      const apiKey = String((req.headers && req.headers['x-api-key']) || '');
      const hasValidKey = Boolean(apiKey) && domain.safeEqual(apiKey, IOT_API_KEY);
      const sessionUser = hasValidKey ? null : getSessionUser(req);

      if (!hasValidKey) {
        if (!sessionUser) {
          return sendJson(res, 401, { ok: false, error: 'Thiếu API Key (X-API-Key) hoặc phiên đăng nhập.' });
        }
        if (sessionUser.role !== 'admin') {
          return sendJson(res, 403, { ok: false, error: 'Chỉ quản trị viên NOC hoặc Gateway IoT hợp lệ mới được gửi Telemetry.' });
        }
      }

      return readJsonBody(req, res, 64 * 1024, (err, parsed) => {
        if (err) return;
        const val = domain.validateTelemetryPayload(parsed);
        if (!val.ok) {
          return sendJson(res, 400, { ok: false, error: val.error });
        }
        const result = domain.applyIoTTelemetry(dbState, val.data);
        if (!result.ok) {
          return sendJson(res, result.statusCode || 400, { ok: false, error: result.error });
        }
        persistDb();
        broadcastSse('state_sync', {
          revision: dbState.revision,
          updatedAt: Date.now(),
          sourceClientId: parsed.clientId || 'iot-gateway',
          reason: 'iot_telemetry'
        });
        return sendJson(res, 200, result);
      });
    }

    if (req.method === 'POST' && urlPath === '/api/lpr/event') {
      const apiKey = String((req.headers && req.headers['x-api-key']) || '');
      const hasValidKey = Boolean(apiKey) && domain.safeEqual(apiKey, IOT_API_KEY);
      const sessionUser = hasValidKey ? null : getSessionUser(req);

      if (!hasValidKey && !sessionUser) {
        return sendJson(res, 401, { ok: false, error: 'Thiếu API Key (X-API-Key) hoặc phiên đăng nhập.' });
      }

      return readJsonBody(req, res, 64 * 1024, (err, parsed) => {
        if (err) return;
        const val = domain.validateLprEventPayload(parsed);
        if (!val.ok) {
          return sendJson(res, 400, { ok: false, error: val.error });
        }
        const result = domain.applyLprEvent(dbState, val.data);
        if (result.revision) {
          persistDb();
          broadcastSse('state_sync', {
            revision: dbState.revision,
            updatedAt: Date.now(),
            sourceClientId: parsed.clientId || 'lpr-camera',
            reason: 'lpr_event'
          });
        }
        return sendJson(res, result.ok ? 200 : result.statusCode || 400, result);
      });
    }

    if (req.method === 'GET' && urlPath === '/api/stream') {
      res.writeHead(
        200,
        Object.assign({}, SECURITY_HEADERS, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no'
        })
      );
      if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
      }
      res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, revision: dbState.revision, ts: Date.now() })}\n\n`);
      sseClients.add(res);

      const heartbeat = setInterval(() => {
        try {
          res.write(`event: tick\ndata: ${JSON.stringify({ ts: Date.now(), revision: dbState.revision })}\n\n`);
        } catch (_) {
          clearInterval(heartbeat);
          sseClients.delete(res);
        }
      }, 5000);

      req.on('close', () => {
        clearInterval(heartbeat);
        sseClients.delete(res);
      });
      return;
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      return serveStatic(req.method, req.url || '/', res);
    }

    res.writeHead(405, Object.assign({}, SECURITY_HEADERS, { 'Content-Type': 'text/plain; charset=utf-8' }));
    res.end('Method Not Allowed');
  });

  function closeServer(cb) {
    for (const clientRes of sseClients) {
      try {
        clientRes.end();
      } catch (_) {}
    }
    sseClients.clear();
    server.close(cb);
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }
  }

  return {
    server,
    dbFile: DB_FILE,
    getState: () => dbState,
    close: closeServer
  };
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 8080;
  const app = createAppServer();

  app.server.listen(PORT, '0.0.0.0', () => {
    console.log(`Toyota SmartPark server listening on http://0.0.0.0:${PORT}`);
  });

  function shutdown(signal) {
    console.log(`[server] Received ${signal}, shutting down cleanly...`);
    app.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = { createAppServer };
