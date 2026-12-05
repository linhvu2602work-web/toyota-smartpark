'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const domain = require('../lib/domain');
const { createAppServer } = require('../server');

function requestHttp(port, method, reqPath, opts) {
  const options = opts || {};
  const payload = options.body !== undefined ? JSON.stringify(options.body) : null;
  const headers = Object.assign({}, options.headers || {});
  if (payload !== null) {
    headers['Content-Type'] = 'application/json';
    headers['Content-Length'] = Buffer.byteLength(payload);
  }

  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        headers
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = raw ? JSON.parse(raw) : null;
          } catch (_) {}
          resolve({ status: res.statusCode, headers: res.headers, raw, json });
        });
      }
    );
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

function extractCookiePair(setCookieHeaders, cookieName) {
  const list = Array.isArray(setCookieHeaders) ? setCookieHeaders : setCookieHeaders ? [setCookieHeaders] : [];
  for (let i = 0; i < list.length; i++) {
    const firstPart = String(list[i]).split(';')[0].trim();
    if (firstPart.startsWith(cookieName + '=')) {
      return firstPart;
    }
  }
  return '';
}

test('domain: normalizePlate formats plates consistently', () => {
  assert.equal(domain.normalizePlate(' 30k - 886.99 '), '30K-886.99');
  assert.equal(domain.normalizePlate('30h 512.68'), '30H512.68');
  assert.equal(domain.normalizePlate(null), '');
});

test('domain: evaluateBayFusion handles all 5 fusion states and reserved expiry', () => {
  const cfg = { magThreshold: 28, ultraThreshold: 130 };
  const now = 1_700_000_000_000;

  const avail = domain.evaluateBayFusion({ fusionState: 'AVAILABLE', magneticDelta: 1.2, ultrasonicCm: 220 }, cfg, now);
  assert.equal(avail.fusionState, 'AVAILABLE');
  assert.equal(avail.ledColor, 'green');

  const occ = domain.evaluateBayFusion({ fusionState: 'AVAILABLE', magneticDelta: 39.5, ultrasonicCm: 62 }, cfg, now);
  assert.equal(occ.fusionState, 'OCCUPIED');
  assert.equal(occ.ledColor, 'red');
  assert.equal(occ.fusionConfidence, 99);

  const mismatchMag = domain.evaluateBayFusion({ fusionState: 'AVAILABLE', magneticDelta: 35.0, ultrasonicCm: 215 }, cfg, now);
  assert.equal(mismatchMag.fusionState, 'MISMATCH');
  assert.equal(mismatchMag.ledColor, 'orange');

  const mismatchUltra = domain.evaluateBayFusion({ fusionState: 'AVAILABLE', magneticDelta: 2.0, ultrasonicCm: 80 }, cfg, now);
  assert.equal(mismatchUltra.fusionState, 'MISMATCH');
  assert.equal(mismatchUltra.ledColor, 'orange');

  const activeRes = domain.evaluateBayFusion(
    { fusionState: 'RESERVED', reservedByUserId: 'u-minh', reservedUntil: now + 60_000, magneticDelta: 0.5, ultrasonicCm: 220 },
    cfg,
    now
  );
  assert.equal(activeRes.fusionState, 'RESERVED');
  assert.equal(activeRes.ledColor, 'amber');

  const expiredRes = domain.evaluateBayFusion(
    { fusionState: 'RESERVED', reservedByUserId: 'u-minh', reservedUntil: now - 1000, magneticDelta: 0.5, ultrasonicCm: 220 },
    cfg,
    now
  );
  assert.equal(expiredRes.fusionState, 'AVAILABLE');
  assert.equal(expiredRes.reservedByUserId, null);

  const maint = domain.evaluateBayFusion({ fusionState: 'MAINTENANCE', magneticDelta: 40, ultrasonicCm: 60 }, cfg, now);
  assert.equal(maint.fusionState, 'MAINTENANCE');
  assert.equal(maint.ledColor, 'gray');
});

test('domain: calculateFee computes grace period, hourly rates, Toyota discount, tier & vouchers', () => {
  const cfg = { freeMinutes: 15, firstHourFee: 20000, nextHourFee: 15000, toyotaDiscountPct: 15 };
  const vouchers = [
    { code: 'LPRFREE', type: 'fixed', amount: 15000, maxCap: 15000, active: true },
    { code: 'HYBRID20', type: 'percent', amount: 20, maxCap: 40000, active: true }
  ];
  const camrySilver = { vehicleModel: 'Toyota Camry 2.5Q', points: 180 };

  const grace = domain.calculateFee(10 * 60000, camrySilver, cfg, vouchers, '');
  assert.equal(grace.baseFee, 0);
  assert.equal(grace.finalFee, 0);

  // 90 minutes -> 2 hours -> base = 20000 + 15000 = 35000
  // Toyota 15% = 5250 -> 29750; Silver 5% of 29750 = 1488 -> 28262
  const twoHours = domain.calculateFee(90 * 60000, camrySilver, cfg, vouchers, '');
  assert.equal(twoHours.baseFee, 35000);
  assert.equal(twoHours.toyotaDiscount, 5250);
  assert.equal(twoHours.tierDiscount, 1488);
  assert.equal(twoHours.finalFee, 28262);

  const fixedVoucher = domain.calculateFee(90 * 60000, camrySilver, cfg, vouchers, 'LPRFREE');
  assert.equal(fixedVoucher.voucherDiscount, 15000);
  assert.equal(fixedVoucher.finalFee, 13262);

  const pctVoucher = domain.calculateFee(90 * 60000, camrySilver, cfg, vouchers, 'HYBRID20');
  assert.equal(pctVoucher.voucherDiscount, Math.round((28262 * 20) / 100));
});

test('domain: scrypt password hashing and HMAC session tokens reject tampering & expiry', () => {
  const hashed = domain.hashPassword('123456');
  assert.ok(hashed.startsWith('scrypt$'));
  assert.equal(domain.verifyPassword('123456', hashed), true);
  assert.equal(domain.verifyPassword('wrongpw', hashed), false);
  assert.equal(domain.verifyPassword('123456', 'plaintext'), false);

  const secret = 'UNIT-TEST-SECRET-KEY-TOYOTA-2026';
  const token = domain.signSessionToken({ uid: 'u-minh', role: 'customer' }, secret, 60_000);
  const verified = domain.verifySessionToken(token, secret);
  assert.equal(verified.uid, 'u-minh');
  assert.equal(verified.role, 'customer');

  const tampered = token.slice(0, -2) + 'xx';
  assert.equal(domain.verifySessionToken(tampered, secret), null);

  const expired = domain.signSessionToken({ uid: 'u-minh', role: 'customer' }, secret, -5000);
  assert.equal(domain.verifySessionToken(expired, secret), null);
});

test('domain: payload validators reject out-of-range inputs', () => {
  assert.equal(domain.validateTelemetryPayload({ lotId: 'TPK-MYDINH-01', bayId: 'A3', magneticDelta: 42.5, ultrasonicCm: 220 }).ok, true);
  assert.equal(domain.validateTelemetryPayload({ lotId: 'TPK-MYDINH-01', bayId: 'A3', magneticDelta: 9999, ultrasonicCm: 50 }).ok, false);
  assert.equal(domain.validateTelemetryPayload({ lotId: '', bayId: 'A3', magneticDelta: 10, ultrasonicCm: 50 }).ok, false);

  assert.equal(domain.validateLprEventPayload({ lotId: 'TPK-MYDINH-01', direction: 'IN', plate: '30H-512.68' }).ok, true);
  assert.equal(domain.validateLprEventPayload({ lotId: 'TPK-MYDINH-01', direction: 'SIDE', plate: '30H-512.68' }).ok, false);
  assert.equal(domain.validateLprEventPayload({ lotId: 'TPK-MYDINH-01', direction: 'IN', plate: '12' }).ok, false);
});

test('server integration: auth, RBAC sync, IoT telemetry, and LPR IN/OUT lifecycle', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tpk-test-'));
  const app = createAppServer({
    dataDir: tmpDir,
    iotApiKey: 'TEST-IOT-KEY',
    sessionSecret: 'TEST-SESSION-SECRET-32CHARS-MINIMUM'
  });

  try {
    await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
    const port = app.server.address().port;

    // 1. Health & Docs
    const health = await requestHttp(port, 'GET', '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.ok, true);
    assert.equal(health.json.mode, 'node-sse');

    const headHealth = await requestHttp(port, 'HEAD', '/api/health');
    assert.equal(headHealth.status, 200);
    assert.equal(headHealth.raw, '');

    const docs = await requestHttp(port, 'GET', '/api/docs');
    assert.equal(docs.status, 200);
    assert.ok(Array.isArray(docs.json.endpoints));

    // 2. Auth Login
    const badLogin = await requestHttp(port, 'POST', '/api/auth/login', {
      body: { identifier: '0912345678', password: 'bad-password' }
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await requestHttp(port, 'POST', '/api/auth/login', {
      body: { identifier: '0912345678', password: '123456' }
    });
    assert.equal(goodLogin.status, 200);
    assert.equal(goodLogin.json.user.id, 'u-minh');
    assert.equal('passwordHash' in goodLogin.json.user, false);
    const setCookieHeader = String((goodLogin.headers['set-cookie'] || [])[0] || '');
    assert.ok(setCookieHeader.includes('HttpOnly'));
    const cookiePair = extractCookiePair(goodLogin.headers['set-cookie'], 'tpk_session');
    assert.ok(cookiePair.startsWith('tpk_session='));

    // 3. State Sync authorization & RBAC guard
    const unauthSync = await requestHttp(port, 'POST', '/api/state/sync', {
      body: { clientId: 'cli-unauth', state: {} }
    });
    assert.equal(unauthSync.status, 401);

    const tamperedState = domain.sanitizeStateForClient(app.getState(), goodLogin.json.user);
    const selfUser = tamperedState.users.find((u) => u.id === 'u-minh');
    selfUser.role = 'admin';
    const authSync = await requestHttp(port, 'POST', '/api/state/sync', {
      headers: { Cookie: cookiePair },
      body: { clientId: 'cli-test', state: tamperedState }
    });
    assert.equal(authSync.status, 200);
    const dbSelf = app.getState().users.find((u) => u.id === 'u-minh');
    assert.equal(dbSelf.role, 'customer');
    assert.ok(dbSelf.passwordHash.startsWith('scrypt$'));

    // 4. IoT Telemetry Ingestion
    const badKeyTel = await requestHttp(port, 'POST', '/api/iot/telemetry', {
      headers: { 'X-API-Key': 'WRONG-KEY' },
      body: { lotId: 'TPK-MYDINH-01', bayId: 'A3', magneticDelta: 42.5, ultrasonicCm: 220 }
    });
    assert.equal(badKeyTel.status, 401);

    const badRangeTel = await requestHttp(port, 'POST', '/api/iot/telemetry', {
      headers: { 'X-API-Key': 'TEST-IOT-KEY' },
      body: { lotId: 'TPK-MYDINH-01', bayId: 'A3', magneticDelta: 9999, ultrasonicCm: 220 }
    });
    assert.equal(badRangeTel.status, 400);

    const goodTel = await requestHttp(port, 'POST', '/api/iot/telemetry', {
      headers: { 'X-API-Key': 'TEST-IOT-KEY' },
      body: { lotId: 'TPK-MYDINH-01', bayId: 'A3', magneticDelta: 42.5, ultrasonicCm: 220 }
    });
    assert.equal(goodTel.status, 200);
    assert.equal(goodTel.json.fusionState, 'MISMATCH');
    assert.equal(fs.existsSync(app.dbFile), true);

    // Calibrate A3 back to AVAILABLE so LPR IN can take an available slot cleanly
    await requestHttp(port, 'POST', '/api/iot/telemetry', {
      headers: { 'X-API-Key': 'TEST-IOT-KEY' },
      body: { lotId: 'TPK-MYDINH-01', bayId: 'A3', magneticDelta: 0.4, ultrasonicCm: 223 }
    });

    // 5. LPR Gate IN -> OUT billing cycle
    const lprIn = await requestHttp(port, 'POST', '/api/lpr/event', {
      headers: { 'X-API-Key': 'TEST-IOT-KEY' },
      body: { lotId: 'TPK-MYDINH-01', direction: 'IN', plate: '30H-512.68', confidence: 98.8, bayId: 'A3' }
    });
    assert.equal(lprIn.status, 200);
    assert.equal(lprIn.json.bayId, 'A3');
    assert.equal(lprIn.json.barrier, 'OPEN');

    const linhUser = app.getState().users.find((u) => u.id === 'u-linh');
    const visitsBeforeOut = linhUser.totalVisits;
    const lprOut = await requestHttp(port, 'POST', '/api/lpr/event', {
      headers: { 'X-API-Key': 'TEST-IOT-KEY' },
      body: { lotId: 'TPK-MYDINH-01', direction: 'OUT', plate: '30H-512.68', confidence: 98.4 }
    });
    assert.equal(lprOut.status, 200);
    assert.equal(lprOut.json.direction, 'OUT');
    assert.equal(linhUser.totalVisits, visitsBeforeOut + 1);
  } finally {
    await new Promise((resolve) => app.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
