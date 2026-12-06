(function () {
  'use strict';
  const TPK = (window.TPK = window.TPK || {});

  TPK.AdminViews = {
    home(state) {
      const totalLots = state.lots.length;
      const onlineLots = state.lots.filter((l) => l.status === 'ONLINE').length;
      const allBays = state.lots.flatMap((l) => l.bays);
      const availCount = allBays.filter((b) => b.fusionState === 'AVAILABLE').length;
      const occCount = allBays.filter((b) => b.fusionState === 'OCCUPIED').length;
      const resCount = allBays.filter((b) => b.fusionState === 'RESERVED').length;
      const faultCount = allBays.filter((b) => b.fusionState === 'MISMATCH' || b.fusionState === 'MAINTENANCE').length;
      const openAlerts = state.alerts.filter((a) => a.status !== 'RESOLVED').length;
      const weekRev = state.revenueSeries.reduce((sum, x) => sum + x.value, 0);
      const avgConf = state.lprLogs.length
        ? (state.lprLogs.reduce((s, x) => s + Number(x.confidence || 98), 0) / state.lprLogs.length).toFixed(1)
        : '98.5';
      const occPct = Math.round((occCount / Math.max(1, allBays.length)) * 100);
      const latencies = state.lots.map((l) => Number(l.gatewayLatencyMs || 25));
      const minLat = Math.min(...latencies);
      const maxLat = Math.max(...latencies);
      const pctOf = (n) => Math.round((n / Math.max(1, allBays.length)) * 100);

      return `
        <div class="hero-banner noc-hero">
          <div class="noc-hero-copy">
            <div class="noc-hero-badge">
              ${TPK.toyotaEmblem(16)} TOYOTA SMARTPARK · TRUNG TÂM ĐIỀU HÀNH NOC
            </div>
            <h2 style="font-size:clamp(22px,2.5vw,30px);font-weight:800">Giám sát ${onlineLots}/${totalLots} Bãi đỗ · ${allBays.length} Cảm biến kép</h2>
            <p style="opacity:0.9;font-size:13.5px;margin-top:6px;max-width:600px">
              Hiện có <strong>${availCount} ô trống</strong>, <strong>${occCount} xe đang đỗ</strong>, <strong>${openAlerts} cảnh báo mở</strong> · Camera LPR OCR trung bình <strong>${avgConf}%</strong>.
            </p>
            <div class="noc-hero-chips">
              <span class="noc-chip">OCR TB: <strong>${avgConf}%</strong></span>
              <span class="noc-chip">Gateway: <strong>${minLat}–${maxLat} ms</strong></span>
              <span class="noc-chip">Sẵn sàng: <strong>${availCount}/${allBays.length} ô</strong></span>
            </div>
          </div>
          <div class="noc-hero-right">
            <div class="noc-hero-gauge">
              ${TPK.renderRingGauge(occPct, `${occPct}%`, 'Lấp đầy', '#38BDF8')}
            </div>
            <div class="noc-hero-actions">
              <button type="button" class="btn btn-secondary" style="background:rgba(255,255,255,0.16);color:#fff;border-color:rgba(255,255,255,0.28)" data-nav="sensors">${TPK.ic('sensor', 'ic-sm')} Đội cảm biến &amp; LPR</button>
              <button type="button" class="btn btn-primary" data-nav="operations">${TPK.ic('shield', 'ic-sm')} Giám sát &amp; Sự cố</button>
            </div>
          </div>
        </div>

        <div class="kpi-grid-4">
          <div class="kpi-card kpi-accent-blue">
            <div class="kpi-top"><span>Doanh thu 7 ngày</span><span class="kpi-ic">${TPK.ic('wallet', 'ic-sm')}</span></div>
            <div class="kpi-val tabular">${TPK.fmtMoney(weekRev)}</div>
            <div class="kpi-foot">Tự động qua Ví Toyota Pay</div>
          </div>
          <div class="kpi-card kpi-accent-violet">
            <div class="kpi-top"><span>Lượt nhận diện LPR</span><span class="kpi-ic" style="background:var(--violet-soft);color:var(--violet)">${TPK.ic('camera', 'ic-sm')}</span></div>
            <div class="kpi-val tabular">${state.lprLogs.length} lượt</div>
            <div class="kpi-foot">OCR trung bình ${avgConf}%</div>
          </div>
          <div class="kpi-card kpi-accent-emerald">
            <div class="kpi-top"><span>Tỷ lệ lấp đầy mạng lưới</span><span class="kpi-ic" style="background:var(--ok-soft);color:var(--ok)">${TPK.ic('car', 'ic-sm')}</span></div>
            <div class="kpi-val tabular">${occPct}%</div>
            <div class="kpi-mini-bar"><span style="width:${occPct}%"></span></div>
            <div class="kpi-foot">${occCount}/${allBays.length} ô đang có xe</div>
          </div>
          <div class="kpi-card ${openAlerts ? 'kpi-accent-danger' : 'kpi-accent-emerald'}">
            <div class="kpi-top"><span>Cảnh báo chưa xử lý</span><span class="kpi-ic" style="background:${openAlerts ? 'var(--danger-soft)' : 'var(--ok-soft)'};color:${openAlerts ? 'var(--danger)' : 'var(--ok)'}">${TPK.ic('alert', 'ic-sm')}</span></div>
            <div class="kpi-val tabular ${openAlerts ? 'text-danger' : 'text-ok'}">${openAlerts} sự cố</div>
            <div class="kpi-foot">${faultCount} ô lệch CB / bảo trì</div>
          </div>
        </div>

        <div class="bento-2-wide">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">${TPK.ic('wallet')} Biểu đồ doanh thu 7 ngày toàn mạng lưới</h3>
                <p class="card-sub">Cập nhật tức thì mỗi khi có xe thanh toán qua cổng LPR Ra</p>
              </div>
              <span class="pill pill-primary">VNĐ</span>
            </div>
            ${TPK.renderSplineChart(state.revenueSeries, '#5B8CFF')}
          </div>

          <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
            <div>
              <div class="card-head">
                <div>
                  <h3 class="card-title">${TPK.ic('sensor')} Phân bổ ${allBays.length} ô cảm biến kép</h3>
                  <p class="card-sub">Tổng hợp trạng thái trên toàn 3 bãi đỗ Toyota</p>
                </div>
                <span class="pill tabular">${allBays.length} node</span>
              </div>
              <div class="bay-dist-bar" title="Tỷ lệ trạng thái 24 ô đỗ">
                ${availCount ? `<span class="seg-avail" style="flex:${availCount}"></span>` : ''}
                ${occCount ? `<span class="seg-occ" style="flex:${occCount}"></span>` : ''}
                ${resCount ? `<span class="seg-res" style="flex:${resCount}"></span>` : ''}
                ${faultCount ? `<span class="seg-fault" style="flex:${faultCount}"></span>` : ''}
              </div>
              <div class="list-stack" style="margin-top:10px">
                <div class="list-row" style="padding:9px 12px"><span>Sẵn sàng (LED Xanh)</span><strong class="text-ok tabular">${availCount} ô · ${pctOf(availCount)}%</strong></div>
                <div class="list-row" style="padding:9px 12px"><span>Đang đỗ (LED Đỏ)</span><strong class="text-danger tabular">${occCount} ô · ${pctOf(occCount)}%</strong></div>
                <div class="list-row" style="padding:9px 12px"><span>Giữ chỗ (LED Vàng)</span><strong class="text-warn tabular">${resCount} ô · ${pctOf(resCount)}%</strong></div>
                <div class="list-row" style="padding:9px 12px"><span>Lệch CB / Bảo trì</span><strong class="tabular">${faultCount} ô · ${pctOf(faultCount)}%</strong></div>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">
              <button type="button" class="btn btn-secondary btn-sm" data-nav="operations">Mô phỏng sự cố</button>
              <button type="button" class="btn btn-secondary btn-sm" data-nav="customers">Khách hàng &amp; CSV</button>
            </div>
          </div>
        </div>

        <div class="bento-3">
          ${state.lots
            .map((lot) => {
              const av = lot.bays.filter((b) => b.fusionState === 'AVAILABLE').length;
              const oc = lot.bays.filter((b) => b.fusionState === 'OCCUPIED').length;
              const lotOccPct = Math.round((oc / Math.max(1, lot.bays.length)) * 100);
              const camIn = lot.cameras[0];
              return `<div class="card card-hover ${lot.status === 'ONLINE' ? 'lot-card-online' : 'lot-card-offline'}" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
                <div>
                  <div class="card-head" style="margin-bottom:12px">
                    <div>
                      <h4 style="font-size:15px;font-weight:800">${TPK.escHtml(lot.name)}</h4>
                      <div class="muted" style="font-size:12px">Gateway ${lot.gatewayLatencyMs}ms · ${lot.bays.length} ô kép</div>
                    </div>
                    <span class="pill ${lot.status === 'ONLINE' ? 'pill-ok' : 'pill-danger'}">${lot.status}</span>
                  </div>
                  <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:6px">
                    <span class="muted">Độ lấp đầy trạm</span>
                    <strong class="tabular">${lotOccPct}% (${oc}/${lot.bays.length})</strong>
                  </div>
                  <div class="progress-track" style="height:6px;margin-bottom:12px"><div class="progress-fill" style="width:${lotOccPct}%"></div></div>
                  <div class="lot-mini-grid">
                    ${lot.bays
                      .map(
                        (b) => `<button type="button" class="lot-mini-cell" data-action="inspect-bay" data-lot="${lot.id}" data-bay="${b.id}" title="${b.id}: ${b.fusionState} (Bấm chẩn đoán node)" style="background:${
                          b.fusionState === 'AVAILABLE'
                            ? 'var(--ok-soft)'
                            : b.fusionState === 'OCCUPIED'
                            ? 'var(--danger-soft)'
                            : 'var(--warn-soft)'
                        };color:${b.fusionState === 'AVAILABLE' ? 'var(--ok)' : b.fusionState === 'OCCUPIED' ? 'var(--danger)' : 'var(--warn)'}">${b.id}</button>`
                      )
                      .join('')}
                  </div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px">
                  <span>Trống: <strong>${av}</strong> · Đỗ: <strong>${oc}</strong> · LPR: <strong>${camIn ? camIn.lastConf : 98}%</strong></span>
                  <button type="button" class="btn btn-secondary btn-xs" data-action="open-lot" data-lot="${lot.id}">Sơ đồ</button>
                </div>
              </div>`;
            })
            .join('')}
        </div>
      `;
    },

    lots(state) {
      return `
        ${TPK.SharedViews.renderNetworkMapAndSchematic(state, { isAdmin: true })}
      `;
    },

    sensors(state) {
      const ui = TPK.Engine.getUi();
      const allBays = state.lots.flatMap((l) => l.bays.map((b) => ({ lot: l, bay: b })));
      const allCams = state.lots.flatMap((l) => l.cameras.map((c) => ({ lot: l, cam: c })));
      const okBays = allBays.filter((x) => x.bay.fusionState === 'AVAILABLE' || x.bay.fusionState === 'OCCUPIED' || x.bay.fusionState === 'RESERVED').length;
      const badBays = allBays.length - okBays;
      const sensorFilter = ui.sensorLotFilter || 'ALL';
      const filteredBays = allBays.filter(({ lot, bay }) => {
        if (sensorFilter === 'ALL') return true;
        if (sensorFilter === 'FAULT') return bay.fusionState === 'MISMATCH' || bay.fusionState === 'MAINTENANCE';
        return lot.id === sensorFilter;
      });
      const defaultLot = state.lots[0];
      const defaultBays = defaultLot ? defaultLot.bays : [];
      const lastResp = ui.lastIoTResponse;

      return `
        <div class="kpi-grid-4">
          <div class="kpi-card kpi-accent-blue"><div class="kpi-top"><span>Tổng node cảm biến kép</span><span class="kpi-ic">${TPK.ic('sensor', 'ic-sm')}</span></div><div class="kpi-val tabular">${allBays.length} node</div><div class="kpi-foot">AMR Từ trường + Siêu âm 40kHz</div></div>
          <div class="kpi-card kpi-accent-emerald"><div class="kpi-top"><span>Đồng thuận Sensor Fusion</span><span class="kpi-ic" style="background:var(--ok-soft);color:var(--ok)">${TPK.ic('check', 'ic-sm')}</span></div><div class="kpi-val tabular text-ok">${okBays}/${allBays.length}</div><div class="kpi-foot">Độ chính xác trung bình 99.1%</div></div>
          <div class="kpi-card kpi-accent-warn"><div class="kpi-top"><span>Node lệch / Bảo trì</span><span class="kpi-ic" style="background:var(--warn-soft);color:var(--warn)">${TPK.ic('alert', 'ic-sm')}</span></div><div class="kpi-val tabular ${badBays ? 'text-warn' : ''}">${badBays}</div><div class="kpi-foot">Cần hiệu chuẩn từ trường</div></div>
          <div class="kpi-card kpi-accent-violet"><div class="kpi-top"><span>Camera LPR AI</span><span class="kpi-ic" style="background:var(--violet-soft);color:var(--violet)">${TPK.ic('camera', 'ic-sm')}</span></div><div class="kpi-val tabular">${allCams.length}/${allCams.length}</div><div class="kpi-foot">Độ trễ 105–125 ms @ 30 FPS</div></div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('camera')} Trạng thái Camera LPR &amp; Điều khiển Barrier trực tiếp</h3>
              <p class="card-sub">Điều khiển Mở / Đóng / Khóa khẩn cấp từng làn cổng từ xa</p>
            </div>
            <span class="pill pill-ev tabular">${allCams.length} làn cổng</span>
          </div>
          <div class="bento-3">
            ${allCams
              .map(
                ({ lot, cam }) => `<div class="cam-unit-card">
                  <div class="cam-unit-head">
                    <span class="cam-live-badge"><span class="pulse-dot ${cam.barrier === 'LOCKED' || cam.barrier === 'JAMMED' ? 'danger' : ''}"></span> <strong>${cam.id}</strong></span>
                    <span class="pill ${cam.barrier === 'OPEN' ? 'pill-ok' : cam.barrier === 'JAMMED' ? 'pill-warn' : cam.barrier === 'LOCKED' ? 'pill-danger' : ''}">${cam.barrier}</span>
                  </div>
                  <div class="muted" style="font-size:12px">${TPK.escHtml(lot.shortName)} · ${TPK.escHtml(cam.label)}</div>
                  <div class="cam-plate-row">
                    <span class="cam-plate-chip">${TPK.escHtml(cam.lastPlate)}</span>
                    <span class="pill ${cam.lastConf >= state.config.lprMinConfidence ? 'pill-ok' : 'pill-warn'} tabular" style="padding:2px 8px;font-size:11px">${cam.lastConf}% OCR</span>
                  </div>
                  <div class="cam-conf-bar"><span style="width:${Math.min(100, Number(cam.lastConf || 98))}%"></span></div>
                  <div class="cam-ctrl-bar">
                    <button type="button" class="btn btn-outline-ok btn-xs" data-action="barrier-ctrl" data-lot="${lot.id}" data-cam="${cam.id}" data-bact="OPEN">Mở</button>
                    <button type="button" class="btn btn-secondary btn-xs" data-action="barrier-ctrl" data-lot="${lot.id}" data-cam="${cam.id}" data-bact="CLOSED">Đóng</button>
                    <button type="button" class="btn btn-outline-danger btn-xs" data-action="barrier-ctrl" data-lot="${lot.id}" data-cam="${cam.id}" data-bact="LOCKED">Khóa</button>
                  </div>
                </div>`
              )
              .join('')}
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('sensor')} Bảng Telemetry 24 node cảm biến Từ trường &amp; Siêu âm</h3>
              <p class="card-sub">Giám sát trực tiếp ΔB, khoảng cách siêu âm, độ tin cậy Fusion và hiệu chuẩn từng ô</p>
            </div>
            <span class="pill pill-ok tabular">${filteredBays.length}/${allBays.length} node</span>
          </div>
          <div class="filter-chip-row" style="margin-bottom:14px">
            <button type="button" class="filter-chip ${sensorFilter === 'ALL' ? 'is-active' : ''}" data-action="filter-sensor-lot" data-filter="ALL">Tất cả (${allBays.length})</button>
            ${state.lots
              .map(
                (l) => `<button type="button" class="filter-chip ${sensorFilter === l.id ? 'is-active' : ''}" data-action="filter-sensor-lot" data-filter="${l.id}">${TPK.escHtml(l.shortName)} (${l.bays.length})</button>`
              )
              .join('')}
            <button type="button" class="filter-chip ${sensorFilter === 'FAULT' ? 'is-active' : ''}" data-action="filter-sensor-lot" data-filter="FAULT">Lệch / Bảo trì (${badBays})</button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Bãi đỗ</th><th>Ô</th><th>Khu</th><th>Từ trường ΔB</th><th>Siêu âm</th><th>Pin</th><th>Fusion</th><th>Biển số</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
              <tbody>
                ${
                  filteredBays.length
                    ? filteredBays
                        .map(
                          ({ lot, bay }) => `<tr>
                            <td>${TPK.escHtml(lot.shortName)}</td>
                            <td class="mono"><strong>${bay.id}</strong></td>
                            <td>${bay.zone}</td>
                            <td class="mono" data-live="bay-mag-${lot.id}-${bay.id}">ΔB ${bay.magneticDelta.toFixed(1)}µT</td>
                            <td class="mono" data-live="bay-ultra-${lot.id}-${bay.id}">${bay.ultrasonicCm} cm</td>
                            <td class="tabular"><span class="pill ${bay.sensorBattery < 25 ? 'pill-danger' : 'pill-ok'}" style="padding:2px 7px;font-size:11px">${bay.sensorBattery}%</span></td>
                            <td class="tabular">${bay.fusionConfidence}%</td>
                            <td>${bay.plate ? `<span class="bay-plate">${TPK.escHtml(bay.plate)}</span>` : '<span class="muted">—</span>'}</td>
                            <td><span class="pill ${bay.fusionState === 'AVAILABLE' ? 'pill-ok' : bay.fusionState === 'OCCUPIED' ? 'pill-danger' : 'pill-warn'}">${bay.fusionState}</span></td>
                            <td>
                              <div style="display:flex;gap:6px">
                                <button type="button" class="btn btn-secondary btn-xs" data-action="calibrate-bay" data-lot="${lot.id}" data-bay="${bay.id}">Hiệu chuẩn</button>
                                <button type="button" class="btn btn-secondary btn-xs" data-action="toggle-maint" data-lot="${lot.id}" data-bay="${bay.id}" data-maint="${bay.fusionState === 'MAINTENANCE' ? '0' : '1'}">${bay.fusionState === 'MAINTENANCE' ? 'Mở lại' : 'Bảo trì'}</button>
                              </div>
                            </td>
                          </tr>`
                        )
                        .join('')
                    : '<tr><td colspan="10" style="text-align:center;padding:24px" class="muted">Không có node nào thuộc bộ lọc hiện tại.</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('bolt')} Cổng REST API Phần cứng IoT &amp; Camera LPR (ESP32 / Gateway)</h3>
              <p class="card-sub">Kết nối trực tiếp mạch cảm biến từ trường HMC5883L + Siêu âm JSN-SR04T và Camera AI LPR theo thời gian thực</p>
            </div>
            <a class="btn btn-secondary btn-xs" href="/api/docs" target="_blank" rel="noopener">Mở /api/docs</a>
          </div>
          <div class="api-gateway-split">
            <div style="display:flex;flex-direction:column;gap:10px">
              <div class="api-endpoint-item"><span class="pill pill-ok">POST</span> <code>/api/iot/telemetry</code> <span class="muted">· Nhận gói ΔB &amp; siêu âm</span></div>
              <div class="api-endpoint-item"><span class="pill pill-primary">POST</span> <code>/api/lpr/event</code> <span class="muted">· Camera LPR Vào/Ra + Trừ ví</span></div>
              <div class="api-endpoint-item"><span class="pill">GET</span> <code>/api/lots</code> <span class="muted">· Trạng thái 24 ô cảm biến</span></div>
              <div class="api-endpoint-item"><span class="pill pill-ev">SSE</span> <code>/api/stream</code> <span class="muted">· Đồng bộ đa thiết bị tức thì</span></div>
              <div class="list-row" style="margin-top:auto;padding:11px 13px">
                <div>
                  <div class="muted" style="font-size:11px;font-weight:700">MÃ XÁC THỰC PHẦN CỨNG (X-API-Key)</div>
                  <code class="mono text-primary" style="font-size:12.5px;font-weight:700">TPK-IOT-DEMO-2026</code>
                </div>
                <button type="button" class="btn btn-secondary btn-xs" data-action="copy-text" data-text="TPK-IOT-DEMO-2026">Sao chép</button>
              </div>
            </div>

            <div>
              <form id="iotTelemetryForm">
                <div class="bento-2" style="gap:10px">
                  <div class="field">
                    <label>Bãi đỗ (lotId)</label>
                    <select class="select" name="lotId">
                      ${state.lots.map((l) => `<option value="${l.id}">${TPK.escHtml(l.name)}</option>`).join('')}
                    </select>
                  </div>
                  <div class="field">
                    <label>Ô cảm biến (bayId)</label>
                    <select class="select" name="bayId">
                      ${defaultBays.map((b) => `<option value="${b.id}" ${b.id === 'A3' ? 'selected' : ''}>Ô ${b.id} (${b.fusionState})</option>`).join('')}
                    </select>
                  </div>
                  <div class="field">
                    <label>Biến thiên Từ trường |ΔB| (µT)</label>
                    <input class="input mono" type="number" step="0.1" name="magneticDelta" value="42.5" required />
                  </div>
                  <div class="field">
                    <label>Khoảng cách Siêu âm (cm)</label>
                    <input class="input mono" type="number" name="ultrasonicCm" value="220" required />
                  </div>
                </div>
                <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                  <button type="submit" class="btn btn-primary">${TPK.ic('bolt', 'ic-sm')} Gửi gói Telemetry tới Backend</button>
                  <span class="muted" style="font-size:11.5px">Thử ΔB ≥ 28µT &amp; Siêu âm &gt; 130cm để test MISMATCH.</span>
                </div>
              </form>
              <div class="api-terminal">
                <div class="api-terminal-bar">
                  <div class="api-terminal-dots"><span></span><span></span><span></span></div>
                  <span class="mono" style="font-size:11px;color:#94A3B8">POST /api/iot/telemetry · Response Console</span>
                </div>
                <pre class="api-code-box" id="iotApiResponseBox">${
                  lastResp
                    ? `HTTP ${lastResp.status} · ${TPK.fmtTime(lastResp.ts)}\n${TPK.escHtml(JSON.stringify(lastResp.body, null, 2))}`
                    : '// Bấm "Gửi gói Telemetry tới Backend" để xem phản hồi JSON trực tiếp từ Server Node/Gateway...'
                }</pre>
              </div>
            </div>
          </div>
        </div>
      `;
    },

    operations(state) {
      const ui = TPK.Engine.getUi();
      const selectedLot = state.lots.find((l) => l.id === state.selectedLotId) || state.lots[0];
      const openAlerts = state.alerts.filter((a) => a.status !== 'RESOLVED');
      const dangerAlerts = openAlerts.filter((a) => a.severity === 'DANGER');
      const jammedCams = state.lots.flatMap((l) => l.cameras).filter((c) => c.barrier === 'JAMMED' || c.barrier === 'LOCKED').length;
      const offlineLots = state.lots.filter((l) => l.status === 'OFFLINE').length;

      const maxMag = Math.max(...selectedLot.bays.map((b) => b.magneticDelta));
      const minUltra = Math.min(...selectedLot.bays.map((b) => b.ultrasonicCm));
      const minCamConf = Math.min(...selectedLot.cameras.map((c) => c.lastConf));
      const mismatchCount = selectedLot.bays.filter((b) => b.fusionState === 'MISMATCH').length;
      const minBat = Math.min(...selectedLot.bays.map((b) => b.sensorBattery));

      const filteredAlerts = state.alerts.filter((a) => ui.alertFilter === 'ALL' || a.status === ui.alertFilter);
      const lprRes = state.lastLprResult || {};

      return `
        <div class="kpi-grid-4">
          <div class="kpi-card ${openAlerts.length ? 'kpi-accent-danger' : 'kpi-accent-emerald'}"><div class="kpi-top"><span>Cảnh báo chưa xử lý</span><span class="kpi-ic" style="background:${openAlerts.length ? 'var(--danger-soft)' : 'var(--ok-soft)'};color:${openAlerts.length ? 'var(--danger)' : 'var(--ok)'}">${TPK.ic('alert', 'ic-sm')}</span></div><div class="kpi-val tabular ${openAlerts.length ? 'text-danger' : 'text-ok'}">${openAlerts.length}</div><div class="kpi-foot">Theo dõi sự cố realtime</div></div>
          <div class="kpi-card kpi-accent-warn"><div class="kpi-top"><span>Mức độ nghiêm trọng</span><span class="kpi-ic" style="background:var(--warn-soft);color:var(--warn)">${TPK.ic('shield', 'ic-sm')}</span></div><div class="kpi-val tabular">${dangerAlerts.length}</div><div class="kpi-foot">Blacklist / Kẹt Barrier / Offline</div></div>
          <div class="kpi-card kpi-accent-violet"><div class="kpi-top"><span>Barrier khóa / kẹt</span><span class="kpi-ic" style="background:var(--violet-soft);color:var(--violet)">${TPK.ic('camera', 'ic-sm')}</span></div><div class="kpi-val tabular">${jammedCams}</div><div class="kpi-foot">Trong 6 cổng camera LPR</div></div>
          <div class="kpi-card kpi-accent-blue"><div class="kpi-top"><span>Bãi mất kết nối</span><span class="kpi-ic">${TPK.ic('bolt', 'ic-sm')}</span></div><div class="kpi-val tabular">${offlineLots}</div><div class="kpi-foot">Gateway MQTT / 4G Failover</div></div>
        </div>

        <div class="alert-banner ${openAlerts.length || selectedLot.status === 'OFFLINE' || mismatchCount ? 'is-danger' : 'is-ok'}">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <span class="muted" style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em">Trạm điều phối:</span>
            <strong style="font-size:15px">${TPK.escHtml(selectedLot.name)}</strong>
            <span class="pill">Gateway ${selectedLot.gatewayLatencyMs}ms</span>
            <span class="pill ${openAlerts.length ? 'pill-danger' : 'pill-ok'}">${openAlerts.length ? 'CÓ CẢNH BÁO CẦN XỬ LÝ' : 'VẬN HÀNH AN TOÀN'}</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-secondary btn-sm" data-action="playbook-step" data-lot="${selectedLot.id}" data-step="CALIBRATE_BAYS">Hiệu chuẩn CB</button>
            <button type="button" class="btn btn-primary btn-sm" data-action="playbook-step" data-lot="${selectedLot.id}" data-step="RESTORE_ALL">✅ Reset &amp; Khôi phục toàn bãi</button>
          </div>
        </div>

        <div class="bento-2">
          <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
            <div>
              <div class="card-head">
                <div>
                  <h3 class="card-title">${TPK.ic('camera')} Test Camera AI LPR &amp; Danh sách đen (Admin)</h3>
                  <p class="card-sub">Kiểm thử nhanh nhận diện biển số chuẩn, mờ (&lt;85%) hoặc xe Blacklist</p>
                </div>
                <span class="pill ${lprRes.status === 'BLACKLIST' ? 'pill-danger' : lprRes.status === 'LOW_CONF' ? 'pill-warn' : 'pill-ok'}">${TPK.escHtml(lprRes.status || 'READY')}</span>
              </div>
              ${TPK.renderLprCameraViewport(state.lastLprResult)}
            </div>
            <div style="display:flex;flex-direction:column;gap:10px">
              <div class="list-row" style="padding:10px 12px">
                <span style="font-size:12.5px">Biển số: <strong class="mono">${TPK.escHtml(lprRes.plate || '30K-886.99')}</strong> · OCR <strong class="tabular">${lprRes.confidence || 98.7}%</strong></span>
                <span class="pill">Barrier: ${TPK.escHtml(lprRes.barrier || 'OPEN')}</span>
              </div>
              <div class="lpr-test-grid">
                <button type="button" class="btn btn-outline-ok btn-sm" data-action="admin-lpr-test" data-lot="${selectedLot.id}" data-mode="ok">📷 Quét chuẩn</button>
                <button type="button" class="btn btn-outline-warn btn-sm" data-action="admin-lpr-test" data-lot="${selectedLot.id}" data-mode="blur">🌫️ Biển mờ &lt;85%</button>
                <button type="button" class="btn btn-outline-danger btn-sm" data-action="admin-lpr-test" data-lot="${selectedLot.id}" data-mode="blacklist">🚨 Xe Blacklist</button>
              </div>
            </div>
          </div>

          <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
            <div>
              <div class="card-head">
                <div>
                  <h3 class="card-title">${TPK.ic('send')} Gửi thông báo tới khách hàng</h3>
                  <p class="card-sub">Phát thông báo tức thì lên chuông thông báo ứng dụng chủ xe</p>
                </div>
                <span class="pill pill-primary">Push Realtime</span>
              </div>
              <form id="broadcastForm">
                <div class="field"><label>Tiêu đề thông báo</label><input class="input" name="title" placeholder="VD: Bảo trì làn cổng số 01 Toyota Mỹ Đình" required /></div>
                <div class="bento-2" style="gap:10px">
                  <div class="field">
                    <label>Mức độ</label>
                    <select class="select" name="severity">
                      <option value="INFO">Thông tin</option>
                      <option value="WARN">Cảnh báo</option>
                      <option value="DANGER">Khẩn cấp</option>
                    </select>
                  </div>
                  <div class="field">
                    <label>Phạm vi</label>
                    <select class="select" name="target">
                      <option value="ALL">Tất cả bãi Toyota</option>
                      ${state.lots.map((l) => `<option value="${l.id}">${TPK.escHtml(l.shortName)}</option>`).join('')}
                    </select>
                  </div>
                </div>
                <div class="field"><label>Nội dung chi tiết</label><textarea class="textarea" name="body" rows="3" placeholder="Hướng dẫn tài xế di chuyển hoặc thông báo ưu đãi..." required></textarea></div>
                <button type="submit" class="btn btn-primary btn-full">${TPK.ic('send', 'ic-sm')} Phát thông báo ngay</button>
              </form>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('sensor')} Ma trận ngưỡng Cảm biến kép &amp; LPR — ${TPK.escHtml(selectedLot.shortName)}</h3>
              <p class="card-sub">Đối chiếu giá trị cảm biến thực tế tại bãi với ngưỡng kích hoạt hệ thống</p>
            </div>
            <span class="pill ${selectedLot.status === 'ONLINE' ? 'pill-ok' : 'pill-danger'}">${selectedLot.status}</span>
          </div>
          <div class="matrix-6">
            <div class="matrix-card">
              <div class="muted" style="font-size:12px">Từ trường cực đại |ΔB|</div>
              <div class="kpi-val tabular">+${maxMag.toFixed(1)} µT</div>
              <div class="matrix-bar"><span class="matrix-bar-fill is-blue" style="width:${Math.min(100, Math.round((maxMag / 60) * 100))}%"></span></div>
              <div class="muted" style="font-size:11.5px;margin-top:4px">Ngưỡng có xe: ≥ ${state.config.magThreshold} µT</div>
            </div>
            <div class="matrix-card">
              <div class="muted" style="font-size:12px">Siêu âm gần nhất</div>
              <div class="kpi-val tabular">${minUltra} cm</div>
              <div class="matrix-bar"><span class="matrix-bar-fill is-ok" style="width:${Math.min(100, Math.max(12, Math.round(((240 - minUltra) / 220) * 100)))}%"></span></div>
              <div class="muted" style="font-size:11.5px;margin-top:4px">Ngưỡng có xe: ≤ ${state.config.ultraThreshold} cm</div>
            </div>
            <div class="matrix-card ${minCamConf < state.config.lprMinConfidence ? 'is-warn' : ''}">
              <div class="muted" style="font-size:12px">Độ tin cậy OCR LPR</div>
              <div class="kpi-val tabular">${minCamConf}%</div>
              <div class="matrix-bar"><span class="matrix-bar-fill ${minCamConf < state.config.lprMinConfidence ? 'is-warn' : 'is-ok'}" style="width:${Math.min(100, minCamConf)}%"></span></div>
              <div class="muted" style="font-size:11.5px;margin-top:4px">Ngưỡng mở cổng: ≥ ${state.config.lprMinConfidence}%</div>
            </div>
            <div class="matrix-card ${mismatchCount ? 'is-warn' : ''}">
              <div class="muted" style="font-size:12px">Ô lệch 2 cảm biến</div>
              <div class="kpi-val tabular">${mismatchCount} ô</div>
              <div class="matrix-bar"><span class="matrix-bar-fill ${mismatchCount ? 'is-warn' : 'is-ok'}" style="width:${mismatchCount ? Math.min(100, mismatchCount * 25) : 12}%"></span></div>
              <div class="muted" style="font-size:11.5px;margin-top:4px">So sánh AMR vs Siêu âm</div>
            </div>
            <div class="matrix-card ${selectedLot.status === 'OFFLINE' ? 'is-danger' : ''}">
              <div class="muted" style="font-size:12px">Độ trễ Gateway MQTT</div>
              <div class="kpi-val tabular">${selectedLot.gatewayLatencyMs} ms</div>
              <div class="matrix-bar"><span class="matrix-bar-fill ${selectedLot.status === 'OFFLINE' ? 'is-danger' : 'is-blue'}" style="width:${Math.min(100, selectedLot.gatewayHealth)}%"></span></div>
              <div class="muted" style="font-size:11.5px;margin-top:4px">Sức khỏe: ${selectedLot.gatewayHealth}%</div>
            </div>
            <div class="matrix-card">
              <div class="muted" style="font-size:12px">Pin node thấp nhất</div>
              <div class="kpi-val tabular">${minBat}%</div>
              <div class="matrix-bar"><span class="matrix-bar-fill ${minBat < 25 ? 'is-warn' : 'is-ok'}" style="width:${Math.min(100, minBat)}%"></span></div>
              <div class="muted" style="font-size:11.5px;margin-top:4px">Cảnh báo thay pin: &lt; 20%</div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('wrench')} Mô phỏng sự cố &amp; Kịch bản xử lý (6 Playbooks)</h3>
              <p class="card-sub">Bấm nút kịch bản nhanh để kiểm tra hệ thống cảnh báo hoặc thao tác từng bước xử lý</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="demo-chip" data-action="sim-scenario" data-lot="${selectedLot.id}" data-sc="LPR_LOW_CONF">📷 Biển mờ</button>
              <button type="button" class="demo-chip" data-action="sim-scenario" data-lot="${selectedLot.id}" data-sc="SENSOR_MISMATCH">⚠️ Lệch CB</button>
              <button type="button" class="demo-chip" data-action="sim-scenario" data-lot="${selectedLot.id}" data-sc="BARRIER_JAM">🚧 Kẹt Barrier</button>
              <button type="button" class="demo-chip" data-action="sim-scenario" data-lot="${selectedLot.id}" data-sc="BLACKLIST_ALERT">🚨 Blacklist</button>
              <button type="button" class="demo-chip" data-action="sim-scenario" data-lot="${selectedLot.id}" data-sc="GATEWAY_OFFLINE">📡 Mất mạng</button>
              <button type="button" class="demo-chip" data-action="sim-scenario" data-lot="${selectedLot.id}" data-sc="NORMAL">✅ Bình thường</button>
            </div>
          </div>

          <div class="playbook-grid">
            ${state.playbooks
              .map((pb) => {
                const sevClass = pb.severity === 'DANGER' ? 'pill-danger' : pb.severity === 'WARN' ? 'pill-warn' : 'pill-ev';
                const sevLabel = pb.severity === 'DANGER' ? 'Khẩn cấp' : pb.severity === 'WARN' ? 'Cảnh báo' : 'Vận hành';
                return `<div class="playbook-card severity-${TPK.escHtml(pb.severity || 'INFO')}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                      <span class="pill ${sevClass}" style="padding:2px 8px;font-size:10.5px">${sevLabel}</span>
                      <strong style="font-size:14px">${TPK.escHtml(pb.title)}</strong>
                    </div>
                    <button type="button" class="btn btn-secondary btn-xs" data-action="sim-scenario" data-lot="${selectedLot.id}" data-sc="${pb.scenarioId}">Kích hoạt thử</button>
                  </div>
                  <p class="muted" style="font-size:12px;line-height:1.45">${TPK.escHtml(pb.trigger)}</p>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto">
                    ${pb.steps
                      .map(
                        (st) => `<button type="button" class="btn btn-${st.style === 'secondary' ? 'secondary' : 'outline-' + st.style} btn-xs" data-action="playbook-step" data-lot="${selectedLot.id}" data-step="${st.action}">${TPK.escHtml(st.label)}</button>`
                      )
                      .join('')}
                  </div>
                </div>`;
              })
              .join('')}
          </div>
        </div>

        <div class="bento-2">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">${TPK.ic('wrench')} Cấu hình ngưỡng Cảm biến kép &amp; Bảng giá</h3>
                <p class="card-sub">Điều chỉnh ngưỡng phát hiện xe, miễn phí đón/trả và ưu đãi Toyota</p>
              </div>
            </div>
            <form id="configForm">
              <div class="form-subhead">1. Ngưỡng phát hiện Cảm biến kép &amp; AI LPR</div>
              <div class="bento-2" style="gap:10px">
                <div class="field"><label>Ngưỡng từ trường ΔB (µT)</label><input class="input tabular" type="number" name="magThreshold" value="${state.config.magThreshold}" /></div>
                <div class="field"><label>Ngưỡng siêu âm (cm)</label><input class="input tabular" type="number" name="ultraThreshold" value="${state.config.ultraThreshold}" /></div>
                <div class="field"><label>Ngưỡng LPR tối thiểu (%)</label><input class="input tabular" type="number" name="lprMinConfidence" value="${state.config.lprMinConfidence}" /></div>
                <div class="field"><label>Thời gian giữ chỗ (phút)</label><input class="input tabular" type="number" name="reserveHoldMinutes" value="${state.config.reserveHoldMinutes}" /></div>
              </div>
              <div class="form-subhead" style="margin-top:8px">2. Chính sách tính phí &amp; Ưu đãi Toyota</div>
              <div class="bento-2" style="gap:10px">
                <div class="field"><label>Miễn phí đầu (phút)</label><input class="input tabular" type="number" name="freeMinutes" value="${state.config.freeMinutes}" /></div>
                <div class="field"><label>Phí giờ đầu (đ)</label><input class="input tabular" type="number" step="1000" name="firstHourFee" value="${state.config.firstHourFee}" /></div>
                <div class="field"><label>Phí giờ tiếp theo (đ)</label><input class="input tabular" type="number" step="1000" name="nextHourFee" value="${state.config.nextHourFee}" /></div>
                <div class="field"><label>Giảm giá xe Toyota (%)</label><input class="input tabular" type="number" name="toyotaDiscountPct" value="${state.config.toyotaDiscountPct}" /></div>
              </div>
              <button type="submit" class="btn btn-primary btn-full">Lưu cấu hình hệ thống</button>
            </form>
          </div>

          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">${TPK.ic('alert')} Trung tâm cảnh báo (${openAlerts.length} mở)</h3>
                <p class="card-sub">Theo dõi, xác nhận và đánh dấu hoàn tất các sự cố tại hiện trường</p>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="btn btn-secondary btn-xs" data-action="toggle-siren">🔔 Còi web: ${state.config.sirenEnabled ? 'Bật' : 'Tắt'}</button>
                <button type="button" class="btn ${ui.alertFilter === 'ALL' ? 'btn-primary' : 'btn-secondary'} btn-xs" data-action="filter-alerts" data-filter="ALL">Tất cả</button>
                <button type="button" class="btn ${ui.alertFilter === 'NEW' ? 'btn-primary' : 'btn-secondary'} btn-xs" data-action="filter-alerts" data-filter="NEW">Mới</button>
              </div>
            </div>
            <div class="list-stack" style="max-height:360px;overflow-y:auto">
              ${filteredAlerts
                .map(
                  (a) => `<div class="list-row" style="flex-direction:column;align-items:stretch;gap:6px">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                      <strong style="font-size:13px">${TPK.escHtml(a.title)}</strong>
                      <span class="pill ${a.status === 'RESOLVED' ? 'pill-ok' : a.severity === 'DANGER' ? 'pill-danger' : 'pill-warn'}">${a.status}</span>
                    </div>
                    <div class="muted" style="font-size:12px">${TPK.escHtml(a.message)} · ${a.lotId} (${a.bayId})</div>
                    ${
                      a.status !== 'RESOLVED'
                        ? `<div style="display:flex;gap:6px">
                            ${a.status === 'NEW' ? `<button type="button" class="btn btn-secondary btn-xs" data-action="ack-alert" data-id="${a.id}">Xác nhận</button>` : ''}
                            <button type="button" class="btn btn-outline-ok btn-xs" data-action="resolve-alert" data-id="${a.id}">Đánh dấu đã xử lý</button>
                          </div>`
                        : ''
                    }
                  </div>`
                )
                .join('')}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('book')} Nhật ký kiểm toán điều hành (Audit Log)</h3>
              <p class="card-sub">12 thao tác điều hành và sự cố tự động gần nhất</p>
            </div>
            <span class="pill tabular">${Math.min(12, state.auditLogs.length)} bản ghi</span>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Thời gian</th><th>Tác nhân</th><th>Trạm</th><th>Hành động</th><th>Chi tiết</th></tr></thead>
              <tbody>
                ${state.auditLogs
                  .slice(0, 12)
                  .map(
                    (lg) => `<tr>
                      <td class="mono">${TPK.fmtTime(lg.ts)}</td>
                      <td class="mono">${TPK.escHtml(lg.actor)}</td>
                      <td class="mono">${TPK.escHtml(lg.lotId)}</td>
                      <td><span class="pill">${TPK.escHtml(lg.action)}</span></td>
                      <td>${TPK.escHtml(lg.detail)}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    },

    customers(state) {
      const customers = state.users.filter((u) => u.role !== 'admin');
      const totalBalances = customers.reduce((s, u) => s + u.balance, 0);
      const totalSpent = customers.reduce((s, u) => s + u.totalSpent, 0);
      const avgRating = state.feedback.length
        ? (state.feedback.reduce((s, f) => s + f.rating, 0) / state.feedback.length).toFixed(2)
        : '5.00';

      return `
        <div class="kpi-grid-4">
          <div class="kpi-card kpi-accent-blue"><div class="kpi-top"><span>Chủ xe Toyota đăng ký</span><span class="kpi-ic">${TPK.ic('users', 'ic-sm')}</span></div><div class="kpi-val tabular">${customers.length}</div><div class="kpi-foot">Đã gắn biển số LPR</div></div>
          <div class="kpi-card kpi-accent-emerald"><div class="kpi-top"><span>Tổng doanh thu từ khách</span><span class="kpi-ic" style="background:var(--ok-soft);color:var(--ok)">${TPK.ic('wallet', 'ic-sm')}</span></div><div class="kpi-val tabular">${TPK.fmtMoney(totalSpent)}</div><div class="kpi-foot">Thanh toán không chạm</div></div>
          <div class="kpi-card kpi-accent-violet"><div class="kpi-top"><span>Tổng số dư ví khách</span><span class="kpi-ic" style="background:var(--violet-soft);color:var(--violet)">${TPK.ic('car', 'ic-sm')}</span></div><div class="kpi-val tabular">${TPK.fmtMoney(totalBalances)}</div><div class="kpi-foot">Ví Toyota Pay</div></div>
          <div class="kpi-card kpi-accent-warn"><div class="kpi-top"><span>Điểm hài lòng TB</span><span class="kpi-ic" style="background:var(--warn-soft);color:var(--warn)">${TPK.ic('star', 'ic-sm')}</span></div><div class="kpi-val tabular text-warn">${avgRating} ★</div><div class="kpi-foot">${state.feedback.length} lượt đánh giá</div></div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('users')} Danh sách chủ xe &amp; Ví Toyota Pay</h3>
              <p class="card-sub">Quản lý thông tin xe Toyota, định danh RFID/LPR và cộng số dư hỗ trợ trực tiếp</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-action="export-customers">${TPK.ic('download', 'ic-sm')} Xuất CSV người dùng</button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Khách hàng</th><th>Liên hệ</th><th>Dòng xe Toyota</th><th>Biển số</th><th>Lượt đỗ</th><th>Đã chi</th><th>Số dư ví</th><th>Thao tác</th></tr></thead>
              <tbody>
                ${customers
                  .map((c) => {
                    const ini = c.name.split(' ').slice(-2).map((w) => w[0]).join('').toUpperCase();
                    return `<tr>
                      <td>
                        <div style="display:flex;align-items:center;gap:10px">
                          <span class="cust-avatar-sm">${TPK.escHtml(ini)}</span>
                          <div>
                            <strong>${TPK.escHtml(c.name)}</strong>
                            <div class="muted mono" style="font-size:11px">${TPK.escHtml(c.rfid)}</div>
                          </div>
                        </div>
                      </td>
                      <td>${TPK.escHtml(c.phone)}<div class="muted" style="font-size:11.5px">${TPK.escHtml(c.email)}</div></td>
                      <td>${TPK.escHtml(c.vehicleModel)}</td>
                      <td><span class="bay-plate">${TPK.escHtml(c.plate)}</span></td>
                      <td class="tabular">${c.totalVisits}</td>
                      <td class="tabular">${TPK.fmtMoney(c.totalSpent)}</td>
                      <td class="tabular text-ok"><strong>${TPK.fmtMoney(c.balance)}</strong></td>
                      <td><button type="button" class="btn btn-outline-ok btn-xs" data-action="credit-user-modal" data-user="${c.id}">+ Cộng tiền</button></td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('star')} Phản hồi &amp; Góp ý khách hàng</h3>
              <p class="card-sub">Đánh giá trải nghiệm qua cổng LPR, độ chính xác cảm biến và dịch vụ bãi đỗ</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-action="export-feedback">${TPK.ic('download', 'ic-sm')} Xuất CSV góp ý</button>
          </div>
          <div class="feedback-admin-grid">
            ${state.feedback
              .map(
                (fb) => `<div class="list-row" style="flex-direction:column;align-items:stretch;gap:8px">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                      <strong>${TPK.escHtml(fb.userName)}</strong>
                      <span class="bay-plate">${TPK.escHtml(fb.plate)}</span>
                    </div>
                    <span style="color:#FBBF24;white-space:nowrap">${'★'.repeat(fb.rating)}</span>
                  </div>
                  <div class="text-2" style="font-size:13px;line-height:1.45">${TPK.escHtml(fb.comment)}</div>
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto">
                    <span class="pill" style="padding:2px 8px;font-size:11px">${TPK.escHtml(fb.topic)}</span>
                    <span class="muted" style="font-size:11px">${TPK.fmtDateTime(fb.ts)}</span>
                  </div>
                </div>`
              )
              .join('')}
          </div>
        </div>
      `;
    },

    rewards(state) {
      return `
        <div class="bento-2">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">${TPK.ic('gift')} Phát hành mã ưu đãi Toyota Club</h3>
                <p class="card-sub">Tạo mã giảm giá cố định hoặc phần trăm áp dụng ngay khi qua cổng LPR</p>
              </div>
              <span class="pill pill-primary">Khuyến mãi</span>
            </div>
            <form id="createVoucherForm">
              <div class="bento-2" style="gap:10px">
                <div class="field"><label>Mã ưu đãi (Code)</label><input class="input mono" name="code" placeholder="VD: TOYOTA30" required /></div>
                <div class="field">
                  <label>Loại giảm</label>
                  <select class="select" name="type">
                    <option value="fixed">Giảm tiền cố định (đ)</option>
                    <option value="percent">Giảm theo phần trăm (%)</option>
                  </select>
                </div>
                <div class="field"><label>Giá trị giảm</label><input class="input tabular" type="number" name="amount" value="20000" required /></div>
                <div class="field"><label>Giảm tối đa (đ)</label><input class="input tabular" type="number" name="maxCap" value="30000" /></div>
              </div>
              <div class="field"><label>Tiêu đề chương trình</label><input class="input" name="title" placeholder="VD: Tuần lễ tri ân bảo dưỡng Toyota" required /></div>
              <div class="field"><label>Mô tả ngắn</label><input class="input" name="desc" placeholder="Áp dụng khi thanh toán qua Ví Toyota Pay." /></div>
              <button type="submit" class="btn btn-primary btn-full">Phát hành mã ưu đãi</button>
            </form>
          </div>

          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">${TPK.ic('book')} Danh sách Voucher đang hoạt động (${state.vouchers.length})</h3>
                <p class="card-sub">Phát thông báo tức thì tới ứng dụng khách hàng Toyota</p>
              </div>
              <span class="pill pill-ok tabular">${state.vouchers.filter((v) => v.active).length} đang bật</span>
            </div>
            <div class="list-stack">
              ${state.vouchers
                .map((v) => {
                  const stubVal = v.type === 'fixed' ? `-${Math.round(v.amount / 1000)}K` : `-${v.amount}%`;
                  const subText = v.type === 'fixed' ? `Giảm ${TPK.fmtMoney(v.amount)}` : `Giảm ${v.amount}% · Tối đa ${TPK.fmtMoney(v.maxCap)}`;
                  return `<div class="voucher-ticket">
                    <div class="voucher-stub">
                      <strong>${stubVal}</strong>
                      <span>${v.type === 'fixed' ? 'VND' : 'OFF'}</span>
                    </div>
                    <div class="voucher-body">
                      <div style="min-width:0">
                        <div style="font-weight:700;font-size:13.5px"><span class="mono text-primary">${TPK.escHtml(v.code)}</span> · ${TPK.escHtml(v.title)}</div>
                        <div class="muted" style="font-size:12px;margin-top:2px">${subText}</div>
                      </div>
                      <button type="button" class="btn btn-secondary btn-xs" data-action="broadcast-voucher" data-code="${TPK.escHtml(v.code)}" data-title="${TPK.escHtml(v.title)}">Phát thông báo</button>
                    </div>
                  </div>`;
                })
                .join('')}
            </div>
          </div>
        </div>
      `;
    },

    guide() {
      return `
        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('shield')} Quy trình vận hành Trung tâm điều hành NOC</h3>
              <p class="card-sub">Hướng dẫn thao tác các tính năng quản trị bãi đỗ thông minh Toyota</p>
            </div>
          </div>
          <div class="list-stack">
            <div class="list-row"><div><strong>1. Giám sát toàn mạng lưới &amp; Sơ đồ 24 ô</strong><div class="muted" style="font-size:12.5px">Xem trực tiếp phân bổ ô Trống/Có xe/Lệch cảm biến và độ trễ Gateway tại 3 bãi Toyota.</div></div><button type="button" class="btn btn-secondary btn-xs" data-nav="lots">Mở Mạng lưới</button></div>
            <div class="list-row"><div><strong>2. Hiệu chuẩn cảm biến Từ trường &amp; Siêu âm</strong><div class="muted" style="font-size:12.5px">Trong mục Cảm biến &amp; LPR, admin có thể hiệu chuẩn lại baseline ΔB hoặc khóa/mở từng Barrier.</div></div><button type="button" class="btn btn-secondary btn-xs" data-nav="sensors">Mở Cảm biến</button></div>
            <div class="list-row"><div><strong>3. Mô phỏng sự cố &amp; Chạy Playbook</strong><div class="muted" style="font-size:12.5px">Thử ngay 6 kịch bản (Biển mờ &lt;85%, Lệch cảm biến, Kẹt Barrier, Xe Blacklist, Mất mạng) và xử lý 1 chạm.</div></div><button type="button" class="btn btn-primary btn-xs" data-nav="operations">Mở Sự cố</button></div>
            <div class="list-row"><div><strong>4. Xuất báo cáo CSV &amp; Cộng tiền hỗ trợ</strong><div class="muted" style="font-size:12.5px">Quản lý ví khách hàng, xuất file CSV người dùng và phản hồi đánh giá.</div></div><button type="button" class="btn btn-secondary btn-xs" data-nav="customers">Mở Khách hàng</button></div>
          </div>
        </div>
      `;
    },

    profile(state, user) {
      const ui = TPK.Engine.getUi();
      const initials = user.name.split(' ').slice(-2).map((w) => w[0]).join('').toUpperCase();
      const openAlerts = state.alerts.filter((a) => a.status !== 'RESOLVED').length;

      return `
        <div class="bento-2">
          <div class="card" style="display:flex;flex-direction:column;gap:18px">
            <div style="display:flex;align-items:center;gap:14px">
              <div class="avatar" style="width:58px;height:58px;font-size:20px;border-radius:18px">${TPK.escHtml(initials)}</div>
              <div>
                <h3 style="font-size:20px;font-weight:800">${TPK.escHtml(user.name)}</h3>
                <div class="muted" style="font-size:13px">${TPK.escHtml(user.email)} · ${TPK.escHtml(user.phone)}</div>
                <span class="pill pill-primary" style="margin-top:6px">ADMIN NOC · TOÀN QUYỀN RBAC</span>
              </div>
            </div>

            <div class="bento-3" style="gap:10px">
              <div class="list-row" style="flex-direction:column;align-items:flex-start;padding:10px"><span class="muted" style="font-size:11px">Vai trò</span><strong>Quản trị NOC</strong></div>
              <div class="list-row" style="flex-direction:column;align-items:flex-start;padding:10px"><span class="muted" style="font-size:11px">Trạm phụ trách</span><strong>${state.lots.length} bãi</strong></div>
              <div class="list-row" style="flex-direction:column;align-items:flex-start;padding:10px"><span class="muted" style="font-size:11px">Cảnh báo mở</span><strong class="${openAlerts ? 'text-danger' : 'text-ok'}">${openAlerts}</strong></div>
            </div>

            <form id="profileForm">
              <input type="hidden" name="plate" value="${TPK.escHtml(user.plate || 'NOC-ADMIN')}" />
              <input type="hidden" name="vehicleModel" value="${TPK.escHtml(user.vehicleModel || 'NOC Control Unit')}" />
              <div class="field"><label>Họ và tên quản trị viên</label><input class="input" name="name" value="${TPK.escHtml(user.name)}" required /></div>
              <div class="bento-2" style="gap:10px">
                <div class="field"><label>Số điện thoại trực NOC</label><input class="input" name="phone" value="${TPK.escHtml(user.phone)}" required /></div>
                <div class="field"><label>Email quản trị</label><input class="input" name="email" value="${TPK.escHtml(user.email)}" required /></div>
              </div>
              <button type="submit" class="btn btn-primary btn-full">Lưu hồ sơ quản trị</button>
            </form>

            <div>
              <div style="font-size:12.5px;font-weight:700;margin-bottom:8px">Quyền hạn quản trị viên (RBAC)</div>
              <div class="list-stack" style="gap:8px">
                <div class="list-row" style="padding:9px 12px"><span style="font-size:12.5px">Điều khiển Barrier &amp; 6 Camera AI LPR</span><span class="pill pill-ok">Cho phép</span></div>
                <div class="list-row" style="padding:9px 12px"><span style="font-size:12.5px">Hiệu chuẩn 24 node cảm biến &amp; Cấu hình bảng giá</span><span class="pill pill-ok">Cho phép</span></div>
                <div class="list-row" style="padding:9px 12px"><span style="font-size:12.5px">Quản lý khách hàng, cộng ví &amp; Xuất CSV</span><span class="pill pill-ok">Cho phép</span></div>
                <div class="list-row" style="padding:9px 12px"><span style="font-size:12.5px">Cổng REST API IoT &amp; Playbook xử lý sự cố</span><span class="pill pill-ok">Cho phép</span></div>
              </div>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:20px">
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">${TPK.ic('sensor')} Trạng thái Backend &amp; Kết nối IoT</h3>
                  <p class="card-sub">Thông số máy chủ thời gian thực và khóa API phần cứng</p>
                </div>
                <span class="pill pill-ok">${ui.serverBacked ? 'Realtime Active' : 'Local Mode'}</span>
              </div>
              <div class="list-stack">
                <div class="list-row">
                  <span>Chế độ đồng bộ</span>
                  <strong class="mono text-primary">${TPK.escHtml(ui.connectionMode || 'IoT Engine')}</strong>
                </div>
                <div class="list-row">
                  <span>Luồng sự kiện Realtime SSE</span>
                  <span class="pill ${ui.serverBacked ? 'pill-ok' : 'pill-warn'}">${ui.serverBacked ? 'Đang hoạt động' : 'Chế độ xem cục bộ'}</span>
                </div>
                <div class="list-row">
                  <span>Revision dữ liệu đồng bộ</span>
                  <strong class="mono">#${ui.lastRevision || 0}</strong>
                </div>
                <div class="list-row">
                  <div>
                    <div style="font-weight:600">API Key phần cứng IoT</div>
                    <div class="muted" style="font-size:11.5px">Header <code class="mono">X-API-Key</code> cho mạch ESP32 / Gateway</div>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px">
                    <code class="mono" style="font-size:12px;font-weight:700">TPK-IOT-DEMO-2026</code>
                    <button type="button" class="btn btn-secondary btn-xs" data-action="copy-text" data-text="TPK-IOT-DEMO-2026">Sao chép</button>
                  </div>
                </div>
              </div>
              <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">
                <a class="btn btn-secondary btn-sm" href="/api/docs" target="_blank" rel="noopener">${TPK.ic('book', 'ic-sm')} Mở /api/docs</a>
                <button type="button" class="btn btn-primary btn-sm" data-nav="sensors">${TPK.ic('bolt', 'ic-sm')} Kiểm thử API IoT</button>
              </div>
            </div>

            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">${TPK.ic('wrench')} Giao diện Console &amp; Phiên làm việc</h3>
                  <p class="card-sub">Chỉnh giao diện màn hình điều hành và thao tác phiên đăng nhập</p>
                </div>
              </div>
              <div class="list-stack" style="margin-bottom:14px">
                <div class="list-row">
                  <div>
                    <strong>Giao diện Admin Console (${ui.theme === 'dark' ? 'Tối NOC' : 'Sáng'})</strong>
                    <div class="muted" style="font-size:12px">Chuyển đổi chế độ hiển thị cho phòng điều hành</div>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-theme">${ui.theme === 'dark' ? 'Đang bật Tối' : 'Đang bật Sáng'}</button>
                </div>
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap">
                <button type="button" class="btn btn-secondary" data-action="reset-demo">Khôi phục dữ liệu mẫu</button>
                <button type="button" class="btn btn-outline-danger" style="flex:1" data-action="logout">${TPK.ic('logout', 'ic-sm')} Đăng xuất Quản trị</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }
  };
})();
