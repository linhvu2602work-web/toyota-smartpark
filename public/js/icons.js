(function () {
  'use strict';
  const TPK = (window.TPK = window.TPK || {});

  TPK.toyotaEmblem = function (size) {
    const h = size || 26;
    const w = Math.round(h * 1.52);
    return `<img src="assets/toyota-logo.svg" class="toyota-emblem-img" alt="" aria-hidden="true" width="${w}" height="${h}" style="width:${w}px;height:${h}px" />`;
  };

  const ICON_PATHS = {
    home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z"/>',
    map: '<path d="M9 4l-6 2v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
    camera: '<path d="M4 7h3l2-2h6l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.5"/>',
    wallet: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M16 12h6M18 12h.01"/>',
    car: '<path d="M5 13l2-5h10l2 5"/><rect x="3" y="13" width="18" height="5" rx="2"/><circle cx="7" cy="18" r="1.5"/><circle cx="17" cy="18" r="1.5"/>',
    sensor: '<circle cx="12" cy="12" r="2.5"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9 9 0 0 0 0 13M18.5 5.5a9 9 0 0 1 0 13"/>',
    shield: '<path d="M12 2l8 4v6c0 5-3.4 9.2-8 10-4.6-.8-8-5-8-10V6l8-4z"/><path d="M9 12l2 2 4-4"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.3 3.1-6 7-6s7 2.7 7 6"/><circle cx="17.5" cy="9.5" r="2.5"/><path d="M18 14c2.4.5 4 2.4 4 5"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12"/><path d="M12 8c-1.5-2.5-4.5-2.5-4.5 0S10 8 12 8zm0 0c1.5-2.5 4.5-2.5 4.5 0S14 8 12 8z"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5V5.5z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/>',
    star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.2 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
    help: '<circle cx="12" cy="12" r="9.5"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 1c0 1.8-2.5 2.1-2.5 3.8M12 17.5h.01"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/>',
    bell: '<path d="M6 9a6 6 0 1 1 12 0c0 4 1.8 5.5 2.5 6.5H3.5C4.2 14.5 6 13 6 9z"/><path d="M10 18.5a2 2 0 0 0 4 0"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM19 14v3h2M14 19h4v2M20 19h1v2"/>',
    wrench: '<path d="M14.7 6.3a4.5 4.5 0 0 0-5.4 5.4l-6 6a1.5 1.5 0 0 0 2.1 2.1l6-6a4.5 4.5 0 0 0 5.4-5.4l-2.3 2.3-2.1-2.1 2.3-2.3z"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    eye: '<path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    alert: '<path d="M12 3L2.5 19.5h19L12 3z"/><path d="M12 10v4.5M12 17.5h.01"/>',
    send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>',
    magnet: '<path d="M6 4v7a6 6 0 0 0 12 0V4"/><path d="M6 4h3v7a3 3 0 0 0 6 0V4h3"/>'
  };

  TPK.ic = function (name, cls) {
    const d = ICON_PATHS[name] || ICON_PATHS.sensor;
    return `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  };

  TPK.renderTopDownCarSvg = function (color, isEv) {
    const body = color || '#EB0A1E';
    return `<svg width="68" height="36" viewBox="0 0 68 36" fill="none" aria-hidden="true">
      <rect x="6" y="4" width="56" height="28" rx="9" fill="${body}" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/>
      <rect x="19" y="7.5" width="26" height="21" rx="5" fill="#0F172A" opacity="0.86"/>
      <rect x="24" y="9.5" width="15" height="17" rx="3" fill="${body}" opacity="0.65"/>
      <rect x="7" y="7" width="3" height="6" rx="1.2" fill="#FEF08A"/>
      <rect x="7" y="23" width="3" height="6" rx="1.2" fill="#FEF08A"/>
      <rect x="58" y="8" width="2.5" height="5" rx="1" fill="#F87171"/>
      <rect x="58" y="23" width="2.5" height="5" rx="1" fill="#F87171"/>
      ${isEv ? '<circle cx="31.5" cy="18" r="4" fill="#06B6D4"/><path d="M32 15.5l-2 2.7h1.6l-.4 2.3 2-2.7h-1.6z" fill="#fff"/>' : ''}
    </svg>`;
  };

  TPK.renderLprCameraViewport = function (opts) {
    const o = opts || {};
    const plate = TPK.escHtml(o.plate || '30K-886.99');
    const conf = Number(o.confidence || 98.7).toFixed(1);
    const latency = Math.round(Number(o.latencyMs || 112));
    const camId = TPK.escHtml(o.cameraId || 'CAM-MD-IN');
    const dir = o.direction === 'OUT' ? 'CỔNG RA · EXIT' : 'CỔNG VÀO · ENTRY';
    const barrierState = o.barrier || 'OPEN';
    const isOk = o.status !== 'LOW_CONF' && o.status !== 'BLACKLIST' && o.status !== 'JAMMED';
    const boxColor = o.status === 'BLACKLIST' || o.status === 'JAMMED' ? '#EF4444' : o.status === 'LOW_CONF' ? '#F59E0B' : '#10B981';

    const barrierAngle = barrierState === 'OPEN' ? -68 : barrierState === 'JAMMED' ? -22 : 0;
    const barrierColor = barrierState === 'OPEN' ? '#10B981' : barrierState === 'JAMMED' ? '#F59E0B' : '#EB0A1E';
    const rawPhoto = o.capturedPhoto ? String(o.capturedPhoto) : '';
    const safePhoto = /^data:image\/[a-z0-9.+-]+;base64,/i.test(rawPhoto) ? rawPhoto : '';

    if (safePhoto) {
      return `<div class="lpr-hud">
        <div class="lpr-hud-scan"></div>
        <div class="lpr-hud-top">
          <span><span class="pulse-dot" style="margin-right:6px"></span>${camId} · ${dir} · ẢNH THỰC TẾ</span>
          <span class="mono">${latency} ms · LPR AI</span>
        </div>
        <div class="lpr-photo-stage">
          <img src="${safePhoto}" alt="Ảnh xe qua cổng LPR" />
          <div class="lpr-photo-bbox" style="border-color:${boxColor}">
            <span class="lpr-photo-pill" style="background:${boxColor};color:#090D16">${plate} · OCR ${conf}%</span>
          </div>
          <div class="lpr-photo-hud" style="color:${isOk ? '#34D399' : '#FBBF24'}">
            OCR ${conf}% · ${barrierState === 'OPEN' ? 'BARRIER MỞ' : barrierState === 'JAMMED' ? 'BARRIER KẸT' : 'CHỜ LỆNH'}
          </div>
        </div>
      </div>`;
    }

    return `<div class="lpr-hud">
      <div class="lpr-hud-scan"></div>
      <div class="lpr-hud-top">
        <span><span class="pulse-dot" style="margin-right:6px"></span>${camId} · ${dir}</span>
        <span class="mono">${latency} ms · 30 FPS</span>
      </div>
      <svg viewBox="0 0 360 156" width="100%" style="display:block;border-radius:12px;background:radial-gradient(circle at 50% 45%,#1E293B,#090D16)" aria-label="Camera LPR trực tiếp">
        <!-- Lane lines -->
        <line x1="25" y1="145" x2="105" y2="78" stroke="rgba(148,163,184,0.35)" stroke-width="2" stroke-dasharray="6 5"/>
        <line x1="335" y1="145" x2="255" y2="78" stroke="rgba(148,163,184,0.35)" stroke-width="2" stroke-dasharray="6 5"/>

        <!-- Stylized Toyota Front Silhouette -->
        <g transform="translate(88, 22)">
          <path d="M26 42 L44 12 Q92 4 140 12 L158 42 Z" fill="#1E293B" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>
          <path d="M46 16 Q92 9 138 16 L149 38 L35 38 Z" fill="#0B1220"/>
          <rect x="14" y="40" width="156" height="58" rx="14" fill="#273247" stroke="rgba(255,255,255,0.25)" stroke-width="1.5"/>
          <!-- Headlights -->
          <path d="M22 50 L50 56 L44 66 L20 62 Z" fill="#E0F2FE"/>
          <path d="M162 50 L134 56 L140 66 L164 62 Z" fill="#E0F2FE"/>
          <!-- Toyota Emblem on Grille -->
          <ellipse cx="92" cy="54" rx="11" ry="7" fill="none" stroke="#E2E8F0" stroke-width="2.1"/>
          <ellipse cx="92" cy="54" rx="3.4" ry="7" fill="none" stroke="#CBD5E1" stroke-width="1.6"/>
          <ellipse cx="92" cy="51" rx="7" ry="2.6" fill="none" stroke="#F8FAFC" stroke-width="1.6"/>
          <!-- AI License Plate Bounding Box -->
          <rect x="55" y="69" width="74" height="24" rx="4" fill="#FFFFFF" stroke="${boxColor}" stroke-width="2.6"/>
          <text x="92" y="85" text-anchor="middle" fill="#0F172A" font-family="JetBrains Mono, monospace" font-weight="800" font-size="11.5">${plate}</text>
          <!-- Corner Reticles -->
          <path d="M49 65 H58 M49 65 V74 M135 65 H126 M135 65 V74 M49 97 H58 M49 97 V88 M135 97 H126 M135 97 V88" stroke="${boxColor}" stroke-width="2" fill="none"/>
        </g>

        <!-- Animated Barrier Gate on Right -->
        <g transform="translate(306, 118)">
          <rect x="-10" y="-12" width="20" height="32" rx="4" fill="#334155" stroke="#64748B" stroke-width="1.2"/>
          <circle cx="0" cy="-2" r="4" fill="${barrierColor}"/>
          <g transform="rotate(${barrierAngle})">
            <rect x="-102" y="-5" width="102" height="7" rx="3.5" fill="#F8FAFC" stroke="#1E293B" stroke-width="1"/>
            <rect x="-92" y="-5" width="16" height="7" fill="${barrierColor}"/>
            <rect x="-56" y="-5" width="16" height="7" fill="${barrierColor}"/>
            <rect x="-22" y="-5" width="16" height="7" fill="${barrierColor}"/>
          </g>
        </g>

        <!-- HUD Bottom Overlay -->
        <rect x="10" y="126" width="234" height="22" rx="6" fill="rgba(15,23,42,0.84)" stroke="rgba(255,255,255,0.12)"/>
        <text x="20" y="140" fill="${isOk ? '#34D399' : '#FBBF24'}" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="700">OCR ${conf}% · ${barrierState === 'OPEN' ? 'BARRIER MỞ' : barrierState === 'JAMMED' ? 'BARRIER KẸT' : 'CHỜ LỆNH'}</text>
      </svg>
    </div>`;
  };

  TPK.renderQrSvg = function (payload, size) {
    const s = size || 168;
    const str = String(payload || 'TPKQR-TOYOTA-DEMO');
    const cells = 21;
    let seed = 2166136261;
    for (let i = 0; i < str.length; i++) {
      seed ^= str.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }
    const isFinder = (r, c) =>
      (r < 7 && c < 7) || (r < 7 && c >= cells - 7) || (r >= cells - 7 && c < 7);

    const finderCell = (r, c) => {
      const lr = r < 7 ? r : r - (cells - 7);
      const lc = c < 7 ? c : c - (cells - 7);
      if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
      if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
      return false;
    };

    let rects = '';
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        let on = false;
        if (isFinder(r, c)) {
          on = finderCell(r, c);
        } else {
          const v = Math.abs(Math.imul(seed ^ (r * 31 + c * 17), 2654435761));
          on = (v % 10) < 5;
        }
        if (on) {
          rects += `<rect x="${c}" y="${r}" width="1" height="1" fill="#0F172A"/>`;
        }
      }
    }
    return `<svg width="${s}" height="${s}" viewBox="-1 -1 ${cells + 2} ${cells + 2}" shape-rendering="crispEdges" role="img" aria-label="Mã QR SmartPark">
      <rect x="-1" y="-1" width="${cells + 2}" height="${cells + 2}" fill="#FFFFFF"/>
      ${rects}
    </svg>`;
  };

  TPK.renderRingGauge = function (pct, valueText, subText, color) {
    const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
    const r = 44;
    const c = 2 * Math.PI * r;
    const offset = c - (clamped / 100) * c;
    const stroke = color || '#EB0A1E';
    return `<div style="position:relative;width:118px;height:118px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0">
      <svg width="118" height="118" viewBox="0 0 110 110" style="transform:rotate(-90deg)">
        <circle cx="55" cy="55" r="${r}" fill="none" stroke="rgba(148,163,184,0.18)" stroke-width="10"/>
        <circle cx="55" cy="55" r="${r}" fill="none" stroke="${stroke}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"/>
      </svg>
      <div style="position:absolute;text-align:center">
        <div class="tabular" style="font-family:var(--font-display);font-size:21px;font-weight:800;line-height:1.1">${TPK.escHtml(valueText)}</div>
        <div class="muted" style="font-size:11px;margin-top:2px">${TPK.escHtml(subText)}</div>
      </div>
    </div>`;
  };

  TPK.renderBarChart = function (series, color) {
    const items = series || [];
    if (!items.length) return '';
    const max = Math.max(1, ...items.map((i) => i.value));
    const fill = color || '#EB0A1E';
    const bars = items
      .map((item, idx) => {
        const h = Math.max(6, Math.round((item.value / max) * 92));
        const x = 18 + idx * 46;
        const y = 112 - h;
        return `<g>
          <rect x="${x}" y="${y}" width="24" height="${h}" rx="7" fill="${fill}" opacity="0.88"/>
          <text x="${x + 12}" y="130" text-anchor="middle" fill="var(--muted)" font-size="11" font-weight="600">${TPK.escHtml(item.label)}</text>
        </g>`;
      })
      .join('');
    return `<svg viewBox="0 0 ${Math.max(340, items.length * 46 + 24)} 140" width="100%" style="display:block;max-height:160px">${bars}</svg>`;
  };

  TPK.renderSplineChart = function (series, color) {
    const items = series || [];
    if (items.length < 2) return '';
    const w = 440;
    const h = 148;
    const padX = 24;
    const padY = 18;
    const max = Math.max(1, ...items.map((i) => i.value));
    const pts = items.map((item, idx) => {
      const x = padX + (idx / (items.length - 1)) * (w - padX * 2);
      const y = h - 28 - (item.value / max) * (h - padY - 34);
      return { x, y, label: item.label, value: item.value };
    });

    let line = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const cx = (pts[i].x + pts[i + 1].x) / 2;
      line += ` C ${cx} ${pts[i].y}, ${cx} ${pts[i + 1].y}, ${pts[i + 1].x} ${pts[i + 1].y}`;
    }
    const area = `${line} L ${pts[pts.length - 1].x} ${h - 24} L ${pts[0].x} ${h - 24} Z`;
    const stroke = color || '#5B8CFF';

    const labels = pts
      .map((p) => `<circle cx="${p.x}" cy="${p.y}" r="4" fill="${stroke}" stroke="#fff" stroke-width="1.5"/>
        <text x="${p.x}" y="${h - 6}" text-anchor="middle" fill="var(--muted)" font-size="11" font-weight="600">${TPK.escHtml(p.label)}</text>`)
      .join('');

    return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block;max-height:175px">
      <defs>
        <linearGradient id="tpkAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${stroke}" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="${stroke}" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      <path d="${area}" fill="url(#tpkAreaGrad)"/>
      <path d="${line}" fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round"/>
      ${labels}
    </svg>`;
  };

  TPK.renderDualSensorChart = function (history) {
    const pts = history || [];
    if (pts.length < 2) return '<div class="muted" style="font-size:12px">Đang thu thập tín hiệu cảm biến...</div>';
    const w = 440;
    const h = 148;
    const padX = 16;
    const padTop = 14;
    const plotH = 104;

    const magPath = pts
      .map((p, idx) => {
        const x = padX + (idx / (pts.length - 1)) * (w - padX * 2);
        const y = padTop + plotH - Math.min(60, Math.max(0, p.deltaB)) / 60 * plotH;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');

    const ultraPath = pts
      .map((p, idx) => {
        const x = padX + (idx / (pts.length - 1)) * (w - padX * 2);
        const y = padTop + plotH - Math.min(250, Math.max(0, p.distCm)) / 250 * plotH;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');

    return `<div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:11.5px;margin-bottom:8px">
        <span style="display:inline-flex;align-items:center;gap:6px"><span style="width:10px;height:3px;background:#EB0A1E;display:inline-block;border-radius:2px"></span>Từ trường ΔB (µT)</span>
        <span style="display:inline-flex;align-items:center;gap:6px"><span style="width:10px;height:3px;background:#06B6D4;display:inline-block;border-radius:2px"></span>Siêu âm d (cm)</span>
      </div>
      <svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block;max-height:152px">
        <line x1="${padX}" y1="${padTop + plotH * 0.5}" x2="${w - padX}" y2="${padTop + plotH * 0.5}" stroke="rgba(148,163,184,0.2)" stroke-dasharray="4 4"/>
        <path d="${magPath}" fill="none" stroke="#EB0A1E" stroke-width="2.5" stroke-linecap="round"/>
        <path d="${ultraPath}" fill="none" stroke="#06B6D4" stroke-width="2.5" stroke-linecap="round"/>
        <text x="${padX}" y="138" fill="var(--muted)" font-size="10.5">-50s</text>
        <text x="${w / 2}" y="138" text-anchor="middle" fill="var(--muted)" font-size="10.5">Chuỗi hợp nhất cảm biến kép</text>
        <text x="${w - padX}" y="138" text-anchor="end" fill="var(--ok)" font-size="10.5" font-weight="700">Live</text>
      </svg>
    </div>`;
  };
})();
