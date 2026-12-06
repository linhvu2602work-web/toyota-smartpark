(function () {
  'use strict';
  const TPK = (window.TPK = window.TPK || {});

  function stateLabel(st) {
    switch (st) {
      case 'AVAILABLE': return 'Trống';
      case 'OCCUPIED': return 'Có xe';
      case 'RESERVED': return 'Giữ chỗ';
      case 'MISMATCH': return 'Lệch CB';
      case 'MAINTENANCE': return 'Bảo trì';
      default: return st;
    }
  }

  function statePillClass(st) {
    switch (st) {
      case 'AVAILABLE': return 'pill-ok';
      case 'OCCUPIED': return 'pill-danger';
      case 'RESERVED': return 'pill-warn';
      case 'MISMATCH': return 'pill-warn';
      default: return '';
    }
  }

  TPK.SharedViews = {
    renderNetworkMapAndSchematic(state, opts) {
      const isAdmin = Boolean(opts && opts.isAdmin);
      const selectedLot = state.lots.find((l) => l.id === state.selectedLotId) || state.lots[0];
      const totalAvail = selectedLot.bays.filter((b) => b.fusionState === 'AVAILABLE').length;
      const totalOcc = selectedLot.bays.filter((b) => b.fusionState === 'OCCUPIED').length;
      const totalRes = selectedLot.bays.filter((b) => b.fusionState === 'RESERVED').length;
      const totalFault = selectedLot.bays.filter((b) => b.fusionState === 'MISMATCH' || b.fusionState === 'MAINTENANCE').length;

      const camIn = selectedLot.cameras[0] || { id: 'CAM-IN', barrier: 'CLOSED', lastConf: 98.5 };
      const camOut = selectedLot.cameras[1] || selectedLot.cameras[0];

      const pinsHtml = state.lots
        .map((lot) => {
          const avail = lot.bays.filter((b) => b.fusionState === 'AVAILABLE').length;
          const isSel = lot.id === selectedLot.id;
          return `<button type="button" class="map-pin ${isSel ? 'is-selected' : ''} ${avail === 0 ? 'is-full' : ''}"
            style="left:${lot.mapPos.x}%;top:${lot.mapPos.y}%"
            data-action="select-lot" data-lot="${lot.id}">
            <div class="map-pin-circle">${avail}</div>
            <div class="map-pin-label">${TPK.escHtml(lot.shortName)} · ${lot.distanceKm} km</div>
          </button>`;
        })
        .join('');

      const baysHtml = selectedLot.bays
        .map((bay) => {
          const isSel = state.selectedBayId === bay.id;
          const isEv = bay.zone === 'EV';
          const zoneBadge =
            bay.zone === 'EV'
              ? '<span class="pill pill-ev" style="padding:2px 6px;font-size:10px">HEV/EV</span>'
              : bay.zone === 'VIP'
              ? '<span class="pill pill-vip" style="padding:2px 6px;font-size:10px">VIP</span>'
              : '<span class="pill" style="padding:2px 6px;font-size:10px">STD</span>';

          let visualHtml = `<div class="muted" style="font-size:11.5px;font-weight:600">${bay.fusionState === 'RESERVED' ? 'Đã giữ chỗ' : bay.fusionState === 'MAINTENANCE' ? 'Đang bảo trì' : bay.fusionState === 'MISMATCH' ? 'Cảnh báo lệch' : 'Sẵn sàng đón xe'}</div>`;
          if (bay.fusionState === 'OCCUPIED') {
            visualHtml = `<div style="display:flex;flex-direction:column;align-items:center;gap:2px">
              ${TPK.renderTopDownCarSvg(bay.carColor, isEv)}
            </div>`;
          }

          return `<button type="button" class="bay-card state-${bay.fusionState} ${isSel ? 'is-selected' : ''}"
            data-action="inspect-bay" data-lot="${selectedLot.id}" data-bay="${bay.id}">
            <div class="bay-led"></div>
            <div class="bay-top">
              <span class="bay-code">${bay.id}</span>
              ${zoneBadge}
            </div>
            <div class="bay-visual">${visualHtml}</div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:4px">
              ${bay.plate ? `<span class="bay-plate">${TPK.escHtml(bay.plate)}</span>` : `<span class="pill ${statePillClass(bay.fusionState)}" style="padding:2px 7px;font-size:10.5px">${stateLabel(bay.fusionState)}</span>`}
              <span class="mono muted" style="font-size:10.5px">${bay.fusionConfidence}%</span>
            </div>
            <div class="bay-sensors">
              <span class="bay-sensor-chip" data-live="bay-mag-${selectedLot.id}-${bay.id}">ΔB ${bay.magneticDelta.toFixed(1)}µT</span>
              <span class="bay-sensor-chip" data-live="bay-ultra-${selectedLot.id}-${bay.id}">${bay.ultrasonicCm} cm</span>
            </div>
          </button>`;
        })
        .join('');

      const lotHist = state.telemetryHistory[selectedLot.id] || [];
      const availPct = Math.round((totalAvail / Math.max(1, selectedLot.bays.length)) * 100);

      const mapTitle = isAdmin ? 'Bản đồ giám sát mạng lưới IoT' : 'Bản đồ bãi đỗ Toyota gần bạn';
      const mapSub = isAdmin
        ? 'Theo dõi sức khỏe Gateway, mật độ lấp đầy và chọn trạm cần điều phối'
        : 'Chọn một bãi đỗ Toyota để xem ô trống và đặt giữ chỗ ngay';

      const rightSummaryBody = isAdmin
        ? `
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px">
            <div class="list-row" style="padding:10px"><span class="muted" style="font-size:12px">Trống</span><strong class="tabular text-ok">${totalAvail} ô</strong></div>
            <div class="list-row" style="padding:10px"><span class="muted" style="font-size:12px">Đang đỗ</span><strong class="tabular text-danger">${totalOcc} ô</strong></div>
            <div class="list-row" style="padding:10px"><span class="muted" style="font-size:12px">Giữ chỗ</span><strong class="tabular text-warn">${totalRes} ô</strong></div>
            <div class="list-row" style="padding:10px"><span class="muted" style="font-size:12px">Lỗi / Bảo trì</span><strong class="tabular">${totalFault} ô</strong></div>
          </div>
          <div style="margin-top:12px">
            <div style="font-size:12.5px;font-weight:700;margin-bottom:6px">Tín hiệu hợp nhất Từ trường + Siêu âm</div>
            ${TPK.renderDualSensorChart(lotHist)}
          </div>
          <div class="barrier-quick-stack" style="margin-top:10px">
            ${[camIn, camOut]
              .map(
                (cam, idx) => `<div class="barrier-quick-row">
                  <div class="barrier-quick-meta">
                    <strong class="mono" style="font-size:11.5px">${cam.id} (${idx === 0 ? 'Vào' : 'Ra'})</strong>
                    <span class="pill ${cam.barrier === 'OPEN' ? 'pill-ok' : cam.barrier === 'JAMMED' ? 'pill-warn' : cam.barrier === 'LOCKED' ? 'pill-danger' : ''}" style="padding:1px 7px;font-size:10px">${cam.barrier}</span>
                  </div>
                  <div class="barrier-quick-btns">
                    <button type="button" class="btn btn-outline-ok btn-xs" data-action="barrier-ctrl" data-lot="${selectedLot.id}" data-cam="${cam.id}" data-bact="OPEN">Mở</button>
                    <button type="button" class="btn btn-secondary btn-xs" data-action="barrier-ctrl" data-lot="${selectedLot.id}" data-cam="${cam.id}" data-bact="CLOSED">Đóng</button>
                    <button type="button" class="btn btn-outline-danger btn-xs" data-action="barrier-ctrl" data-lot="${selectedLot.id}" data-cam="${cam.id}" data-bact="LOCKED">Khóa</button>
                  </div>
                </div>`
              )
              .join('')}
          </div>
        `
        : `
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px">
            <div class="list-row" style="padding:10px"><span class="muted" style="font-size:12px">Còn trống</span><strong class="tabular text-ok">${totalAvail} ô</strong></div>
            <div class="list-row" style="padding:10px"><span class="muted" style="font-size:12px">Có xe</span><strong class="tabular text-danger">${totalOcc} ô</strong></div>
            <div class="list-row" style="padding:10px"><span class="muted" style="font-size:12px">Đã giữ chỗ</span><strong class="tabular text-warn">${totalRes} ô</strong></div>
            <div class="list-row" style="padding:10px"><span class="muted" style="font-size:12px">Tạm khóa</span><strong class="tabular">${totalFault} ô</strong></div>
          </div>
          <div class="driver-lot-overview" style="margin-top:12px">
            <div style="display:flex;align-items:center;justify-content:space-between;font-size:12.5px">
              <span class="muted" style="font-weight:600">Độ trống bãi hiện tại</span>
              <strong class="tabular text-ok">${availPct}% (${totalAvail}/${selectedLot.bays.length} ô)</strong>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${availPct}%"></div></div>
            <div class="list-row" style="padding:8px 10px;background:var(--surface-solid)"><span class="muted" style="font-size:12px">Khoảng cách &amp; Mở cửa</span><strong>${selectedLot.distanceKm} km · 24/7</strong></div>
            <div class="list-row" style="padding:8px 10px;background:var(--surface-solid)"><span class="muted" style="font-size:12px">Giá đỗ giờ đầu</span><strong>${TPK.fmtMoney(state.config.firstHourFee)} · Giảm -${state.config.toyotaDiscountPct}% Toyota</strong></div>
          </div>
        `;

      const schematicSub = isAdmin
        ? 'Chạm từng ô để hiệu chuẩn cảm biến ΔB (µT) / siêu âm (cm) hoặc khóa bảo trì'
        : 'Chạm vào từng ô trống màu Xanh để đặt giữ chỗ trước hoặc xem vị trí dẫn đường';

      const gateStripHtml = isAdmin
        ? `
          <div class="gate-pill">
            ${TPK.ic('camera', 'ic-sm')}
            <span><strong>${camIn.id}</strong> (Vào) · Barrier: <strong class="${camIn.barrier === 'OPEN' ? 'text-ok' : camIn.barrier === 'JAMMED' ? 'text-warn' : ''}">${camIn.barrier}</strong></span>
          </div>
          <div class="gate-pill">
            <span>Gateway: <strong class="${selectedLot.status === 'ONLINE' ? 'text-ok' : 'text-danger'}">${selectedLot.gatewayLatencyMs} ms</strong></span>
            <span>· OCR gần nhất: <strong class="mono">${camIn.lastPlate}</strong> (${camIn.lastConf}%)</span>
          </div>
          <div class="gate-pill">
            ${TPK.ic('camera', 'ic-sm')}
            <span><strong>${camOut.id}</strong> (Ra) · Barrier: <strong class="${camOut.barrier === 'OPEN' ? 'text-ok' : camOut.barrier === 'JAMMED' ? 'text-warn' : ''}">${camOut.barrier}</strong></span>
          </div>
        `
        : `
          <div class="gate-pill">
            ${TPK.ic('camera', 'ic-sm')}
            <span>Cổng vào <strong>AI LPR</strong> · Tự động mở Barrier</span>
          </div>
          <div class="gate-pill">
            <span class="pulse-dot"></span>
            <span>Còn <strong class="text-ok tabular">${totalAvail}/${selectedLot.bays.length} ô</strong> sẵn sàng đón xe</span>
          </div>
          <div class="gate-pill">
            ${TPK.ic('wallet', 'ic-sm')}
            <span>Cổng ra · Thanh toán tự động <strong>Toyota Pay</strong></span>
          </div>
        `;

      return `
        <div class="bento-2-wide">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">${TPK.ic('map')} ${mapTitle}</h3>
                <p class="card-sub">${mapSub}</p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" data-action="locate-me">${TPK.ic('bolt', 'ic-sm')} Vị trí của tôi</button>
            </div>
            <div class="lot-map">
              <div class="map-road" style="left:0;right:0;top:46%;height:8px;transform:rotate(-6deg)"></div>
              <div class="map-road" style="top:0;bottom:0;left:42%;width:8px;transform:rotate(12deg)"></div>
              <div class="map-user-dot" style="left:36%;top:53%" title="Vị trí hiện tại của bạn"></div>
              ${pinsHtml}
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
              <span class="pill pill-ok">● Số trong vòng tròn: Ô trống thực tế</span>
              <span class="pill"><span style="width:9px;height:9px;border-radius:50%;background:#3B82F6;display:inline-block"></span> Vị trí xe của bạn</span>
            </div>
          </div>

          <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
            <div>
              <div class="card-head" style="margin-bottom:8px">
                <div>
                  <h3 class="card-title">${TPK.escHtml(selectedLot.name)}</h3>
                  <p class="card-sub">${TPK.escHtml(selectedLot.address)}</p>
                </div>
                <span class="pill ${selectedLot.status === 'ONLINE' ? 'pill-ok' : 'pill-danger'}">${selectedLot.status === 'ONLINE' ? 'Hoạt động' : 'Mất kết nối'}</span>
              </div>
              ${rightSummaryBody}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              ${
                isAdmin
                  ? `<button type="button" class="btn btn-primary btn-full" data-nav="operations">${TPK.ic('shield', 'ic-sm')} Trung tâm Sự cố &amp; Playbook</button>`
                  : `<button type="button" class="btn btn-primary" style="flex:1" data-action="quick-reserve" data-lot="${selectedLot.id}">${TPK.ic('check', 'ic-sm')} Giữ chỗ nhanh</button>
                     <button type="button" class="btn btn-secondary" data-nav="lpr">${TPK.ic('camera', 'ic-sm')} Vào cổng LPR</button>`
              }
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('sensor')} Sơ đồ ${selectedLot.bays.length} ô đỗ thông minh — ${TPK.escHtml(selectedLot.shortName)}</h3>
              <p class="card-sub">${schematicSub}</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              ${
                isAdmin
                  ? `<button type="button" class="btn btn-secondary btn-xs" data-action="playbook-step" data-lot="${selectedLot.id}" data-step="CALIBRATE_BAYS">Hiệu chuẩn CB</button>
                     <button type="button" class="btn btn-outline-ok btn-xs" data-action="playbook-step" data-lot="${selectedLot.id}" data-step="RESTORE_ALL">Khôi phục trạm</button>`
                  : `<span class="pill pill-ok">Xanh: Trống</span>
                     <span class="pill pill-danger">Đỏ: Có xe</span>
                     <span class="pill pill-warn">Vàng: Giữ chỗ / Lệch CB</span>`
              }
            </div>
          </div>

          <div class="schematic-wrap">
            <div class="gate-strip">
              ${gateStripHtml}
            </div>
            ${
              isAdmin
                ? `<div class="schematic-legend-bar">
                    <span class="muted" style="font-size:11.5px;font-weight:600">Trạng thái LED &amp; Cảm biến kép:</span>
                    <div style="display:flex;gap:6px;flex-wrap:wrap">
                      <span class="pill pill-ok">Xanh: Trống</span>
                      <span class="pill pill-danger">Đỏ: Có xe</span>
                      <span class="pill pill-warn">Vàng: Giữ chỗ / Lệch CB</span>
                    </div>
                  </div>`
                : ''
            }

            <div class="driving-lane">
              <span>➜ Làn xe vào (Cảm biến vòng từ + LPR AI)</span>
              <span>Khu A: Xe tiêu chuẩn · Khu B: Hybrid/EV · Khu V: VIP</span>
              <span>Làn xe ra ➜</span>
            </div>

            <div class="bay-grid">
              ${baysHtml}
            </div>
          </div>
        </div>
      `;
    }
  };

  TPK.CustomerViews = {
    home(state, user) {
      const ui = TPK.Engine.getUi();
      const tier = TPK.Engine.getTier(user.points);
      const activeSession = TPK.Engine.getActiveSessionForUser(user);
      const activeLot = activeSession ? state.lots.find((l) => l.id === activeSession.lotId) : null;
      const activeBay = activeLot && activeSession ? activeLot.bays.find((b) => b.id === activeSession.bayId) : null;
      const estFee = activeSession ? TPK.Engine.calculateFee(Date.now() - activeSession.checkInTs, user).finalFee : 0;

      const userReserved = (() => {
        for (const l of state.lots) {
          const b = l.bays.find((x) => x.fusionState === 'RESERVED' && x.reservedByUserId === user.id);
          if (b) return { lot: l, bay: b };
        }
        return null;
      })();

      const slides = [
        {
          tag: 'TOYOTA SMARTPARK',
          title: 'ĐỖ XE THÔNG MINH\nCÙNG TOYOTA',
          desc: 'Hệ thống bãi đỗ xe thông minh kết hợp cảm biến từ trường, siêu âm 40kHz và nhận diện biển số tự động (LPR).',
          ctaLabel: 'Mở cổng LPR & Vé QR',
          ctaNav: 'lpr',
          bg: 'assets/hero-lc300.jpg'
        },
        {
          tag: 'NHẬN DIỆN BIỂN SỐ AI LPR',
          title: 'QUA CỔNG KHÔNG DỪNG\nTRONG 1.2 GIÂY',
          desc: 'Camera AI LPR đọc biển số xe chuẩn xác hơn 98%, tự động mở thanh chắn Barrier và trừ phí qua Ví Toyota Pay.',
          ctaLabel: 'Mô phỏng cổng LPR',
          ctaNav: 'lpr',
          bg: 'assets/showcase-lpr.jpg'
        },
        {
          tag: 'CẢM BIẾN KÉP 2-IN-1',
          title: 'GIÁM SÁT 24 Ô ĐỖ\nCHÍNH XÁC 99.1%',
          desc: 'Hợp nhất cảm biến từ trường ΔB và sóng siêu âm loại bỏ hoàn toàn báo giả, dẫn đường thẳng tới ô trống gần nhất.',
          ctaLabel: 'Xem sơ đồ 24 ô đỗ',
          ctaNav: 'lots',
          bg: 'assets/showcase-sensors.jpg'
        }
      ];
      const slideIdx = ((ui.heroSlideIdx || 0) % slides.length + slides.length) % slides.length;
      const slide = slides[slideIdx];
      const headlineHtml = TPK.escHtml(slide.title).replace(/\n/g, '<br>');

      let bannerHtml = '';
      if (activeSession && activeLot) {
        bannerHtml = `<div class="alert-banner is-ok reveal-on-scroll">
          <div style="display:flex;align-items:center;gap:12px">
            <div class="kpi-ic" style="background:var(--ok-soft);color:var(--ok)">${TPK.ic('car')}</div>
            <div>
              <div style="font-weight:700;font-size:14.5px">Xe ${TPK.escHtml(user.plate)} đang đỗ tại ${TPK.escHtml(activeLot.shortName)} · Ô ${activeSession.bayId}</div>
              <div class="text-2" style="font-size:12.5px">Thời gian: <strong class="mono" data-live="active-duration">${TPK.fmtDuration(Date.now() - activeSession.checkInTs)}</strong> · Phí tạm tính: <strong class="tabular" data-live="active-fee">${TPK.fmtMoney(estFee)}</strong></div>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-action="go-lpr-out">${TPK.ic('camera', 'ic-sm')} Mô phỏng Ra cổng LPR</button>
        </div>`;
      } else if (userReserved) {
        bannerHtml = `<div class="alert-banner reveal-on-scroll">
          <div style="display:flex;align-items:center;gap:12px">
            <div class="kpi-ic" style="background:var(--warn-soft);color:var(--warn)">${TPK.ic('qr')}</div>
            <div>
              <div style="font-weight:700;font-size:14.5px">Đang giữ chỗ ô ${userReserved.bay.id} tại ${TPK.escHtml(userReserved.lot.shortName)}</div>
              <div class="text-2" style="font-size:12.5px">Đèn LED ô đỗ đang sáng Vàng chờ xe ${TPK.escHtml(user.plate)} đi qua cổng LPR.</div>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-nav="lpr">Vào cổng LPR ngay</button>
        </div>`;
      } else {
        const nearest = state.lots[0];
        const free = nearest.bays.filter((b) => b.fusionState === 'AVAILABLE').length;
        bannerHtml = `<div class="alert-banner reveal-on-scroll">
          <div style="display:flex;align-items:center;gap:12px">
            <div class="kpi-ic">${TPK.ic('map')}</div>
            <div>
              <div style="font-weight:700;font-size:14.5px">Gợi ý gần nhất: ${TPK.escHtml(nearest.name)} (${nearest.distanceKm} km)</div>
              <div class="text-2" style="font-size:12.5px">Hiện còn <strong>${free}/${nearest.bays.length} ô trống</strong> xác thực bởi cảm biến từ trường &amp; siêu âm.</div>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-nav="lots">Xem sơ đồ ô đỗ</button>
        </div>`;
      }

      const gaugePct = activeBay ? activeBay.fusionConfidence : 99;
      const gaugeVal = activeBay ? `Ô ${activeBay.id}` : 'Sẵn sàng';
      const gaugeSub = activeBay ? 'Đang đỗ' : 'Chờ vào bãi';
      const mySessions = state.sessions.filter((s) => s.userId === user.id || TPK.normalizePlate(s.plate) === TPK.normalizePlate(user.plate)).slice(0, 4);

      return `
        <!-- 1. Full-Bleed Corporate Hero Slider (Fixera Layout) -->
        <section class="hero-slider">
          <div class="hero-slide-bg parallax-bg" style="background-image:url('${slide.bg}')"></div>
          <div class="hero-slider-scrim"></div>

          <button type="button" class="hero-arrow hero-arrow-prev" data-action="hero-prev" aria-label="Slide trước">‹</button>
          <button type="button" class="hero-arrow hero-arrow-next" data-action="hero-next" aria-label="Slide tiếp theo">›</button>

          <div class="hero-slider-inner">
            <div class="hero-chip">${TPK.escHtml(slide.tag)}</div>
            <h2 class="hero-headline">${headlineHtml}</h2>
            <p class="hero-lead">${TPK.escHtml(slide.desc)}</p>

            <div class="hero-cta-row">
              <button type="button" class="btn-cta-check" data-nav="${slide.ctaNav}">
                <span>${TPK.escHtml(slide.ctaLabel)}</span>
                <span class="cta-check-box">${TPK.ic('check', 'ic-sm')}</span>
              </button>
              <button type="button" class="btn btn-secondary hero-ghost-btn" data-nav="lots">
                ${TPK.ic('map', 'ic-sm')} Tìm chỗ trống (${state.lots.reduce((sum, l) => sum + l.bays.filter((b) => b.fusionState === 'AVAILABLE').length, 0)} ô)
              </button>
            </div>

            <div class="hero-dots">
              ${slides
                .map((_, idx) => `<button type="button" class="hero-dot ${idx === slideIdx ? 'is-active' : ''}" data-action="hero-dot" data-idx="${idx}" aria-label="Slide ${idx + 1}"></button>`)
                .join('')}
            </div>
          </div>
        </section>

        <!-- 2. Overlapping Photo Collage + Editorial Feature Block -->
        <section class="editorial-section">
          <div class="editorial-grid">
            <div class="collage-stage reveal-on-scroll">
              <div class="collage-card collage-img-top parallax-up">
                <img src="assets/showcase-lpr.jpg" alt="Camera AI LPR nhận diện biển số Toyota" />
              </div>
              <div class="collage-card collage-img-bottom parallax-down">
                <img src="assets/showcase-sensors.jpg" alt="Hệ thống bãi đỗ cảm biến từ trường và siêu âm Toyota" />
              </div>
              <div class="collage-vertical-stat">
                <span class="collage-stat-num">99%</span>
                <span class="collage-stat-txt">CHUẨN XÁC<br>LPR &amp; CB</span>
              </div>
            </div>

            <div class="editorial-copy reveal-on-scroll reveal-delay-1">
              <span class="editorial-pill">CHÚNG TÔI LÀ TOYOTA SMARTPARK</span>
              <h2 class="editorial-heading">Giải pháp tối ưu về bãi đỗ xe thông minh cảm biến kép &amp; LPR</h2>
              <p class="editorial-desc">
                Toyota SmartPark tích hợp đồng bộ <strong>cảm biến từ trường (AMR)</strong>, <strong>cảm biến siêu âm 40kHz</strong> và <strong>Camera AI LPR</strong> tốc độ cao. Hệ thống giúp chủ xe tìm chỗ tức thì, qua cổng không chạm và tự động thanh toán qua Ví Toyota Pay.
              </p>

              <div class="editorial-checks">
                <div class="check-item"><span class="check-badge-circle">${TPK.ic('check', 'ic-sm')}</span><span>Nhận diện biển số &lt; 120ms</span></div>
                <div class="check-item"><span class="check-badge-circle">${TPK.ic('check', 'ic-sm')}</span><span>Cảm biến kép chống báo giả</span></div>
                <div class="check-item"><span class="check-badge-circle">${TPK.ic('check', 'ic-sm')}</span><span>Đèn LED xanh/đỏ dẫn hướng</span></div>
                <div class="check-item"><span class="check-badge-circle">${TPK.ic('check', 'ic-sm')}</span><span>Ví Toyota Pay trừ phí tự động</span></div>
                <div class="check-item"><span class="check-badge-circle">${TPK.ic('check', 'ic-sm')}</span><span>Giảm 15% riêng chủ xe Toyota</span></div>
                <div class="check-item"><span class="check-badge-circle">${TPK.ic('check', 'ic-sm')}</span><span>Giám sát an ninh NOC 24/7</span></div>
              </div>

              <div class="editorial-actions">
                <button type="button" class="btn btn-primary" style="padding:12px 24px" data-nav="lots">Xem bản đồ &amp; đặt chỗ</button>
                <div class="editorial-hotline">
                  <span class="hotline-circle">${TPK.ic('phone', 'ic-sm')}</span>
                  <div>
                    <div class="muted" style="font-size:11.5px">Bạn có thắc mắc?</div>
                    <strong class="mono" style="font-size:14.5px">1900 8868</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 3. Live Telemetry, Ví Toyota Pay & Danh sách bãi xe -->
        <section class="home-dashboard">
          <div class="section-intro reveal-on-scroll">
            <span class="section-intro-eyebrow">TRUNG TÂM ĐIỀU KHIỂN CÁ NHÂN</span>
            <h2 class="section-intro-title">Trạng thái xe &amp; Bãi đỗ trực tiếp</h2>
            <p class="section-intro-sub">Theo dõi cảm biến kép, số dư Ví Toyota Pay và điểm đỗ trống gần bạn theo thời gian thực</p>
          </div>
          ${bannerHtml}

          <div class="bento-2">
            <div class="card reveal-on-scroll" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px">
              <div class="card-head" style="margin-bottom:0">
                <div>
                  <h3 class="card-title">${TPK.ic('sensor')} Giám sát xe &amp; Cảm biến kép</h3>
                  <p class="card-sub">${activeLot ? TPK.escHtml(activeLot.name) : 'Xin chào, ' + TPK.escHtml(user.name) + ' · ' + TPK.escHtml(user.vehicleModel)}</p>
                </div>
                <span class="pill ${activeBay ? 'pill-ok' : 'pill-primary'}">${activeBay ? 'Đã khóa an toàn' : 'LPR Ready'}</span>
              </div>
              <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap">
                ${TPK.renderRingGauge(gaugePct, gaugeVal, gaugeSub, activeBay ? '#10B981' : '#EB0A1E')}
                <div style="flex:1;min-width:170px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">
                  <div class="list-row" style="padding:10px;flex-direction:column;align-items:flex-start;gap:2px">
                    <span class="muted" style="font-size:11px">Từ trường ΔB</span>
                    <strong class="mono">${activeBay ? '+' + activeBay.magneticDelta.toFixed(1) + ' µT' : 'Chờ đỗ'}</strong>
                  </div>
                  <div class="list-row" style="padding:10px;flex-direction:column;align-items:flex-start;gap:2px">
                    <span class="muted" style="font-size:11px">Siêu âm d</span>
                    <strong class="mono">${activeBay ? activeBay.ultrasonicCm + ' cm' : '—'}</strong>
                  </div>
                  <div class="list-row" style="padding:10px;flex-direction:column;align-items:flex-start;gap:2px">
                    <span class="muted" style="font-size:11px">Camera LPR</span>
                    <strong class="mono">${activeSession ? activeSession.lprConfIn + '%' : '98.7%'}</strong>
                  </div>
                  <div class="list-row" style="padding:10px;flex-direction:column;align-items:flex-start;gap:2px">
                    <span class="muted" style="font-size:11px">Thẻ RFID dự phòng</span>
                    <strong class="mono" style="font-size:11.5px">${TPK.escHtml(user.rfid)}</strong>
                  </div>
                </div>
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap">
                <button type="button" class="btn btn-primary" style="flex:1" data-nav="lots">${activeBay ? 'Xem sơ đồ &amp; cảm biến ô ' + activeBay.id : 'Đặt giữ chỗ ngay'}</button>
                <button type="button" class="btn btn-secondary" data-nav="lpr">Cổng LPR</button>
              </div>
            </div>

            <div class="toyota-wallet-card reveal-on-scroll reveal-delay-1">
              <div style="display:flex;align-items:center;justify-content:space-between">
                <div style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:14px">
                  ${TPK.toyotaEmblem(22)} THANH TOÁN ĐỖ XE
                </div>
                <span class="pill" style="background:rgba(255,255,255,0.16);color:#fff;border-color:rgba(255,255,255,0.22)">Tự động qua cổng LPR</span>
              </div>
              <div style="margin:14px 0">
                <div style="font-size:12px;opacity:0.8">Số dư thanh toán · ${TPK.escHtml(user.name)}</div>
                <div class="tabular" style="font-family:var(--font-display);font-size:32px;font-weight:800;margin-top:2px">${TPK.fmtMoney(user.balance)}</div>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
                <div style="font-size:12px;opacity:0.9">
                  Biển số liên kết: <strong class="mono">${TPK.escHtml(user.plate)}</strong>
                </div>
                <button type="button" class="btn btn-secondary btn-sm" style="background:#fff;color:#0F172A;border:0" data-nav="wallet">Thanh toán &amp; Lịch sử</button>
              </div>
            </div>
          </div>

          <div class="kpi-grid-4 reveal-on-scroll">
            <div class="kpi-card">
              <div class="kpi-top"><span>Lượt đỗ hoàn tất</span><span class="kpi-ic">${TPK.ic('car', 'ic-sm')}</span></div>
              <div class="kpi-val tabular">${user.totalVisits} lượt</div>
              <div class="kpi-foot">Xác thực tự động qua LPR</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-top"><span>Tổng chi phí đỗ xe</span><span class="kpi-ic">${TPK.ic('wallet', 'ic-sm')}</span></div>
              <div class="kpi-val tabular">${TPK.fmtMoney(user.totalSpent)}</div>
              <div class="kpi-foot">Đã áp dụng giảm giá xe Toyota</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-top"><span>Thời gian qua cổng LPR</span><span class="kpi-ic">${TPK.ic('bolt', 'ic-sm')}</span></div>
              <div class="kpi-val tabular">&lt; 1.2 giây</div>
              <div class="kpi-foot">Không dừng lấy thẻ giấy</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-top"><span>Đặc quyền xe Toyota</span><span class="kpi-ic">${TPK.ic('shield', 'ic-sm')}</span></div>
              <div class="kpi-val tabular text-ok">-${state.config.toyotaDiscountPct + tier.extraPct}%</div>
              <div class="kpi-foot">15% hãng + ${tier.extraPct}% hạng ${tier.name}</div>
            </div>
          </div>

          <div class="bento-2">
            <div class="card reveal-on-scroll">
              <div class="card-head">
                <div>
                  <h3 class="card-title">${TPK.ic('map')} Bãi đỗ Toyota gần bạn</h3>
                  <p class="card-sub">${state.lots.length} bãi Toyota đang đồng bộ trực tiếp</p>
                </div>
                <button type="button" class="btn btn-secondary btn-xs" data-nav="lots">Xem tất cả</button>
              </div>
              <div class="list-stack">
                ${state.lots
                  .map((l) => {
                    const avail = l.bays.filter((b) => b.fusionState === 'AVAILABLE').length;
                    return `<div class="list-row">
                      <div>
                        <div style="font-weight:700;font-size:14px">${TPK.escHtml(l.name)}</div>
                        <div class="muted" style="font-size:12px">${TPK.escHtml(l.address)} · ${l.distanceKm} km</div>
                      </div>
                      <div style="display:flex;align-items:center;gap:8px">
                        <span class="pill ${avail > 0 ? 'pill-ok' : 'pill-danger'}">${avail}/${l.bays.length} trống</span>
                        <button type="button" class="btn btn-secondary btn-xs" data-action="open-lot" data-lot="${l.id}">Chọn</button>
                      </div>
                    </div>`;
                  })
                  .join('')}
              </div>
            </div>

            <div class="card reveal-on-scroll reveal-delay-1">
              <div class="card-head">
                <div>
                  <h3 class="card-title">${TPK.ic('camera')} Phiên LPR gần đây</h3>
                  <p class="card-sub">Lịch sử qua cổng nhận diện biển số</p>
                </div>
                <button type="button" class="btn btn-secondary btn-xs" data-nav="lpr">Chi tiết</button>
              </div>
              <div class="list-stack">
                ${
                  mySessions.length
                    ? mySessions
                        .map((s) => {
                          const l = state.lots.find((x) => x.id === s.lotId);
                          return `<div class="list-row">
                            <div>
                              <div style="font-weight:700;font-size:13.5px">${l ? TPK.escHtml(l.shortName) : s.lotId} · Ô ${s.bayId}</div>
                              <div class="muted" style="font-size:12px">${TPK.fmtDateTime(s.checkInTs)} · LPR ${s.lprConfIn}%</div>
                            </div>
                            <div style="text-align:right">
                              <div class="tabular" style="font-weight:700">${s.status === 'ACTIVE' ? 'Đang đỗ' : TPK.fmtMoney(s.fee)}</div>
                              <span class="pill ${s.status === 'ACTIVE' ? 'pill-ok' : ''}" style="font-size:11px;padding:2px 8px">${s.status === 'ACTIVE' ? 'Hoạt động' : 'Hoàn tất'}</span>
                            </div>
                          </div>`;
                        })
                        .join('')
                    : '<div class="muted" style="font-size:13px">Chưa có lượt đỗ xe nào. Hãy trải nghiệm cổng LPR ngay!</div>'
                }
              </div>
            </div>
          </div>
        </section>
      `;
    },

    lots(state, user) {
      const cfg = state.config;
      const activeSession = user ? TPK.Engine.getActiveSessionForUser(user) : null;
      const found = activeSession ? TPK.Engine.getBayById(activeSession.lotId, activeSession.bayId) : { lot: null, bay: null };
      const bay = found.bay;
      const lot = found.lot;

      const vehicleSensorBlock = user
        ? `<div class="bento-2">
            <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px">
              <div>
                <div class="card-head">
                  <div>
                    <h3 class="card-title">${TPK.ic('car')} Xe của bạn &amp; Định danh LPR</h3>
                    <p class="card-sub">Đồng bộ tự động với Camera AI LPR và sơ đồ ô đỗ phía trên</p>
                  </div>
                  <span class="pill pill-primary">Toyota Verified</span>
                </div>
                <div class="list-stack">
                  <div class="list-row"><span>Dòng xe đăng ký</span><strong>${TPK.escHtml(user.vehicleModel)}</strong></div>
                  <div class="list-row"><span>Biển số nhận diện LPR</span><span class="lpr-plate-badge" style="font-size:14px;padding:3px 10px">${TPK.escHtml(user.plate)}</span></div>
                  <div class="list-row"><span>Thẻ RFID dự phòng</span><strong class="mono">${TPK.escHtml(user.rfid)}</strong></div>
                  <div class="list-row"><span>Vị trí hiện tại</span><span class="pill ${bay ? 'pill-ok' : ''}">${bay ? `Đang đỗ tại ${TPK.escHtml(lot.shortName)} · Ô ${bay.id}` : 'Ngoài bãi đỗ'}</span></div>
                </div>
              </div>
            </div>

            <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px">
              <div class="card-head" style="margin-bottom:0">
                <div>
                  <h3 class="card-title">${TPK.ic('sensor')} Telemetry cảm biến tại ô đỗ</h3>
                  <p class="card-sub">Độ lệch từ trường ΔB và khoảng cách siêu âm 40kHz</p>
                </div>
                <span class="pill ${bay ? 'pill-ok' : ''}">${bay ? 'Đang giám sát kép' : 'Chưa vào ô'}</span>
              </div>
              ${
                bay
                  ? `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
                      <div class="matrix-card">
                        <div class="muted" style="font-size:12px">Từ trường nền / Đo được</div>
                        <div class="mono" style="font-size:20px;font-weight:800;margin-top:4px">${bay.magneticVal} µT</div>
                        <div class="text-ok" style="font-size:12px;margin-top:4px">Độ lệch ΔB = +${bay.magneticDelta.toFixed(1)} µT (≥ ${cfg.magThreshold} µT)</div>
                      </div>
                      <div class="matrix-card">
                        <div class="muted" style="font-size:12px">Khoảng cách Siêu âm</div>
                        <div class="mono" style="font-size:20px;font-weight:800;margin-top:4px">${bay.ultrasonicCm} cm</div>
                        <div class="text-ok" style="font-size:12px;margin-top:4px">Ngưỡng phát hiện ≤ ${cfg.ultraThreshold} cm</div>
                      </div>
                      <div class="matrix-card">
                        <div class="muted" style="font-size:12px">Độ tin cậy Sensor Fusion</div>
                        <div class="mono" style="font-size:20px;font-weight:800;margin-top:4px">${bay.fusionConfidence}%</div>
                        <div class="muted" style="font-size:12px;margin-top:4px">Pin node cảm biến: ${bay.sensorBattery}%</div>
                      </div>
                      <div class="matrix-card">
                        <div class="muted" style="font-size:12px">Thời gian đỗ thực tế</div>
                        <div class="mono" data-live="active-duration" style="font-size:20px;font-weight:800;margin-top:4px">${TPK.fmtDuration(Date.now() - activeSession.checkInTs)}</div>
                        <div class="muted" style="font-size:12px;margin-top:4px">Đèn LED ô: Đỏ (Đã có xe)</div>
                      </div>
                    </div>`
                  : `<div class="empty-sensor-box">
                      <p class="muted" style="margin-bottom:14px;max-width:360px">Xe của bạn hiện chưa đỗ trong bãi. Chọn một ô màu Xanh ở sơ đồ phía trên để đặt giữ chỗ hoặc vào cổng LPR.</p>
                      <button type="button" class="btn btn-primary" data-nav="lpr">${TPK.ic('camera', 'ic-sm')} Vào cổng LPR ngay</button>
                    </div>`
              }
            </div>
          </div>`
        : '';

      return `
        ${TPK.SharedViews.renderNetworkMapAndSchematic(state, { isAdmin: false })}
        ${vehicleSensorBlock}
        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('wallet')} Bảng giá &amp; Cơ chế hợp nhất cảm biến</h3>
              <p class="card-sub">Tính phí tự động khi ra cổng LPR · Hợp nhất ΔB + Siêu âm xác nhận xe thật</p>
            </div>
            <span class="pill pill-primary">Miễn phí ${cfg.freeMinutes} phút đầu</span>
          </div>
          <div class="bento-3">
            <div class="pricing-tile">
              <span class="muted" style="font-size:12px;font-weight:600">Giờ đầu tiên</span>
              <div class="pricing-tile-val tabular">${TPK.fmtMoney(cfg.firstHourFee)}</div>
              <span class="muted" style="font-size:12px">Sau ${cfg.freeMinutes} phút miễn phí đón/trả</span>
            </div>
            <div class="pricing-tile">
              <span class="muted" style="font-size:12px;font-weight:600">Mỗi giờ tiếp theo</span>
              <div class="pricing-tile-val tabular">${TPK.fmtMoney(cfg.nextHourFee)}</div>
              <span class="muted" style="font-size:12px">Làm tròn tự động qua cổng LPR</span>
            </div>
            <div class="pricing-tile">
              <span class="muted" style="font-size:12px;font-weight:600">Đặc quyền xe Toyota</span>
              <div class="pricing-tile-val tabular text-ok">-${cfg.toyotaDiscountPct}%</div>
              <span class="muted" style="font-size:12px">Cộng dồn hạng Toyota Club &amp; Voucher</span>
            </div>
          </div>
        </div>
      `;
    },

    lpr(state, user) {
      const selectedLot = state.lots.find((l) => l.id === state.selectedLotId) || state.lots[0];
      const activeSession = TPK.Engine.getActiveSessionForUser(user);
      const defaultDir = activeSession ? 'OUT' : 'IN';
      const emptyBays = selectedLot.bays.filter((b) => b.fusionState === 'AVAILABLE' || (b.fusionState === 'RESERVED' && b.reservedByUserId === user.id));
      const est = activeSession ? TPK.Engine.calculateFee(Date.now() - activeSession.checkInTs, user) : null;
      const step = state.lprStep || 0;
      const pass = state.activePass;
      const last = state.lastLprResult || {};

      const stepsInfo = [
        { n: 1, title: 'Camera AI LPR chụp & tách biển số', desc: 'Tự động phát hiện khung biển số Việt Nam, khử nhiễu và OCR đa khung hình.' },
        { n: 2, title: 'Đối chiếu danh sách xe Toyota & Blacklist', desc: 'Kiểm tra chủ xe Toyota Club, đặt chỗ trước và danh sách cảnh báo an ninh.' },
        { n: 3, title: defaultDir === 'IN' ? 'Định tuyến ô trống tối ưu' : 'Tính phí tự động qua Toyota Pay', desc: defaultDir === 'IN' ? 'Chọn ô phù hợp (Standard / Hybrid-EV / VIP) còn trống.' : 'Miễn phí 15 phút đầu, áp dụng giảm 15% Toyota + Voucher.' },
        { n: 4, title: 'Hợp nhất cảm biến Từ trường ΔB & Siêu âm', desc: 'Xác thực xe vào/rời ô đỗ thực tế, cập nhật LED xanh/đỏ.' },
        { n: 5, title: 'Mở Barrier tự động & Ghi nhận hóa đơn', desc: 'Mở thanh chắn trong 0.4s và xuất biên lai điện tử.' }
      ];

      return `
        <div class="bento-2">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">${TPK.ic('camera')} Điều khiển &amp; Mô phỏng cổng LPR</h3>
                <p class="card-sub">Thử nghiệm luồng xe vào/ra bãi bằng nhận diện biển số tự động</p>
              </div>
              <span class="pill pill-primary">${activeSession ? 'Xe đang trong bãi' : 'Xe đang ngoài bãi'}</span>
            </div>

            <form id="lprSimForm">
              <div class="field">
                <label>Bãi đỗ xe Toyota</label>
                <select class="select" name="lotId" id="lprLotSelect">
                  ${state.lots.map((l) => `<option value="${l.id}" ${l.id === selectedLot.id ? 'selected' : ''}>${TPK.escHtml(l.name)} (${l.bays.filter((b) => b.fusionState === 'AVAILABLE').length} trống)</option>`).join('')}
                </select>
              </div>
              <div class="bento-2" style="gap:10px">
                <div class="field">
                  <label>Chiều di chuyển qua cổng</label>
                  <select class="select" name="direction" id="lprDirSelect">
                    <option value="IN" ${defaultDir === 'IN' ? 'selected' : ''}>Cổng VÀO (Entry LPR)</option>
                    <option value="OUT" ${defaultDir === 'OUT' ? 'selected' : ''}>Cổng RA (Exit LPR &amp; Thanh toán)</option>
                  </select>
                </div>
                <div class="field">
                  <label>Biển số xe quét</label>
                  <input class="input mono" name="plate" value="${TPK.escHtml(user.plate)}" required />
                </div>
              </div>
              <div class="bento-2" style="gap:10px">
                <div class="field">
                  <label>Chọn ô đỗ (khi vào bãi)</label>
                  <select class="select" name="bayId">
                    <option value="AUTO">Tự động định tuyến ô trống tốt nhất</option>
                    ${emptyBays.map((b) => `<option value="${b.id}">Ô ${b.id} (${b.zone})</option>`).join('')}
                  </select>
                </div>
                <div class="field">
                  <label>Mã giảm giá (khi ra cổng)</label>
                  <select class="select" name="voucherCode">
                    <option value="">Không dùng voucher</option>
                    ${state.vouchers.filter((v) => v.active).map((v) => `<option value="${v.code}">${v.code} — ${v.type === 'fixed' ? '-' + TPK.fmtMoney(v.amount) : '-' + v.amount + '%'}</option>`).join('')}
                  </select>
                </div>
              </div>

              ${
                est
                  ? `<div class="list-row" style="margin-bottom:12px">
                      <div>
                        <div style="font-size:12px;color:var(--muted)">Phiên đang đỗ tại ô ${activeSession.bayId}</div>
                        <div style="font-weight:700">Ước tính phí hiện tại (đã giảm Toyota -15%)</div>
                      </div>
                      <strong class="tabular text-primary" style="font-size:17px">${TPK.fmtMoney(est.finalFee)}</strong>
                    </div>`
                  : ''
              }

              <div class="field">
                <label>Ảnh chụp biển số (tùy chọn · Camera / Tệp ảnh)</label>
                <div class="file-drop-box">
                  <input class="file-drop-input" type="file" id="lprPhotoInput" accept="image/*" capture="environment" />
                  ${TPK.Engine.getUi().lprPreviewPhoto ? '<button type="button" class="btn btn-secondary btn-sm" data-action="clear-lpr-photo">Xóa ảnh</button>' : ''}
                </div>
              </div>

              <div style="display:flex;gap:10px;flex-wrap:wrap">
                <button type="submit" class="btn btn-primary" style="flex:1">${TPK.ic('camera', 'ic-sm')} Quét LPR &amp; Mở Barrier</button>
                <button type="button" class="btn btn-secondary" data-action="gen-qr">${TPK.ic('qr', 'ic-sm')} Tạo vé QR dự phòng</button>
              </div>
            </form>

            <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
              <div>
                <div style="font-size:13px;font-weight:700">Vé QR &amp; Thẻ từ RFID dự phòng</div>
                <div class="muted" style="font-size:12px">RFID: <span class="mono">${TPK.escHtml(user.rfid)}</span> · Dùng khi biển số quá mờ</div>
                ${
                  pass
                    ? `<div class="mono" style="font-size:11.5px;margin-top:6px;color:var(--ok)">${TPK.escHtml(pass.token)} · <span data-live="pass-countdown">${Math.max(0, Math.floor((pass.expiresAt - Date.now()) / 1000))}s</span></div>`
                    : ''
                }
              </div>
              ${pass ? `<div class="qr-box">${TPK.renderQrSvg(pass.token, 108)}</div>` : ''}
            </div>
          </div>

          <div class="card" style="display:flex;flex-direction:column;gap:14px">
            <div class="card-head" style="margin-bottom:0">
              <div>
                <h3 class="card-title">${TPK.ic('bolt')} Camera LPR trực tiếp &amp; Tiến trình 5 bước</h3>
                <p class="card-sub">Hiển thị khung ảnh OCR AI và trạng thái xử lý Barrier từng bước</p>
              </div>
              <span class="pill ${last.status === 'BLACKLIST' || last.status === 'JAMMED' ? 'pill-danger' : last.status === 'LOW_CONF' ? 'pill-warn' : 'pill-ok'}">${TPK.escHtml(last.status || 'READY')}</span>
            </div>

            ${TPK.renderLprCameraViewport(Object.assign({}, last, { capturedPhoto: TPK.Engine.getUi().lprPreviewPhoto }))}

            <div class="list-row" style="padding:10px 14px">
              <span style="font-size:12.5px">${TPK.escHtml(last.note || 'Sẵn sàng xử lý xe qua cổng')}</span>
              <span class="lpr-plate-badge" style="font-size:13px;padding:3px 10px">${TPK.escHtml(last.plate || user.plate)}</span>
            </div>

            <div class="stepper-list">
              ${stepsInfo
                .map((s) => {
                  const cls = step > s.n || (step === 5 && s.n === 5) ? 'is-done' : step === s.n ? 'is-active' : '';
                  return `<div class="step-row ${cls}">
                    <span class="step-num">${cls === 'is-done' ? '✓' : s.n}</span>
                    <div>
                      <div style="font-weight:700;font-size:13px">${s.title}</div>
                      <div class="muted" style="font-size:11.5px;margin-top:2px">${s.desc}</div>
                    </div>
                  </div>`;
                })
                .join('')}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('book')} Nhật ký nhận diện LPR gần nhất</h3>
              <p class="card-sub">${Math.min(8, state.lprLogs.length)} lượt nhận diện mới nhất toàn hệ thống</p>
            </div>
            <span class="pill tabular">${Math.min(8, state.lprLogs.length)} bản ghi</span>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Thời gian</th><th>Cổng Camera</th><th>Chiều</th><th>Biển số</th><th>Độ tin cậy</th><th>Ô đỗ</th><th>Phí thu</th><th>Ghi chú</th></tr>
              </thead>
              <tbody>
                ${state.lprLogs
                  .slice(0, 8)
                  .map(
                    (log) => `<tr>
                      <td class="mono">${TPK.fmtDateTime(log.ts)}</td>
                      <td>${TPK.escHtml(log.cameraId)}</td>
                      <td><span class="pill ${log.direction === 'IN' ? 'pill-ev' : 'pill-primary'}">${log.direction === 'IN' ? 'VÀO' : 'RA'}</span></td>
                      <td class="mono"><strong>${TPK.escHtml(log.plate)}</strong></td>
                      <td class="tabular">${log.confidence}%</td>
                      <td class="mono">${TPK.escHtml(log.bayId)}</td>
                      <td class="tabular">${log.fee ? TPK.fmtMoney(log.fee) : '—'}</td>
                      <td class="muted">${TPK.escHtml(log.note)}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    },

    wallet(state, user) {
      const myTx = state.transactions.filter((t) => t.userId === user.id);
      const mySessions = state.sessions.filter(
        (s) => s.userId === user.id || TPK.normalizePlate(s.plate) === TPK.normalizePlate(user.plate)
      );

      return `
        <div class="bento-2">
          <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:16px">
            <div>
              <div class="card-head">
                <div>
                  <h3 class="card-title">${TPK.ic('wallet')} Ví Toyota Pay &amp; Nạp số dư</h3>
                  <p class="card-sub">Trừ phí tự động không chạm qua cổng LPR</p>
                </div>
                <span class="pill pill-primary">Liên kết LPR</span>
              </div>
              <div class="toyota-wallet-card">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <span style="display:flex;align-items:center;gap:8px;font-weight:700">${TPK.toyotaEmblem(22)} THANH TOÁN ĐỖ XE LPR</span>
                  <span class="mono" style="font-size:12px">${TPK.escHtml(user.rfid)}</span>
                </div>
                <div style="margin:12px 0">
                  <div style="font-size:12px;opacity:0.8">Số dư thanh toán tự động</div>
                  <div class="tabular" style="font-family:var(--font-display);font-size:32px;font-weight:800">${TPK.fmtMoney(user.balance)}</div>
                </div>
                <div style="font-size:12px;opacity:0.88">Chủ xe: <strong>${TPK.escHtml(user.name)}</strong> · ${TPK.escHtml(user.plate)}</div>
              </div>
            </div>

            <form id="topupForm">
              <div class="field">
                <label>Phương thức thanh toán / Nạp số dư (mô phỏng)</label>
                <select class="select" name="method">
                  <option value="VietQR Ngân hàng">VietQR / Chuyển khoản 24/7</option>
                  <option value="MoMo">Ví MoMo</option>
                  <option value="ZaloPay">Ví ZaloPay</option>
                  <option value="Thẻ Visa / Mastercard">Thẻ quốc tế Visa / Mastercard</option>
                </select>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
                ${[50000, 100000, 200000, 500000, 1000000]
                  .map((amt) => `<button type="button" class="demo-chip" data-action="quick-topup" data-amount="${amt}">+${TPK.fmtNumber(amt)}đ</button>`)
                  .join('')}
              </div>
              <div style="display:flex;gap:10px">
                <input class="input tabular" type="number" min="10000" step="10000" name="amount" id="topupAmountInput" value="200000" placeholder="Nhập số tiền (đ)" />
                <button type="submit" class="btn btn-primary">Nạp số dư</button>
              </div>
            </form>
          </div>

          <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px">
            <div>
              <div class="card-head">
                <div>
                  <h3 class="card-title">${TPK.ic('wallet')} Chi phí đỗ xe 7 ngày</h3>
                  <p class="card-sub">Thống kê chi tiêu đỗ xe theo ngày trong tuần</p>
                </div>
                <span class="pill">Tự động qua LPR</span>
              </div>
              ${TPK.renderBarChart(state.spendingSeries, '#EB0A1E')}
            </div>
            <div>
              <div style="font-weight:700;font-size:13.5px;margin-bottom:8px">Chính sách tính phí minh bạch</div>
              <div class="list-stack">
                <div class="list-row" style="padding:9px 12px"><span>Miễn phí đón/trả nhanh</span><strong>${state.config.freeMinutes} phút đầu</strong></div>
                <div class="list-row" style="padding:9px 12px"><span>Giờ đầu / Giờ tiếp theo</span><strong>${TPK.fmtMoney(state.config.firstHourFee)} / ${TPK.fmtMoney(state.config.nextHourFee)}</strong></div>
                <div class="list-row" style="padding:9px 12px"><span>Giảm giá riêng xe Toyota</span><strong class="text-ok">-${state.config.toyotaDiscountPct}%</strong></div>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('book')} Lịch sử giao dịch &amp; Thanh toán</h3>
              <p class="card-sub">Biến động số dư nạp ví và trừ phí đỗ xe tự động</p>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span class="pill tabular">${myTx.length} giao dịch</span>
              <button type="button" class="btn btn-secondary btn-sm" data-action="export-my-tx">${TPK.ic('download', 'ic-sm')} Xuất CSV</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Mã GD</th><th>Thời gian</th><th>Nội dung</th><th>Phương thức</th><th>Số tiền</th><th>Trạng thái</th></tr>
              </thead>
              <tbody>
                ${myTx
                  .map(
                    (tx) => `<tr>
                      <td class="mono">${tx.id}</td>
                      <td class="mono">${TPK.fmtDateTime(tx.ts)}</td>
                      <td>${TPK.escHtml(tx.title)}</td>
                      <td>${TPK.escHtml(tx.method)}</td>
                      <td class="tabular ${tx.amount >= 0 ? 'text-ok' : 'text-danger'}"><strong>${tx.amount >= 0 ? '+' : ''}${TPK.fmtMoney(tx.amount)}</strong></td>
                      <td><span class="pill pill-ok">Thành công</span></td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('car')} Lịch sử lượt đỗ xe qua cổng LPR (${TPK.escHtml(user.plate)})</h3>
              <p class="card-sub">Chi tiết giờ vào/ra, độ tin cậy OCR và mức phí từng phiên</p>
            </div>
            <span class="pill tabular">${mySessions.length} lượt đỗ</span>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Mã phiên</th><th>Bãi đỗ</th><th>Ô</th><th>Giờ vào</th><th>Giờ ra</th><th>LPR Vào/Ra</th><th>Phí đỗ</th><th>Trạng thái</th></tr></thead>
              <tbody>
                ${mySessions
                  .map((s) => {
                    const l = state.lots.find((x) => x.id === s.lotId);
                    return `<tr>
                      <td class="mono">${s.id}</td>
                      <td>${l ? TPK.escHtml(l.shortName) : s.lotId}</td>
                      <td class="mono">${s.bayId}</td>
                      <td class="mono">${TPK.fmtDateTime(s.checkInTs)}</td>
                      <td class="mono">${s.checkOutTs ? TPK.fmtDateTime(s.checkOutTs) : 'Đang đỗ'}</td>
                      <td class="mono">${s.lprConfIn}% / ${s.lprConfOut ? s.lprConfOut + '%' : '—'}</td>
                      <td class="tabular">${s.status === 'ACTIVE' ? 'Tạm tính' : TPK.fmtMoney(s.fee)}</td>
                      <td><span class="pill ${s.status === 'ACTIVE' ? 'pill-ok' : ''}">${s.status === 'ACTIVE' ? 'Hoạt động' : 'Hoàn tất'}</span></td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    },

    vehicle(state, user) {
      return TPK.CustomerViews.lots(state, user);
    },

    rewards(state, user) {
      const ui = TPK.Engine.getUi();
      const tier = TPK.Engine.getTier(user.points);
      const kmDay = ui.savingsKmPerDay || 25;
      const monthlyVisits = Math.max(8, Math.round(kmDay * 0.8));
      const hoursSaved = (monthlyVisits * 0.22).toFixed(1);
      const co2Saved = (monthlyVisits * 0.65).toFixed(1);
      const moneySaved = monthlyVisits * 12000;

      return `
        <div class="hero-banner">
          <div style="position:relative;z-index:2">
            <div style="font-size:12.5px;font-weight:700;opacity:0.9">${tier.icon} TOYOTA MOBILITY CLUB · HẠNG ${tier.name.toUpperCase()}</div>
            <h2 class="tabular" style="font-size:32px;font-weight:800;margin-top:4px">${user.points} điểm thưởng</h2>
            <p style="font-size:13px;opacity:0.88;margin-top:4px">Hạng hiện tại giảm thêm <strong>${tier.extraPct}%</strong> (cộng dồn với 15% ưu đãi xe Toyota).</p>
            <div class="hero-tier-bar"><div class="hero-tier-fill" style="width:${tier.pct}%"></div></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;position:relative;z-index:2">
            <span class="pill" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.2)">🥉 Đồng 0%</span>
            <span class="pill" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.2)">🥈 Bạc -5%</span>
            <span class="pill" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.2)">🥇 Vàng -10%</span>
            <span class="pill" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.2)">💎 Kim cương -15%</span>
          </div>
        </div>

        <div class="bento-3">
          <div class="card">
            <h3 class="card-title">${TPK.ic('check')} Điểm danh 7 ngày</h3>
            <p class="card-sub">Chuỗi hiện tại: <strong>${user.streakDays || 0}/7 ngày</strong> (+5đ/ngày, ngày 7 +20đ)</p>
            <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin:14px 0">
              ${[1, 2, 3, 4, 5, 6, 7]
                .map((d) => `<div style="text-align:center;padding:8px 2px;border-radius:10px;font-size:11px;font-weight:700;background:${d <= (user.streakDays || 0) ? 'var(--primary-soft)' : 'var(--surface-2)'};border:1px solid ${d <= (user.streakDays || 0) ? 'var(--primary)' : 'var(--border)'}">N${d}</div>`)
                .join('')}
            </div>
            <button type="button" class="btn btn-primary btn-full" data-action="daily-checkin">Điểm danh hôm nay (+5đ)</button>
          </div>

          <div class="card" style="display:flex;flex-direction:column;justify-content:space-between">
            <div>
              <h3 class="card-title">${TPK.ic('gift')} Hộp quà may mắn hằng ngày</h3>
              <p class="card-sub">Cơ hội nhận ngay tới 15.000₫ tiền gửi xe &amp; +25 điểm Club mỗi ngày.</p>
            </div>
            <div style="text-align:center;font-size:44px;margin:10px 0">🎁</div>
            <button type="button" class="btn btn-primary btn-full" data-action="open-gift">✨ Mở hộp quà ngay</button>
          </div>

          <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px">
            <div>
              <h3 class="card-title">${TPK.ic('users')} Giới thiệu chủ xe Toyota</h3>
              <p class="card-sub">Nhận ngay <strong>+20.000₫</strong> &amp; +20đ khi nhập mã giới thiệu.</p>
              <div class="list-row" style="margin-top:10px;padding:8px 12px">
                <strong class="mono">${TPK.escHtml(user.referralCode)}</strong>
                <button type="button" class="btn btn-secondary btn-xs" data-action="copy-text" data-text="${TPK.escHtml(user.referralCode)}">Sao chép</button>
              </div>
            </div>
            <form id="referralForm" style="display:flex;gap:8px">
              <input class="input mono" name="code" placeholder="Nhập mã (vd TOYOTA-LINH68)" ${user.referralRedeemed ? 'disabled' : ''} />
              <button type="submit" class="btn btn-primary btn-sm" ${user.referralRedeemed ? 'disabled' : ''}>Nhận</button>
            </form>
          </div>
        </div>

        <div class="bento-2">
          <div class="card">
            <div class="card-head">
              <h3 class="card-title">${TPK.ic('gift')} Kho Voucher &amp; Đổi điểm</h3>
            </div>
            <div class="list-stack">
              ${state.vouchers
                .filter((v) => v.active)
                .map(
                  (v) => `<div class="list-row">
                    <div>
                      <div style="font-weight:700;font-size:13.5px"><span class="mono text-primary">${TPK.escHtml(v.code)}</span> · ${TPK.escHtml(v.title)}</div>
                      <div class="muted" style="font-size:12px">${TPK.escHtml(v.desc)}</div>
                    </div>
                    <button type="button" class="btn btn-secondary btn-xs" data-action="copy-text" data-text="${TPK.escHtml(v.code)}">Lưu mã</button>
                  </div>`
                )
                .join('')}
            </div>
            <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-outline-ok btn-sm" data-action="redeem-pts" data-pts="50" data-money="15000" data-title="Đổi 50đ lấy +15.000₫">50đ → +15.000₫</button>
              <button type="button" class="btn btn-outline-ok btn-sm" data-action="redeem-pts" data-pts="100" data-money="35000" data-title="Đổi 100đ lấy +35.000₫">100đ → +35.000₫</button>
              <button type="button" class="btn btn-outline-ok btn-sm" data-action="redeem-pts" data-pts="200" data-money="80000" data-title="Đổi 200đ lấy +80.000₫">200đ → +80.000₫</button>
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">${TPK.ic('bolt')} Máy tính hiệu quả Bãi đỗ thông minh</h3>
                <p class="card-sub">Kéo thanh trượt theo quãng đường di chuyển hằng ngày của bạn</p>
              </div>
              <span class="pill pill-primary mono" id="savingsKmBadge">${kmDay} km/ngày</span>
            </div>
            <input type="range" id="savingsSlider" min="5" max="80" value="${kmDay}" style="width:100%;accent-color:var(--primary);margin:10px 0 16px" />
            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
              <div class="matrix-card"><div class="muted" style="font-size:12px">Lượt đỗ ước tính / tháng</div><div class="kpi-val tabular" id="savVisits">${monthlyVisits} lượt</div></div>
              <div class="matrix-card"><div class="muted" style="font-size:12px">Thời gian tìm chỗ tiết kiệm</div><div class="kpi-val tabular text-cyan" id="savHours">${hoursSaved} giờ</div></div>
              <div class="matrix-card"><div class="muted" style="font-size:12px">Giảm phát thải CO₂ lòng vòng</div><div class="kpi-val tabular text-ok" id="savCo2">${co2Saved} kg</div></div>
              <div class="matrix-card"><div class="muted" style="font-size:12px">Tiết kiệm chi phí / tháng</div><div class="kpi-val tabular text-primary" id="savMoney">${TPK.fmtMoney(moneySaved)}</div></div>
            </div>
          </div>
        </div>
      `;
    },

    guide(state) {
      const ui = TPK.Engine.getUi();
      const doneCount = ui.checklistSteps.filter((s) => state.checklistDone.includes(s.id)).length;
      const pct = Math.round((doneCount / ui.checklistSteps.length) * 100);
      const tab = ui.guideTab || 'customer';

      return `
        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">${TPK.ic('book')} Lộ trình làm quen Toyota SmartPark</h3>
              <p class="card-sub">Đã hoàn thành ${doneCount}/${ui.checklistSteps.length} bước trải nghiệm (${pct}%)</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-action="open-guide-modal">${TPK.ic('help', 'ic-sm')} Tóm tắt nhanh</button>
          </div>
          <div class="progress-track" style="margin-bottom:14px"><div class="progress-fill" style="width:${pct}%"></div></div>
          <div class="list-stack">
            ${ui.checklistSteps
              .map((st) => {
                const ok = state.checklistDone.includes(st.id);
                return `<div class="list-row">
                  <div style="display:flex;align-items:center;gap:10px">
                    <span class="pill ${ok ? 'pill-ok' : ''}">${ok ? '✓ Xong' : 'Chờ'}</span>
                    <div>
                      <div style="font-weight:700;font-size:13.5px">${st.title}</div>
                      <div class="muted" style="font-size:12px">${st.desc}</div>
                    </div>
                  </div>
                  <button type="button" class="btn btn-secondary btn-xs" data-nav="${st.route}">Mở ngay</button>
                </div>`;
              })
              .join('')}
          </div>
        </div>

        <div class="card">
          <div class="seg-tabs" style="max-width:560px;margin-top:0">
            <button type="button" class="seg-tab ${tab === 'customer' ? 'is-active' : ''}" data-action="guide-tab" data-tab="customer">🚗 Chủ xe Toyota</button>
            <button type="button" class="seg-tab ${tab === 'tech' ? 'is-active' : ''}" data-action="guide-tab" data-tab="tech">🔬 Cảm biến kép &amp; LPR</button>
            <button type="button" class="seg-tab ${tab === 'faq' ? 'is-active' : ''}" data-action="guide-tab" data-tab="faq">❓ Hỏi đáp</button>
          </div>
          ${
            tab === 'customer'
              ? `<div class="list-stack">
                  <div class="list-row"><div><strong>Bước 1 — Xem chỗ trống &amp; Đặt giữ chỗ</strong><div class="muted" style="font-size:12.5px">Mở tab Bản đồ &amp; Sơ đồ bãi, xem trạng thái thời gian thực của 24 ô và chạm "Giữ chỗ nhanh".</div></div></div>
                  <div class="list-row"><div><strong>Bước 2 — Qua cổng tự động bằng AI LPR</strong><div class="muted" style="font-size:12.5px">Camera LPR đọc biển số trong &lt; 120ms, đối chiếu đặt chỗ và tự động mở thanh chắn Barrier.</div></div></div>
                  <div class="list-row"><div><strong>Bước 3 — Đỗ đúng ô đèn LED xanh/vàng</strong><div class="muted" style="font-size:12.5px">Cảm biến từ trường &amp; siêu âm xác nhận xe đã đỗ ổn định và chuyển LED sang đỏ.</div></div></div>
                  <div class="list-row"><div><strong>Bước 4 — Ra cổng không chạm</strong><div class="muted" style="font-size:12.5px">LPR Cổng Ra tự tính phí, áp dụng ưu đãi -15% Toyota, trừ Ví Toyota Pay và mở Barrier.</div></div></div>
                </div>`
              : tab === 'tech'
              ? `<div class="bento-3">
                  <div class="matrix-card"><strong>1. Cảm biến từ trường (AMR/HMC5883L)</strong><p class="muted" style="font-size:12.5px;margin-top:6px">Đo biến thiên từ trường Trái Đất ΔB (µT) gây ra bởi khối kim loại thân xe ô tô. Khi |ΔB| ≥ ${state.config.magThreshold} µT, xác nhận vật thể sắt từ.</p></div>
                  <div class="matrix-card"><strong>2. Cảm biến siêu âm 40kHz</strong><p class="muted" style="font-size:12.5px;margin-top:6px">Đo khoảng cách từ trần/gờ tới nóc hoặc gầm xe. Trống: ~220 cm; Có xe: ≤ ${state.config.ultraThreshold} cm. Kết hợp giúp loại bỏ 99.6% báo giả.</p></div>
                  <div class="matrix-card"><strong>3. Nhận diện biển số AI LPR</strong><p class="muted" style="font-size:12.5px;margin-top:6px">YOLOv8 + OCR chuyên biệt biển số Việt Nam kết hợp đèn hồng ngoại IR. Ngưỡng tin cậy tự động mở cổng: ≥ ${state.config.lprMinConfidence}%.</p></div>
                </div>`
              : `<div class="list-stack">
                  <div class="list-row"><div><strong>Nếu biển số xe bị bùn che mờ thì sao?</strong><div class="muted" style="font-size:12.5px">Bạn có thể quét mã QR dự phòng trong mục Cổng LPR hoặc chạm thẻ RFID gắn trên kính lái.</div></div></div>
                  <div class="list-row"><div><strong>Tại sao cần cả cảm biến từ trường lẫn siêu âm?</strong><div class="muted" style="font-size:12.5px">Siêu âm phân biệt xe với người đi bộ không tốt nếu đứng lâu, còn từ trường dễ nhiễu điện; hợp nhất 2 tín hiệu cho độ chính xác &gt; 99%.</div></div></div>
                </div>`
          }
        </div>
      `;
    },

    feedback(state, user) {
      return `
        <div class="bento-2">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">${TPK.ic('star')} Đánh giá trải nghiệm Toyota SmartPark</h3>
                <p class="card-sub">${user.feedbackRated ? 'Bạn đã nhận thưởng đánh giá lần đầu' : 'Đánh giá lần đầu nhận ngay +20 điểm &amp; +15.000₫ vào ví!'}</p>
              </div>
              <span class="pill pill-ok">+15.000₫ + 20đ</span>
            </div>
            <form id="feedbackForm">
              <div class="field">
                <label>Mức độ hài lòng</label>
                <div style="display:flex;gap:8px" id="starPicker">
                  ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="demo-chip star-btn ${n <= 5 ? 'is-selected' : ''}" data-action="pick-star" data-star="${n}" style="font-size:16px;padding:6px 12px;color:#FBBF24">★</button>`).join('')}
                </div>
                <input type="hidden" name="rating" id="feedbackRatingInput" value="5" />
              </div>
              <div class="field">
                <label>Chủ đề góp ý</label>
                <select class="select" name="topic">
                  <option value="LPR & Barrier">Camera LPR &amp; Barrier</option>
                  <option value="Cảm biến tìm chỗ">Cảm biến từ trường / siêu âm</option>
                  <option value="Giao diện Toyota">Giao diện Toyota SmartPark</option>
                  <option value="Ví Toyota Pay">Ví Toyota Pay &amp; Bảng giá</option>
                  <option value="Báo lỗi">Báo lỗi kỹ thuật</option>
                </select>
              </div>
              <div class="field">
                <label>Ý kiến của bạn</label>
                <textarea class="textarea" name="comment" rows="3" placeholder="Chia sẻ cảm nhận về tốc độ quét biển số, sơ đồ ô đỗ..."></textarea>
              </div>
              <button type="submit" class="btn btn-primary btn-full">${TPK.ic('send', 'ic-sm')} Gửi góp ý</button>
            </form>
          </div>

          <div class="card">
            <div class="card-head">
              <h3 class="card-title">${TPK.ic('users')} Đánh giá từ cộng đồng chủ xe</h3>
              <span class="pill pill-warn">4.95 ★</span>
            </div>
            <div class="list-stack">
              ${state.feedback
                .map(
                  (fb) => `<div class="list-row" style="flex-direction:column;align-items:flex-start;gap:6px">
                    <div style="width:100%;display:flex;justify-content:space-between;align-items:center">
                      <strong>${TPK.escHtml(fb.userName)} · <span class="mono">${TPK.escHtml(fb.plate)}</span></strong>
                      <span style="color:#FBBF24">${'★'.repeat(fb.rating)}</span>
                    </div>
                    <div class="text-2" style="font-size:13px">${TPK.escHtml(fb.comment)}</div>
                    <div class="muted" style="font-size:11.5px">${TPK.escHtml(fb.topic)} · ${TPK.fmtDateTime(fb.ts)}</div>
                  </div>`
                )
                .join('')}
            </div>
          </div>
        </div>
      `;
    },

    profile(state, user) {
      const ui = TPK.Engine.getUi();
      const initials = user.name.split(' ').slice(-2).map((w) => w[0]).join('').toUpperCase();
      return `
        <div class="bento-2">
          <div class="card">
            <div style="display:flex;align-items:center;gap:14px;margin-bottom:18px">
              <div class="avatar" style="width:58px;height:58px;font-size:20px;border-radius:18px">${TPK.escHtml(initials)}</div>
              <div>
                <h3 style="font-size:20px;font-weight:800">${TPK.escHtml(user.name)}</h3>
                <div class="muted" style="font-size:13px">${TPK.escHtml(user.email)} · ${TPK.escHtml(user.phone)}</div>
                <span class="pill pill-primary" style="margin-top:6px">${TPK.escHtml(user.vehicleModel)}</span>
              </div>
            </div>
            <div class="bento-3" style="gap:10px;margin-bottom:18px">
              <div class="list-row" style="flex-direction:column;align-items:flex-start;padding:10px"><span class="muted" style="font-size:11px">Lượt đỗ</span><strong>${user.totalVisits}</strong></div>
              <div class="list-row" style="flex-direction:column;align-items:flex-start;padding:10px"><span class="muted" style="font-size:11px">Điểm Club</span><strong>${user.points}</strong></div>
              <div class="list-row" style="flex-direction:column;align-items:flex-start;padding:10px"><span class="muted" style="font-size:11px">Thẻ RFID</span><strong class="mono" style="font-size:11.5px">${TPK.escHtml(user.rfid)}</strong></div>
            </div>
            <form id="profileForm">
              <div class="field"><label>Họ và tên</label><input class="input" name="name" value="${TPK.escHtml(user.name)}" required /></div>
              <div class="bento-2" style="gap:10px">
                <div class="field"><label>Số điện thoại</label><input class="input" name="phone" value="${TPK.escHtml(user.phone)}" required /></div>
                <div class="field"><label>Biển số xe LPR</label><input class="input mono" name="plate" value="${TPK.escHtml(user.plate)}" required /></div>
              </div>
              <div class="bento-2" style="gap:10px">
                <div class="field"><label>Dòng xe Toyota</label><input class="input" name="vehicleModel" value="${TPK.escHtml(user.vehicleModel)}" /></div>
                <div class="field"><label>Gmail / Email</label><input class="input" name="email" value="${TPK.escHtml(user.email)}" required /></div>
              </div>
              <button type="submit" class="btn btn-primary btn-full">Lưu thay đổi</button>
            </form>
          </div>

          <div style="display:flex;flex-direction:column;gap:16px">
            <div class="card">
              <h3 class="card-title" style="margin-bottom:12px">${TPK.ic('shield')} Tùy chỉnh ứng dụng &amp; Bảo mật</h3>
              <div class="list-stack">
                <div class="list-row">
                  <div><strong>Giao diện Tối (Obsidian Showroom)</strong><div class="muted" style="font-size:12px">Chuyển đổi sáng/tối dịu mắt</div></div>
                  <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-theme">${ui.theme === 'dark' ? 'Đang bật Tối' : 'Đang bật Sáng'}</button>
                </div>
                <div class="list-row">
                  <div><strong>Xem dạng khung điện thoại</strong><div class="muted" style="font-size:12px">Mô phỏng ứng dụng di động Toyota SmartPark</div></div>
                  <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-mobile">${ui.mobilePreview ? 'Đang bật Mobile' : 'Chế độ Desktop'}</button>
                </div>
                <div class="list-row">
                  <div><strong>Hotline hỗ trợ bãi đỗ 24/7</strong><div class="muted" style="font-size:12px">Tổng đài kỹ thuật Toyota SmartPark</div></div>
                  <strong class="mono text-primary">1900 8868</strong>
                </div>
              </div>
            </div>

            <div class="card">
              <h3 class="card-title" style="margin-bottom:12px">${TPK.ic('wrench')} Phiên làm việc</h3>
              <div style="display:flex;gap:10px;flex-wrap:wrap">
                <button type="button" class="btn btn-secondary" data-action="reset-demo">Khôi phục dữ liệu mẫu</button>
                <button type="button" class="btn btn-outline-danger" style="flex:1" data-action="logout">${TPK.ic('logout', 'ic-sm')} Đăng xuất</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }
  };
})();
