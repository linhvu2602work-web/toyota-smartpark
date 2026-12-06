(function () {
  'use strict';
  const TPK = (window.TPK = window.TPK || {});

  let lobbyTimer = null;
  let lobbyFadeTimer = null;
  let lobbyActive = false;
  let revealObserver = null;
  let scrollListenerBound = false;

  const CUSTOMER_NAV = [
    { id: 'home', label: 'Trang chủ', icon: 'home' },
    { id: 'lots', label: 'Bản đồ & Sơ đồ bãi', icon: 'map' },
    { id: 'lpr', label: 'Cổng LPR & Vé QR', icon: 'camera' },
    { id: 'wallet', label: 'Thanh toán & Lịch sử', icon: 'wallet' }
  ];

  const ADMIN_NAV = [
    { id: 'home', label: 'Tổng quan NOC', icon: 'home', group: 'Giám sát trực tiếp' },
    { id: 'lots', label: 'Mạng lưới bãi', icon: 'map', group: 'Giám sát trực tiếp' },
    { id: 'sensors', label: 'Cảm biến & LPR', icon: 'sensor', group: 'Phần cứng & An ninh' },
    { id: 'operations', label: 'Giám sát & Sự cố', icon: 'shield', badgeKey: 'openAlerts', group: 'Phần cứng & An ninh' },
    { id: 'customers', label: 'Khách hàng', icon: 'users', group: 'Quản lý & Hệ thống' },
    { id: 'rewards', label: 'Ưu đãi & Voucher', icon: 'gift', group: 'Quản lý & Hệ thống' }
  ];

  function getRoute() {
    const raw = (window.location.hash || '#home').replace('#', '').trim();
    return raw || 'home';
  }

  function navigate(route) {
    window.location.hash = '#' + route;
  }

  function toast(message, kind) {
    const root = document.getElementById('toastRoot');
    if (!root) return;
    while (root.children.length >= 3) {
      root.firstElementChild.remove();
    }
    const el = document.createElement('div');
    el.className = `toast ${kind || 'ok'}`;
    el.innerHTML = `<span style="margin-top:2px">${TPK.ic(kind === 'danger' || kind === 'warn' ? 'alert' : 'check', 'ic-sm')}</span>
      <div style="flex:1;line-height:1.4">${TPK.escHtml(message)}</div>`;
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3400);
  }

  function openModal(html) {
    const root = document.getElementById('modalRoot');
    if (!root) return;
    root.innerHTML = `<div class="modal-backdrop" data-action="close-modal-bg"><div class="modal-panel">${html}</div></div>`;
  }

  function closeModal() {
    const root = document.getElementById('modalRoot');
    if (root) root.innerHTML = '';
  }

  function openGuideModal() {
    openModal(`
      <div class="card-head">
        <div style="display:flex;align-items:center;gap:10px">
          <div class="brand-badge" style="width:46px;height:34px;padding:4px 5px;border-radius:10px">${TPK.toyotaEmblem(20)}</div>
          <div>
            <h3 style="font-size:17px;font-weight:800">Hướng dẫn nhanh Toyota SmartPark</h3>
            <p class="muted" style="font-size:12px">Hệ thống bãi đỗ xe Cảm biến kép &amp; LPR AI</p>
          </div>
        </div>
        <button type="button" class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <div class="list-stack">
        <div class="list-row"><div><strong>1. Đăng nhập nhanh bằng tài khoản Demo</strong><div class="muted" style="font-size:12.5px">Chạm <em>Minh · 0912345678</em> (Chủ xe Toyota Camry) hoặc <em>Admin (quản trị)</em> để xem toàn bộ hệ thống.</div></div></div>
        <div class="list-row"><div><strong>2. Cảm biến Từ trường ΔB + Siêu âm 40kHz</strong><div class="muted" style="font-size:12.5px">Mỗi ô đỗ hợp nhất 2 cảm biến để phát hiện xe chính xác 99% và tránh báo giả do người đi bộ.</div></div></div>
        <div class="list-row"><div><strong>3. Camera AI LPR &amp; Ví Toyota Pay</strong><div class="muted" style="font-size:12.5px">Vào mục <em>Cổng LPR &amp; Vé QR</em> để mô phỏng camera quét biển số, mở Barrier và trừ phí tự động.</div></div></div>
        <div class="list-row"><div><strong>4. Trung tâm Admin NOC &amp; Mô phỏng sự cố</strong><div class="muted" style="font-size:12.5px">Đăng nhập Admin để thử kịch bản Biển mờ &lt;85%, Lệch cảm biến, Kẹt Barrier, Xe Blacklist và xử lý 1 chạm.</div></div></div>
      </div>
      <div style="margin-top:16px;text-align:right">
        <button type="button" class="btn btn-primary" data-action="close-modal">Đã hiểu</button>
      </div>
    `);
  }

  function openBayModal(lotId, bayId) {
    const state = TPK.Engine.getState();
    const user = TPK.Engine.getCurrentUser();
    const { lot, bay } = TPK.Engine.getBayById(lotId, bayId);
    if (!lot || !bay) return;
    const isAdmin = user && user.role === 'admin';
    const isMineRes = user && bay.fusionState === 'RESERVED' && bay.reservedByUserId === user.id;

    const customerStatusMap = {
      AVAILABLE: { label: 'Còn trống · Sẵn sàng đón xe', cls: 'text-ok' },
      OCCUPIED: { label: 'Đang có xe đỗ', cls: 'text-danger' },
      RESERVED: { label: isMineRes ? 'Bạn đang giữ chỗ ô này' : 'Đã được giữ chỗ', cls: 'text-warn' },
      MISMATCH: { label: 'Đang kiểm tra cảm biến', cls: 'text-warn' },
      MAINTENANCE: { label: 'Đang tạm khóa bảo trì', cls: '' }
    };
    const zoneLabelMap = { EV: 'Khu Hybrid / EV', VIP: 'Khu VIP', STD: 'Khu Tiêu chuẩn' };
    const custState = customerStatusMap[bay.fusionState] || { label: bay.fusionState, cls: '' };

    if (!isAdmin) {
      openModal(`
        <div class="card-head">
          <div>
            <h3 style="font-size:18px;font-weight:800">Thông tin Ô đỗ ${bay.id} · ${TPK.escHtml(lot.shortName)}</h3>
            <p class="muted" style="font-size:12.5px">${zoneLabelMap[bay.zone] || bay.zone} · Đèn LED dẫn hướng thông minh</p>
          </div>
          <button type="button" class="icon-btn" data-action="close-modal">✕</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:14px">
          <div class="matrix-card"><div class="muted" style="font-size:11.5px">Tình trạng ô đỗ</div><div class="${custState.cls}" style="font-weight:800;font-size:15px;margin-top:4px">${custState.label}</div></div>
          <div class="matrix-card"><div class="muted" style="font-size:11.5px">Khu vực &amp; Đèn LED</div><div style="font-weight:800;font-size:15px;margin-top:4px">${zoneLabelMap[bay.zone] || bay.zone} · ${bay.ledColor.toUpperCase()}</div></div>
          <div class="matrix-card"><div class="muted" style="font-size:11.5px">Xác thực Từ trường ΔB</div><div class="mono" style="font-weight:800;font-size:15px;margin-top:4px">+${bay.magneticDelta.toFixed(1)} µT</div></div>
          <div class="matrix-card"><div class="muted" style="font-size:11.5px">Xác thực Siêu âm</div><div class="mono" style="font-weight:800;font-size:15px;margin-top:4px">${bay.ultrasonicCm} cm (${bay.fusionConfidence}%)</div></div>
        </div>
        ${
          bay.plate
            ? `<div class="list-row" style="margin-bottom:14px"><div><span class="muted" style="font-size:12px">Xe đang đỗ tại ô</span><div><strong>${TPK.escHtml(bay.vehicleModel || 'Toyota')}</strong></div></div><span class="lpr-plate-badge" style="font-size:14px;padding:3px 10px">${TPK.escHtml(bay.plate)}</span></div>`
            : ''
        }
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          ${
            bay.fusionState === 'AVAILABLE'
              ? `<button type="button" class="btn btn-primary" style="flex:1" data-action="reserve-bay" data-lot="${lot.id}" data-bay="${bay.id}">Đặt giữ chỗ ô ${bay.id} (${state.config.reserveHoldMinutes}p)</button>`
              : ''
          }
          ${
            isMineRes
              ? `<button type="button" class="btn btn-outline-danger" style="flex:1" data-action="cancel-reserve" data-lot="${lot.id}" data-bay="${bay.id}">Hủy giữ chỗ</button>`
              : ''
          }
          <button type="button" class="btn btn-secondary" data-action="close-modal">Đóng</button>
        </div>
      `);
      return;
    }

    openModal(`
      <div class="card-head">
        <div>
          <h3 style="font-size:18px;font-weight:800">Chẩn đoán Node Ô ${bay.id} · ${TPK.escHtml(lot.shortName)}</h3>
          <p class="muted" style="font-size:12.5px">Node IoT: ${TPK.escHtml(bay.zone)} · HMC5883L + JSN-SR04T · Pin node ${bay.sensorBattery}%</p>
        </div>
        <button type="button" class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:14px">
        <div class="matrix-card"><div class="muted" style="font-size:11.5px">Sensor Fusion State</div><div style="font-weight:800;font-size:15.5px;margin-top:4px">${bay.fusionState} (${bay.fusionConfidence}%)</div></div>
        <div class="matrix-card"><div class="muted" style="font-size:11.5px">Pin Node / Đèn LED</div><div style="font-weight:800;font-size:15.5px;margin-top:4px">${bay.sensorBattery}% · LED ${bay.ledColor.toUpperCase()}</div></div>
        <div class="matrix-card"><div class="muted" style="font-size:11.5px">Từ trường đo / ΔB</div><div class="mono" style="font-weight:800;font-size:15.5px;margin-top:4px">${bay.magneticVal} µT (+${bay.magneticDelta.toFixed(1)})</div></div>
        <div class="matrix-card"><div class="muted" style="font-size:11.5px">Khoảng cách Siêu âm</div><div class="mono" style="font-weight:800;font-size:15.5px;margin-top:4px">${bay.ultrasonicCm} cm</div></div>
      </div>
      ${
        bay.plate
          ? `<div class="list-row" style="margin-bottom:14px"><div><span class="muted" style="font-size:12px">Biển số gắn với ô</span><div><strong>${TPK.escHtml(bay.vehicleModel || 'Toyota')}</strong></div></div><span class="lpr-plate-badge" style="font-size:14px;padding:3px 10px">${TPK.escHtml(bay.plate)}</span></div>`
          : ''
      }
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-secondary" data-action="calibrate-bay" data-lot="${lot.id}" data-bay="${bay.id}">Hiệu chuẩn CB</button>
        <button type="button" class="btn btn-outline-warn" data-action="toggle-maint" data-lot="${lot.id}" data-bay="${bay.id}" data-maint="${bay.fusionState === 'MAINTENANCE' ? '0' : '1'}">${bay.fusionState === 'MAINTENANCE' ? 'Mở lại ô' : 'Đặt Bảo trì'}</button>
        <button type="button" class="btn btn-primary" data-nav="sensors">${TPK.ic('sensor', 'ic-sm')} Mở Cảm biến &amp; LPR</button>
        <button type="button" class="btn btn-secondary" data-action="close-modal">Đóng</button>
      </div>
    `);
  }

  function openCreditModal(userId) {
    const state = TPK.Engine.getState();
    const target = state.users.find((u) => u.id === userId);
    if (!target) return;
    openModal(`
      <div class="card-head">
        <div>
          <h3 style="font-size:17px;font-weight:800">Cộng tiền ví Toyota Pay</h3>
          <p class="muted" style="font-size:12.5px">Khách hàng: ${TPK.escHtml(target.name)} · ${TPK.escHtml(target.plate)}</p>
        </div>
        <button type="button" class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <form id="creditUserForm" data-user="${target.id}">
        <div class="field">
          <label>Số tiền cộng thêm (VNĐ)</label>
          <input class="input tabular" type="number" name="amount" min="10000" step="10000" value="100000" required />
        </div>
        <div style="display:flex;gap:10px;justify-content:flex-end">
          <button type="button" class="btn btn-secondary" data-action="close-modal">Hủy</button>
          <button type="submit" class="btn btn-primary">Xác nhận cộng tiền</button>
        </div>
      </form>
    `);
  }

  function renderDrawer() {
    const root = document.getElementById('drawerRoot');
    const ui = TPK.Engine.getUi();
    if (!root) return;
    if (!ui.drawerOpen) {
      root.innerHTML = '';
      return;
    }
    const state = TPK.Engine.getState();
    root.innerHTML = `
      <div class="drawer-backdrop" data-action="close-drawer-bg">
        <div class="drawer-panel">
          <div class="card-head" style="margin-bottom:0">
            <h3 class="card-title">${TPK.ic('bell')} Thông báo (${state.notices.length})</h3>
            <div style="display:flex;gap:6px">
              <button type="button" class="btn btn-secondary btn-xs" data-action="clear-notices">Xóa tất cả</button>
              <button type="button" class="icon-btn" style="width:32px;height:32px" data-action="toggle-drawer">✕</button>
            </div>
          </div>
          <div class="list-stack" style="overflow-y:auto;flex:1">
            ${
              state.notices.length
                ? state.notices
                    .map(
                      (n) => `<div class="list-row" style="flex-direction:column;align-items:flex-start;gap:4px">
                        <div style="width:100%;display:flex;justify-content:space-between;align-items:center">
                          <strong style="font-size:13px">${TPK.escHtml(n.title)}</strong>
                          <span class="pill ${n.severity === 'DANGER' ? 'pill-danger' : n.severity === 'WARN' ? 'pill-warn' : 'pill-ok'}" style="font-size:10.5px;padding:2px 7px">${n.severity}</span>
                        </div>
                        <div class="text-2" style="font-size:12.5px">${TPK.escHtml(n.body)}</div>
                        <div class="muted" style="font-size:11px">${TPK.fmtDateTime(n.ts)}</div>
                      </div>`
                    )
                    .join('')
                : '<div class="muted" style="text-align:center;padding:24px">Không có thông báo mới.</div>'
            }
          </div>
        </div>
      </div>
    `;
  }

  function renderAuth() {
    const authEl = document.getElementById('authScreen');
    const appEl = document.getElementById('app');
    authEl.hidden = false;
    appEl.hidden = true;
    document.body.classList.remove('mobile-preview');
    document.body.classList.remove('role-admin');

    const state = TPK.Engine.getState();
    const ui = TPK.Engine.getUi();
    if (ui.authMode !== 'register') ui.authMode = 'password';

    const totalBays = state.lots.reduce((s, l) => s + l.bays.length, 0);

    let formHtml = '';
    if (ui.authMode === 'password') {
      formHtml = `
        <h2 class="auth-heading" style="margin-bottom:18px">Chào mừng trở lại</h2>

        <form id="loginPasswordForm">
          <div class="field">
            <label>Số điện thoại hoặc Gmail</label>
            <div class="input-box">
              ${TPK.ic('user', 'ic-sm')}
              <input name="identifier" id="loginIdentifier" placeholder="0912345678 hoặc minh.nguyen@gmail.com" required />
            </div>
          </div>
          <div class="field">
            <label>Mật khẩu</label>
            <div class="input-box">
              ${TPK.ic('shield', 'ic-sm')}
              <input type="password" name="password" id="loginPassword" placeholder="Nhập mật khẩu" required />
              <button type="button" data-action="toggle-pw" title="Hiện/ẩn mật khẩu">${TPK.ic('eye', 'ic-sm')}</button>
            </div>
          </div>
          <label class="auth-remember">
            <input type="checkbox" checked />
            <span>Ghi nhớ đăng nhập trên thiết bị này</span>
          </label>
          <button type="submit" class="btn btn-primary btn-full">Đăng nhập</button>
        </form>

        <div class="auth-switch-hint">
          Chưa có tài khoản? <button type="button" class="auth-link-btn" data-action="auth-mode" data-mode="register">Đăng ký ngay</button>
        </div>

        <div class="demo-divider">Tài khoản demo nhanh</div>
        <div class="demo-chips" style="justify-content:center">
          <button type="button" class="demo-chip" data-action="fill-demo" data-id="0912345678" data-pw="123456">🚗 Minh (Camry)</button>
          <button type="button" class="demo-chip" data-action="fill-demo" data-id="linh.nguyen@gmail.com" data-pw="123456">🚙 Linh (Cross)</button>
          <button type="button" class="demo-chip" data-action="fill-demo" data-id="admin@toyota-smartpark.vn" data-pw="admin123">🛡️ Admin NOC</button>
        </div>`;
    } else {
      formHtml = `
        <h2 class="auth-heading">Tạo tài khoản mới</h2>
        <p class="auth-subheading">Đăng ký biển số xe để mở Barrier tự động qua Camera AI LPR và nhận 50.000₫.</p>

        <form id="registerForm">
          <div class="bento-2" style="gap:10px">
            <div class="field"><label>Họ và tên</label><input class="input" name="name" placeholder="Nguyễn Văn A" required /></div>
            <div class="field"><label>Số điện thoại</label><input class="input" name="phone" placeholder="09xxxxxxxx" required /></div>
            <div class="field"><label>Biển số xe</label><input class="input mono" name="plate" placeholder="30K-123.45" required /></div>
            <div class="field"><label>Dòng xe Toyota</label><input class="input" name="vehicleModel" value="Toyota Corolla Cross" required /></div>
          </div>
          <div class="field"><label>Gmail / Email</label><input class="input" type="email" name="email" placeholder="ten@gmail.com" required /></div>
          <div class="field"><label>Mật khẩu (tối thiểu 6 ký tự)</label><input class="input" type="password" name="password" placeholder="••••••" required /></div>
          <button type="submit" class="btn btn-primary btn-full">Đăng ký tài khoản</button>
        </form>

        <div class="auth-switch-hint">
          Đã có tài khoản? <button type="button" class="auth-link-btn" data-action="auth-mode" data-mode="password">Đăng nhập</button>
        </div>`;
    }

    authEl.innerHTML = `
      <div class="auth-split">
        <section class="auth-left">
          <header class="auth-topbar">
            <div class="brand-lockup">
              <div class="brand-badge" style="width:46px;height:34px;padding:4px 5px;border-radius:11px">${TPK.toyotaEmblem(20)}</div>
              <div>
                <div class="brand-name" style="font-size:15.5px">Toyota SmartPark</div>
                <div class="brand-sub">LPR &amp; Dual-Sensor Parking</div>
              </div>
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              <button type="button" class="btn btn-secondary btn-sm" data-action="open-guide-modal">${TPK.ic('help', 'ic-sm')} Hướng dẫn</button>
              <button type="button" class="icon-btn" style="width:36px;height:36px" data-action="toggle-theme" title="Đổi giao diện Sáng/Tối">${TPK.ic(ui.theme === 'dark' ? 'sun' : 'moon', 'ic-sm')}</button>
            </div>
          </header>

          <div class="auth-form-wrap">
            <div class="seg-tabs-2">
              <button type="button" class="seg-tab ${ui.authMode === 'password' ? 'is-active' : ''}" data-action="auth-mode" data-mode="password">Đăng nhập</button>
              <button type="button" class="seg-tab ${ui.authMode === 'register' ? 'is-active' : ''}" data-action="auth-mode" data-mode="register">Đăng ký</button>
            </div>
            ${formHtml}
          </div>

          <footer class="auth-footer">
            © 2026 Toyota SmartPark · Hệ thống bãi đỗ xe thông minh LPR &amp; Cảm biến kép
          </footer>
        </section>

        <section class="auth-right">
          <div class="auth-showcase">
            <div class="auth-showcase-top">
              <span class="auth-stat-pill">
                <span class="pulse-dot"></span>
                ${state.lots.length} bãi Toyota · ${totalBays} cảm biến kép · 99.1% LPR
              </span>
            </div>

            <div class="auth-logo-stage">
              <img src="assets/toyota-logo.svg" class="auth-big-logo" alt="Logo Toyota 3D Chrome" />
              <div class="auth-brand-wordmark">TOYOTA</div>
              <div class="auth-brand-divider" aria-hidden="true"><span></span></div>
              <p class="auth-brand-slogan">Khởi đầu hành trình <span class="auth-slogan-accent">thông minh</span> từ từng điểm đỗ</p>
            </div>
          </div>
        </section>
      </div>
    `;
  }

  function showLoginLobby(welcomeMessage) {
    const authEl = document.getElementById('authScreen');
    const appEl = document.getElementById('app');
    const lobbyEl = document.getElementById('lobbyScreen');
    const toastRoot = document.getElementById('toastRoot');

    if (lobbyFadeTimer) clearTimeout(lobbyFadeTimer);
    if (lobbyTimer) clearTimeout(lobbyTimer);
    if (toastRoot) toastRoot.innerHTML = '';

    lobbyActive = true;
    if (authEl) authEl.hidden = true;
    if (appEl) appEl.hidden = true;

    if (lobbyEl) {
      lobbyEl.classList.remove('is-fading');
      lobbyEl.innerHTML = '<div class="lobby-lockup"><img src="assets/toyota-logo.svg" class="lobby-logo" alt="Toyota" /><div class="lobby-wordmark">TOYOTA</div></div>';
      lobbyEl.hidden = false;
    }

    lobbyFadeTimer = setTimeout(() => {
      if (lobbyEl) lobbyEl.classList.add('is-fading');
    }, 9550);

    lobbyTimer = setTimeout(() => {
      lobbyActive = false;
      if (lobbyEl) {
        lobbyEl.hidden = true;
        lobbyEl.classList.remove('is-fading');
        lobbyEl.innerHTML = '';
      }
      navigate('home');
      renderApp();
      if (welcomeMessage) toast(welcomeMessage, 'ok');
    }, 10000);
  }

  function renderPageHeroStrip(route, activeNav, state, user, isAdmin, ui) {
    const allBays = state.lots.flatMap((l) => l.bays);
    const availCount = allBays.filter((b) => b.fusionState === 'AVAILABLE').length;
    const onlineLots = state.lots.filter((l) => l.status === 'ONLINE').length;
    const openAlerts = state.alerts.filter((a) => a.status !== 'RESOLVED').length;
    const activeSession = !isAdmin ? TPK.Engine.getActiveSessionForUser(user) : null;
    const totalCams = state.lots.flatMap((l) => l.cameras).length;
    const customerCount = state.users.filter((u) => u.role !== 'admin').length;
    const activeVouchers = state.vouchers.filter((v) => v.active).length;

    const metaMap = isAdmin
      ? {
          lots: {
            kicker: 'ADMIN NOC · MẠNG LƯỚI BÃI ĐỖ',
            desc: 'Giám sát mật độ lấp đầy, độ trễ Gateway MQTT và chạm từng ô đỗ để kiểm tra cảm biến kép.',
            pillsHtml: `<span class="pill pill-ok"><span class="pulse-dot"></span> ${onlineLots}/${state.lots.length} trạm ONLINE</span><span class="pill">${availCount}/${allBays.length} ô trống</span>`
          },
          sensors: {
            kicker: 'ADMIN NOC · PHẦN CỨNG IOT & LPR GATEWAY',
            desc: 'Điều khiển 6 thanh chắn Barrier, hiệu chuẩn 24 node cảm biến kép và kiểm thử REST API phần cứng.',
            pillsHtml: `<span class="pill pill-ok">${allBays.length} node cảm biến kép</span><span class="pill pill-ev">${totalCams} Camera AI LPR</span>`
          },
          operations: {
            kicker: 'ADMIN NOC · ĐIỀU HÀNH & XỬ LÝ SỰ CỐ',
            desc: 'Kiểm thử Camera LPR, phát thông báo khẩn cấp, kích hoạt 6 Playbook xử lý sự cố và theo dõi Audit Log.',
            pillsHtml: `<span class="pill ${openAlerts ? 'pill-danger' : 'pill-ok'}">${openAlerts ? `${openAlerts} cảnh báo mở` : 'Hệ thống ổn định'}</span><span class="pill">${onlineLots}/${state.lots.length} Gateway</span>`
          },
          customers: {
            kicker: 'ADMIN NOC · CHỦ XE TOYOTA & PHẢN HỒI',
            desc: 'Quản lý tài khoản khách hàng, số dư Ví Toyota Pay, xuất báo cáo CSV và đánh giá chất lượng dịch vụ.',
            pillsHtml: `<span class="pill pill-primary">${customerCount} chủ xe</span><span class="pill pill-warn">${state.feedback.length} đánh giá</span>`
          },
          rewards: {
            kicker: 'ADMIN NOC · CHƯƠNG TRÌNH ƯU ĐÃI & VOUCHER',
            desc: 'Phát hành mã khuyến mãi Toyota Club, quản lý danh sách voucher đang hoạt động và gửi thông báo tới chủ xe.',
            pillsHtml: `<span class="pill pill-primary tabular">${activeVouchers} mã đang chạy</span><span class="pill pill-ok">Tự động áp dụng tại LPR</span>`
          },
          profile: {
            kicker: 'ADMIN NOC · HỒ SƠ QUẢN TRỊ & HỆ THỐNG',
            desc: 'Quản lý tài khoản điều hành, phân quyền RBAC, khóa API phần cứng IoT và trạng thái đồng bộ Backend.',
            pillsHtml: `<span class="pill pill-primary">RBAC: ADMIN</span><span class="pill pill-ok">${TPK.escHtml((ui && ui.connectionMode) || 'IoT Engine')}</span>`
          }
        }
      : {
          lots: {
            kicker: 'TOYOTA SMARTPARK · MẠNG LƯỚI CẢM BIẾN KÉP',
            desc: 'Theo dõi bản đồ bãi xe, sơ đồ cảm biến từ trường ΔB & siêu âm và đặt giữ chỗ theo thời gian thực.',
            pillsHtml: `<span class="pill pill-ok"><span class="pulse-dot"></span> ${availCount}/${allBays.length} ô trống</span><span class="pill ${activeSession ? 'pill-primary' : ''}">${activeSession ? `Đang đỗ · Ô ${TPK.escHtml(activeSession.bayId)}` : `Biển số · ${TPK.escHtml(user.plate)}`}</span>`
          },
          lpr: {
            kicker: 'AI LPR CAMERA · QUA CỔNG KHÔNG CHẠM',
            desc: 'Mô phỏng quét biển số bằng Camera AI LPR, tải ảnh thật để kiểm thử OCR và tạo vé QR dự phòng.',
            pillsHtml: `<span class="pill pill-primary mono">${TPK.escHtml(user.plate)}</span><span class="pill ${activeSession ? 'pill-ok' : 'pill-ev'}">${activeSession ? 'Xe đang trong bãi' : 'Sẵn sàng vào cổng'}</span>`
          },
          wallet: {
            kicker: 'TOYOTA PAY · THANH TOÁN TỰ ĐỘNG',
            desc: 'Quản lý số dư nạp ví, biểu đồ chi phí 7 ngày và tra cứu lịch sử hóa đơn qua cổng LPR.',
            pillsHtml: `<span class="pill pill-ok tabular">Số dư: ${TPK.fmtMoney(user.balance)}</span><span class="pill pill-primary">Ưu đãi xe Toyota -${state.config.toyotaDiscountPct}%</span>`
          },
          profile: {
            kicker: 'TOYOTA CLUB · HỒ SƠ CHỦ XE',
            desc: 'Cập nhật thông tin định danh LPR, biển số xe, thẻ RFID dự phòng và giao diện hiển thị.',
            pillsHtml: `<span class="pill pill-primary">${TPK.escHtml(user.vehicleModel)}</span><span class="pill mono">${TPK.escHtml(user.plate)}</span>`
          }
        };

    const info = metaMap[route] || {
      kicker: isAdmin ? 'ADMIN NOC · TOYOTA SMARTPARK' : 'TOYOTA SMARTPARK',
      desc: 'Quản lý và giám sát bãi đỗ xe thông minh cảm biến kép & Camera AI LPR.',
      pillsHtml: `<span class="pill pill-ok">${availCount}/${allBays.length} ô trống</span>`
    };

    return `<section class="page-hero-strip">
      <div class="page-hero-copy">
        <div class="page-kicker">${info.kicker}</div>
        <h1 class="page-title">${TPK.escHtml(activeNav.label)}</h1>
        <p class="page-desc">${info.desc}</p>
      </div>
      <div class="page-head-pills">${info.pillsHtml}</div>
    </section>`;
  }

  function renderApp() {
    if (lobbyActive) return;
    const state = TPK.Engine.getState();
    const ui = TPK.Engine.getUi();
    const user = TPK.Engine.getCurrentUser();
    if (!user) {
      renderAuth();
      return;
    }

    const authEl = document.getElementById('authScreen');
    const appEl = document.getElementById('app');
    const lobbyEl = document.getElementById('lobbyScreen');
    if (lobbyEl) lobbyEl.hidden = true;
    authEl.hidden = true;
    appEl.hidden = false;

    const isAdmin = user.role === 'admin';
    if (isAdmin && ui.mobilePreview) {
      ui.mobilePreview = false;
    }
    appEl.className = isAdmin
      ? 'app role-admin admin-shell'
      : `app role-customer ${ui.mobilePreview ? 'is-mobile' : ''}`;
    document.body.classList.toggle('role-admin', isAdmin);
    document.body.classList.toggle('mobile-preview', !isAdmin && Boolean(ui.mobilePreview));

    const navItems = isAdmin ? ADMIN_NAV : CUSTOMER_NAV;
    let route = getRoute();
    if (!isAdmin && route === 'vehicle') {
      route = 'lots';
    }
    if (!navItems.some((item) => item.id === route) && route !== 'profile') {
      route = 'home';
    }
    const activeNav =
      navItems.find((item) => item.id === route) ||
      (route === 'profile' ? { id: 'profile', label: isAdmin ? 'Hồ sơ & Hệ thống' : 'Tài khoản' } : navItems[0]);
    const openAlerts = state.alerts.filter((a) => a.status !== 'RESOLVED').length;
    const allBays = state.lots.flatMap((l) => l.bays);
    const availCount = allBays.filter((b) => b.fusionState === 'AVAILABLE').length;
    const onlineLots = state.lots.filter((l) => l.status === 'ONLINE').length;
    const initials = user.name.split(' ').slice(-2).map((w) => w[0]).join('').toUpperCase();
    const shortName = user.name.trim().split(/\s+/).pop() || user.name;

    const topNavHtml = navItems
      .map((item) => {
        const badge = item.badgeKey === 'openAlerts' && openAlerts > 0 ? `<span class="nav-badge" style="margin-left:4px">${openAlerts}</span>` : '';
        return `<button type="button" class="topnav-link ${item.id === route ? 'is-active' : ''}" data-nav="${item.id}">
          <span>${item.label}</span>
          ${badge}
        </button>`;
      })
      .join('');

    const mobileTabs = isAdmin
      ? [
          { id: 'home', label: 'NOC', icon: 'home' },
          { id: 'lots', label: 'Bãi đỗ', icon: 'map' },
          { id: 'operations', label: 'Sự cố', icon: 'shield', center: true },
          { id: 'sensors', label: 'Cảm biến', icon: 'sensor' },
          { id: 'customers', label: 'Khách', icon: 'users' }
        ]
      : [
          { id: 'home', label: 'Trang chủ', icon: 'home' },
          { id: 'lots', label: 'Bãi đỗ', icon: 'map' },
          { id: 'lpr', label: 'LPR / QR', icon: 'camera', center: true },
          { id: 'wallet', label: 'Thanh toán', icon: 'wallet' },
          { id: 'profile', label: 'Tài khoản', icon: 'user' }
        ];

    const viewRenderer = isAdmin ? TPK.AdminViews[route] : TPK.CustomerViews[route];
    const bodyHtml = typeof viewRenderer === 'function' ? viewRenderer(state, user) : '';
    const isFullBleedHome = !isAdmin && route === 'home';
    const hasOwnHero = isFullBleedHome || (isAdmin && route === 'home');

    const mobileNavHtml = `
      <nav class="mobile-bottom-nav" aria-label="Điều hướng di động">
        ${mobileTabs
          .map((t) =>
            t.center
              ? `<button type="button" class="mnav-btn mnav-center ${route === t.id ? 'is-active' : ''}" data-nav="${t.id}">
                  <span class="mnav-center-fab">${TPK.ic(t.icon)}</span>
                  <span>${t.label}</span>
                </button>`
              : `<button type="button" class="mnav-btn ${route === t.id ? 'is-active' : ''}" data-nav="${t.id}">
                  ${TPK.ic(t.icon)}
                  <span>${t.label}</span>
                </button>`
          )
          .join('')}
      </nav>
    `;

    if (isAdmin) {
      const adminGroups = ['Giám sát trực tiếp', 'Phần cứng & An ninh', 'Quản lý & Hệ thống'];
      const sidebarGroupsHtml = adminGroups
        .map((grp) => {
          const items = navItems.filter((it) => it.group === grp);
          const extraProfile =
            grp === 'Quản lý & Hệ thống'
              ? `<button type="button" class="admin-nav-btn ${route === 'profile' ? 'is-active' : ''}" data-nav="profile">
                  <span class="admin-nav-left">${TPK.ic('wrench', 'ic-sm')} <span>Hồ sơ &amp; Hệ thống</span></span>
                </button>`
              : '';
          return `<div class="admin-nav-group">
            <div class="admin-nav-label">${grp}</div>
            ${items
              .map((item) => {
                const badge = item.badgeKey === 'openAlerts' && openAlerts > 0 ? `<span class="nav-badge">${openAlerts}</span>` : '';
                return `<button type="button" class="admin-nav-btn ${item.id === route ? 'is-active' : ''}" data-nav="${item.id}">
                  <span class="admin-nav-left">${TPK.ic(item.icon, 'ic-sm')} <span>${item.label}</span></span>
                  ${badge}
                </button>`;
              })
              .join('')}
            ${extraProfile}
          </div>`;
        })
        .join('');

      appEl.innerHTML = `
        <aside class="admin-sidebar" aria-label="Điều hướng quản trị NOC">
          <div class="admin-sidebar-top">
            <div class="admin-sidebar-brand" data-nav="home">
              <div class="brand-badge" style="width:44px;height:32px;padding:4px 5px;border-radius:10px">${TPK.toyotaEmblem(19)}</div>
              <div style="min-width:0">
                <div class="brand-name" style="font-size:15px">TOYOTA NOC</div>
                <div class="admin-role-tag">ADMIN CONTROL ROOM</div>
              </div>
            </div>

            <nav class="admin-nav-sections" aria-label="Nghiệp vụ quản trị">
              ${sidebarGroupsHtml}
            </nav>
          </div>

          <div class="admin-sidebar-footer">
            <div class="admin-sys-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                <span class="muted" style="font-size:11px;font-weight:700">HỆ THỐNG GATEWAY</span>
                <span class="pill pill-ok" style="padding:2px 7px;font-size:10.5px"><span class="pulse-dot"></span> ${onlineLots}/${state.lots.length} ON</span>
              </div>
              <div style="font-size:12px;margin-top:6px;display:flex;justify-content:space-between">
                <span class="muted">Cảm biến kép</span>
                <strong class="tabular">${allBays.length} node · ${availCount} trống</strong>
              </div>
              <div style="font-size:11.5px;margin-top:3px;display:flex;justify-content:space-between">
                <span class="muted">Đồng bộ</span>
                <strong class="mono text-primary">${TPK.escHtml(ui.connectionMode || 'IoT Engine')}</strong>
              </div>
            </div>

            <div class="admin-operator-row">
              <button type="button" class="account-chip ${route === 'profile' ? 'is-active' : ''}" style="flex:1;min-width:0;justify-content:flex-start" data-nav="profile" title="Hồ sơ &amp; Hệ thống Admin">
                <span class="account-avatar">${TPK.escHtml(initials)}</span>
                <span style="min-width:0;text-align:left">
                  <span style="display:block;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${TPK.escHtml(user.name)}</span>
                  <span class="muted" style="display:block;font-size:10.5px;font-weight:500">Quản trị viên NOC</span>
                </span>
              </button>
              <button type="button" class="icon-btn logout-mini-btn" data-action="logout" title="Đăng xuất Quản trị">
                ${TPK.ic('logout', 'ic-sm')}
              </button>
            </div>
          </div>
        </aside>

        <div class="admin-workspace">
          <header class="admin-topbar" id="mainTopnav">
            <div class="admin-topbar-left">
              <button type="button" class="icon-btn mobile-avatar-btn" data-nav="profile" title="Hồ sơ Admin">${TPK.escHtml(initials)}</button>
              <div class="admin-breadcrumb">
                <span class="admin-bc-root">ADMIN NOC</span>
                <span class="muted">/</span>
                <strong class="admin-bc-curr">${TPK.escHtml(activeNav.label)}</strong>
              </div>
              <select class="select admin-lot-select" data-action="select-lot-dropdown" aria-label="Chọn bãi đỗ đang điều phối">
                ${state.lots.map((l) => `<option value="${l.id}" ${l.id === state.selectedLotId ? 'selected' : ''}>${TPK.escHtml(l.name)}</option>`).join('')}
              </select>
            </div>

            <div class="admin-topbar-right">
              <span class="pill pill-ok live-pill" style="font-size:11.5px">
                <span class="pulse-dot"></span>
                <span class="live-pill-text">${availCount}/${allBays.length} ô trống</span>
              </span>
              ${
                openAlerts > 0
                  ? `<button type="button" class="pill pill-danger" data-nav="operations" title="Xem sự cố đang mở" style="cursor:pointer">${openAlerts} cảnh báo mở</button>`
                  : `<span class="pill pill-ok" style="font-size:11.5px">An ninh ổn định</span>`
              }
              <div class="appbar-actions">
                <button type="button" class="icon-btn" data-action="toggle-theme" title="Đổi giao diện sáng/tối">${TPK.ic(ui.theme === 'dark' ? 'sun' : 'moon')}</button>
                <button type="button" class="icon-btn" data-action="toggle-drawer" title="Thông báo hệ thống">
                  ${TPK.ic('bell')}
                  ${state.notices.length ? `<span class="badge-dot">${state.notices.length}</span>` : ''}
                </button>
                <button type="button" class="icon-btn ${route === 'profile' ? 'is-active' : ''}" data-nav="profile" title="Hồ sơ &amp; Hệ thống">${TPK.ic('wrench', 'ic-sm')}</button>
              </div>
            </div>
          </header>

          <main class="view-body page-shell admin-main">
            ${hasOwnHero ? bodyHtml : `${renderPageHeroStrip(route, activeNav, state, user, isAdmin, ui)}${bodyHtml}`}
          </main>
        </div>

        ${mobileNavHtml}
      `;
    } else {
      appEl.innerHTML = `
        <header class="topnav" id="mainTopnav">
          <div class="topnav-inner">
            <div class="topnav-left">
              <button type="button" class="icon-btn mobile-avatar-btn" data-nav="profile" title="Tài khoản">${TPK.escHtml(initials)}</button>
              <div class="brand-lockup" style="cursor:pointer" data-nav="home">
                <div class="brand-badge" style="width:44px;height:32px;padding:4px 5px;border-radius:10px">${TPK.toyotaEmblem(19)}</div>
                <div style="min-width:0">
                  <div class="brand-name" style="font-size:15px">Toyota SmartPark</div>
                </div>
              </div>
            </div>

            <nav class="topnav-links" aria-label="Menu chính">
              ${topNavHtml}
            </nav>

            <div class="topnav-right">
              <div class="topnav-hotline" title="Tổng đài hỗ trợ bãi đỗ 24/7">
                <span class="hotline-circle">${TPK.ic('phone', 'ic-sm')}</span>
                <div class="hotline-meta">
                  <span class="hotline-lbl">Hotline</span>
                  <strong class="hotline-num mono">1900 8868</strong>
                </div>
              </div>

              <span class="pill pill-ok live-pill" style="font-size:11.5px">
                <span class="pulse-dot"></span>
                <span class="live-pill-text">Trực tiếp</span>
              </span>

              <div class="appbar-actions">
                <button type="button" class="icon-btn ${ui.mobilePreview ? 'is-active' : ''}" data-action="toggle-mobile" title="Xem dạng điện thoại">${TPK.ic('phone')}</button>
                <button type="button" class="icon-btn" data-action="toggle-theme" title="Đổi giao diện sáng/tối">${TPK.ic(ui.theme === 'dark' ? 'sun' : 'moon')}</button>
                <button type="button" class="icon-btn" data-action="toggle-drawer" title="Thông báo">
                  ${TPK.ic('bell')}
                  ${state.notices.length ? `<span class="badge-dot">${state.notices.length}</span>` : ''}
                </button>
              </div>

              <div class="topnav-account">
                <button type="button" class="account-chip ${route === 'profile' ? 'is-active' : ''}" data-nav="profile" title="Thông tin tài khoản">
                  <span class="account-avatar">${TPK.escHtml(initials)}</span>
                  <span class="account-name">${TPK.escHtml(shortName)}</span>
                </button>
                <button type="button" class="icon-btn logout-mini-btn" data-action="logout" title="Đăng xuất">
                  ${TPK.ic('logout', 'ic-sm')}
                </button>
              </div>
            </div>
          </div>
        </header>

        <div class="main-col">
          <main class="view-body ${isFullBleedHome ? 'is-fullbleed' : 'page-shell'}">
            ${hasOwnHero ? bodyHtml : `${renderPageHeroStrip(route, activeNav, state, user, isAdmin, ui)}${bodyHtml}`}
          </main>
        </div>

        ${mobileNavHtml}
      `;
    }
    renderDrawer();
    setupScrollEffects();
  }

  let parallaxTicking = false;
  function updateScrollMotion() {
    parallaxTicking = false;
    const ui = TPK.Engine.getUi();
    const mobileMain = ui.mobilePreview ? document.querySelector('.app.is-mobile .main-col') : null;
    const scrollY = mobileMain ? mobileMain.scrollTop : window.scrollY;
    const vh = mobileMain ? mobileMain.clientHeight : window.innerHeight;

    const nav = document.getElementById('mainTopnav');
    if (nav) nav.classList.toggle('is-scrolled', scrollY > 18);

    const bgShift = Math.min(28, Math.max(-18, scrollY * 0.14));
    document.querySelectorAll('.parallax-bg').forEach((el) => {
      el.style.transform = `translate3d(0, ${bgShift.toFixed(1)}px, 0) scale(1.06)`;
    });

    document.querySelectorAll('.parallax-up, .parallax-down').forEach((el) => {
      const rect = el.getBoundingClientRect();
      const centerDelta = (rect.top + rect.height / 2 - vh / 2) / Math.max(1, vh);
      const clamped = Math.max(-1, Math.min(1, centerDelta));
      const offset = clamped * (el.classList.contains('parallax-up') ? 16 : -16);
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    });
  }

  function onScrollMotion() {
    if (!parallaxTicking) {
      parallaxTicking = true;
      requestAnimationFrame(updateScrollMotion);
    }
  }

  function setupScrollEffects() {
    const ui = TPK.Engine.getUi();
    const mobileMain = ui.mobilePreview ? document.querySelector('.app.is-mobile .main-col') : null;

    if (revealObserver) {
      revealObserver.disconnect();
      revealObserver = null;
    }

    const targets = document.querySelectorAll('#app .reveal-on-scroll');
    if (targets.length && typeof IntersectionObserver === 'function') {
      revealObserver = new IntersectionObserver(
        (entries) => {
          const vh = mobileMain ? mobileMain.clientHeight : window.innerHeight;
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
            } else {
              const rect = entry.boundingClientRect;
              if (rect.bottom < -20 || rect.top > vh + 20) {
                entry.target.classList.remove('is-visible');
              }
            }
          });
        },
        { root: mobileMain || null, threshold: 0.06 }
      );
      targets.forEach((el) => revealObserver.observe(el));
    } else {
      targets.forEach((el) => el.classList.add('is-visible'));
    }

    if (!scrollListenerBound) {
      scrollListenerBound = true;
      window.addEventListener('scroll', onScrollMotion, { passive: true });
    }
    if (mobileMain) {
      mobileMain.addEventListener('scroll', onScrollMotion, { passive: true });
    }
    requestAnimationFrame(() => {
      const vh = mobileMain ? mobileMain.clientHeight : window.innerHeight;
      targets.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < vh * 0.96 && r.bottom > 0) {
          el.classList.add('is-visible');
        }
      });
      updateScrollMotion();
    });
  }

  function patchLiveElements() {
    const state = TPK.Engine.getState();
    const user = TPK.Engine.getCurrentUser();
    if (!user) return;

    const activeSession = TPK.Engine.getActiveSessionForUser(user);
    if (activeSession) {
      const durText = TPK.fmtDuration(Date.now() - activeSession.checkInTs);
      const feeText = TPK.fmtMoney(TPK.Engine.calculateFee(Date.now() - activeSession.checkInTs, user).finalFee);
      document.querySelectorAll('[data-live="active-duration"]').forEach((el) => {
        el.textContent = durText;
      });
      document.querySelectorAll('[data-live="active-fee"]').forEach((el) => {
        el.textContent = feeText;
      });
    }

    if (state.activePass) {
      const rem = Math.max(0, Math.floor((state.activePass.expiresAt - Date.now()) / 1000));
      document.querySelectorAll('[data-live="pass-countdown"]').forEach((el) => {
        el.textContent = `${rem}s`;
      });
    }

    state.lots.forEach((lot) => {
      lot.bays.forEach((bay) => {
        const magEl = document.querySelector(`[data-live="bay-mag-${lot.id}-${bay.id}"]`);
        if (magEl) magEl.textContent = `ΔB ${bay.magneticDelta.toFixed(1)}µT`;
        const ultraEl = document.querySelector(`[data-live="bay-ultra-${lot.id}-${bay.id}"]`);
        if (ultraEl) ultraEl.textContent = `${bay.ultrasonicCm} cm`;
      });
    });
  }

  function bindGlobalEvents() {
    document.addEventListener('click', (e) => {
      const navEl = e.target.closest('[data-nav]');
      if (navEl) {
        const target = navEl.getAttribute('data-nav');
        closeModal();
        if (target === 'lots') TPK.Engine.markChecklist('lots');
        if (target === 'lpr') TPK.Engine.markChecklist('lpr');
        if (target === 'wallet') TPK.Engine.markChecklist('wallet');
        navigate(target);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const actEl = e.target.closest('[data-action]');
      if (!actEl) return;
      const action = actEl.getAttribute('data-action');
      const state = TPK.Engine.getState();
      const ui = TPK.Engine.getUi();

      switch (action) {
        case 'hero-prev':
          ui.heroSlideIdx = ((ui.heroSlideIdx || 0) + 2) % 3;
          renderApp();
          break;
        case 'hero-next':
          ui.heroSlideIdx = ((ui.heroSlideIdx || 0) + 1) % 3;
          renderApp();
          break;
        case 'hero-dot':
          ui.heroSlideIdx = Number(actEl.getAttribute('data-idx')) || 0;
          renderApp();
          break;
        case 'close-modal':
          closeModal();
          break;
        case 'close-modal-bg':
          if (e.target === actEl) closeModal();
          break;
        case 'open-guide-modal':
          openGuideModal();
          break;
        case 'toggle-theme':
          TPK.Engine.setTheme(ui.theme === 'dark' ? 'light' : 'dark');
          renderApp();
          break;
        case 'toggle-mobile':
          ui.mobilePreview = !ui.mobilePreview;
          renderApp();
          break;
        case 'toggle-drawer':
          ui.drawerOpen = !ui.drawerOpen;
          renderDrawer();
          break;
        case 'close-drawer-bg':
          if (e.target === actEl) {
            ui.drawerOpen = false;
            renderDrawer();
          }
          break;
        case 'clear-notices':
          TPK.Engine.clearNotices();
          renderApp();
          break;
        case 'auth-mode':
          ui.authMode = actEl.getAttribute('data-mode') || 'password';
          renderAuth();
          break;
        case 'toggle-pw': {
          const inp = document.getElementById('loginPassword');
          if (inp) inp.type = inp.type === 'password' ? 'text' : 'password';
          break;
        }
        case 'fill-demo': {
          ui.authMode = 'password';
          renderAuth();
          const idInp = document.getElementById('loginIdentifier');
          const pwInp = document.getElementById('loginPassword');
          if (idInp) idInp.value = actEl.getAttribute('data-id') || '';
          if (pwInp) pwInp.value = actEl.getAttribute('data-pw') || '';
          toast('Đã điền sẵn thông tin Demo — Bấm "Đăng nhập"!', 'ok');
          break;
        }
        case 'send-otp': {
          const phoneInp = document.getElementById('otpPhoneInput');
          const res = TPK.Engine.sendOtp(phoneInp ? phoneInp.value : '');
          if (!res.ok) toast(res.error, 'danger');
          else {
            toast(`Đã gửi OTP demo (${res.otpHint}) tới ${phoneInp.value}`, 'ok');
            renderAuth();
          }
          break;
        }
        case 'guest-trial':
          TPK.Engine.startGuestTrial();
          toast('Đã tạo tài khoản khách Toyota dùng thử (+150.000₫)!', 'ok');
          navigate('home');
          renderApp();
          break;
        case 'logout':
          TPK.Engine.logoutAsync();
          ui.drawerOpen = false;
          renderAuth();
          break;
        case 'clear-lpr-photo':
          TPK.Engine.clearLprPreviewPhoto();
          toast('Đã xóa ảnh chụp biển số LPR.', 'ok');
          renderApp();
          break;
        case 'reset-demo':
          TPK.Engine.resetDemoData();
          toast('Đã khôi phục toàn bộ dữ liệu mẫu ban đầu.', 'ok');
          renderApp();
          break;
        case 'select-lot':
          state.selectedLotId = actEl.getAttribute('data-lot');
          TPK.Engine.saveState();
          renderApp();
          break;
        case 'open-lot':
          state.selectedLotId = actEl.getAttribute('data-lot');
          TPK.Engine.markChecklist('lots');
          navigate('lots');
          renderApp();
          break;
        case 'locate-me':
          toast('Đã định vị xe của bạn tại khu vực Cầu Giấy / Mỹ Đình (1.2 km tới SmartHub).', 'ok');
          break;
        case 'inspect-bay': {
          const lotId = actEl.getAttribute('data-lot');
          const bayId = actEl.getAttribute('data-bay');
          state.selectedBayId = bayId;
          openBayModal(lotId, bayId);
          break;
        }
        case 'quick-reserve': {
          const lotId = actEl.getAttribute('data-lot');
          const lot = state.lots.find((l) => l.id === lotId);
          const avail = lot ? lot.bays.find((b) => b.fusionState === 'AVAILABLE') : null;
          if (!avail) {
            toast('Bãi hiện không còn ô trống để giữ chỗ.', 'warn');
          } else {
            const res = TPK.Engine.reserveBay(lotId, avail.id);
            if (res.ok) {
              toast(`Đã giữ chỗ ô ${avail.id} trong ${state.config.reserveHoldMinutes} phút!`, 'ok');
              renderApp();
            } else toast(res.error, 'danger');
          }
          break;
        }
        case 'reserve-bay': {
          const res = TPK.Engine.reserveBay(actEl.getAttribute('data-lot'), actEl.getAttribute('data-bay'));
          closeModal();
          if (res.ok) {
            toast(`Đã giữ chỗ ô ${res.bay.id} & tạo vé QR dự phòng!`, 'ok');
            renderApp();
          } else toast(res.error, 'danger');
          break;
        }
        case 'cancel-reserve':
          TPK.Engine.cancelReservation(actEl.getAttribute('data-lot'), actEl.getAttribute('data-bay'));
          closeModal();
          toast('Đã hủy giữ chỗ ô đỗ.', 'ok');
          renderApp();
          break;
        case 'go-lpr-out':
          navigate('lpr');
          renderApp();
          break;
        case 'gen-qr': {
          const user = TPK.Engine.getCurrentUser();
          const pass = TPK.Engine.generateQrPass(state.selectedLotId, state.selectedBayId);
          if (pass && user) {
            toast(`Đã tạo mã QR dự phòng cho biển số ${user.plate} (hiệu lực 5 phút).`, 'ok');
            renderApp();
          }
          break;
        }
        case 'quick-topup': {
          const amt = actEl.getAttribute('data-amount');
          const inp = document.getElementById('topupAmountInput');
          if (inp) inp.value = amt;
          break;
        }
        case 'export-my-tx': {
          const user = TPK.Engine.getCurrentUser();
          const rows = state.transactions
            .filter((t) => t.userId === user.id)
            .map((t) => [t.id, TPK.fmtDateTime(t.ts), t.title, t.method, t.amount, t.status]);
          TPK.Engine.exportCsv('toyota-smartpark-giaodich.csv', ['MaGD', 'ThoiGian', 'NoiDung', 'PhuongThuc', 'SoTien', 'TrangThai'], rows);
          toast('Đã xuất file CSV lịch sử giao dịch!', 'ok');
          break;
        }
        case 'daily-checkin': {
          const res = TPK.Engine.claimDailyCheckIn();
          if (res.ok) {
            toast(`Điểm danh ngày ${res.streakDays}/7 thành công (+${res.pts} điểm)!`, 'ok');
            renderApp();
          } else toast(res.error, 'warn');
          break;
        }
        case 'open-gift': {
          const res = TPK.Engine.openDailyGiftBox();
          if (res.ok) {
            toast(`Chúc mừng! Bạn nhận được ${res.rewardText}`, 'ok');
            renderApp();
          } else toast(res.error, 'warn');
          break;
        }
        case 'copy-text': {
          const txt = actEl.getAttribute('data-text') || '';
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).catch(() => {});
          }
          toast(`Đã sao chép mã: ${txt}`, 'ok');
          break;
        }
        case 'redeem-pts': {
          const res = TPK.Engine.redeemPointsItem(
            Number(actEl.getAttribute('data-pts')),
            Number(actEl.getAttribute('data-money')),
            actEl.getAttribute('data-title')
          );
          if (res.ok) {
            toast('Đổi điểm thành công! Tiền đã cộng vào Ví Toyota Pay.', 'ok');
            renderApp();
          } else toast(res.error, 'warn');
          break;
        }
        case 'guide-tab':
          ui.guideTab = actEl.getAttribute('data-tab') || 'customer';
          renderApp();
          break;
        case 'pick-star': {
          const star = Number(actEl.getAttribute('data-star')) || 5;
          const inp = document.getElementById('feedbackRatingInput');
          if (inp) inp.value = String(star);
          document.querySelectorAll('.star-btn').forEach((btn) => {
            const s = Number(btn.getAttribute('data-star'));
            btn.style.color = s <= star ? '#FBBF24' : 'var(--muted)';
          });
          break;
        }
        // Admin actions
        case 'barrier-ctrl':
          TPK.Engine.controlBarrier(
            actEl.getAttribute('data-lot'),
            actEl.getAttribute('data-cam'),
            actEl.getAttribute('data-bact')
          );
          toast(`Đã gửi lệnh ${actEl.getAttribute('data-bact')} tới Barrier ${actEl.getAttribute('data-cam')}.`, 'ok');
          renderApp();
          break;
        case 'calibrate-bay':
          TPK.Engine.calibrateBaySensor(actEl.getAttribute('data-lot'), actEl.getAttribute('data-bay'));
          closeModal();
          toast(`Đã hiệu chuẩn cảm biến kép ô ${actEl.getAttribute('data-bay')}.`, 'ok');
          renderApp();
          break;
        case 'toggle-maint': {
          const maint = actEl.getAttribute('data-maint') === '1';
          TPK.Engine.setBayMaintenance(actEl.getAttribute('data-lot'), actEl.getAttribute('data-bay'), maint);
          closeModal();
          toast(maint ? 'Đã chuyển ô đỗ sang chế độ Bảo trì.' : 'Đã mở lại hoạt động cho ô đỗ.', 'ok');
          renderApp();
          break;
        }
        case 'admin-lpr-test': {
          const lotId = actEl.getAttribute('data-lot');
          const mode = actEl.getAttribute('data-mode');
          TPK.Engine.simulateLprGate(
            {
              lotId,
              direction: 'IN',
              plate: mode === 'blacklist' ? '30E-999.99' : '30K-886.99',
              forceLowConf: mode === 'blur',
              forceBlacklist: mode === 'blacklist'
            },
            () => renderApp()
          ).then((res) => {
            toast(res.ok ? `Quét chuẩn thành công -> Chỉ dẫn ô ${res.bayId}` : res.error, res.ok ? 'ok' : 'danger');
            renderApp();
          });
          break;
        }
        case 'sim-scenario': {
          const sc = actEl.getAttribute('data-sc');
          TPK.Engine.triggerScenario(actEl.getAttribute('data-lot'), sc);
          toast(sc === 'NORMAL' ? 'Đã khôi phục trạm về trạng thái bình thường.' : `Đã kích hoạt kịch bản mô phỏng: ${sc}`, sc === 'NORMAL' ? 'ok' : 'warn');
          renderApp();
          break;
        }
        case 'playbook-step': {
          const res = TPK.Engine.executePlaybookStep(actEl.getAttribute('data-lot'), actEl.getAttribute('data-step'));
          toast(res.message, 'ok');
          renderApp();
          break;
        }
        case 'toggle-siren':
          state.config.sirenEnabled = !state.config.sirenEnabled;
          TPK.Engine.saveState();
          toast(`Còi cảnh báo web: ${state.config.sirenEnabled ? 'ĐÃ BẬT' : 'ĐÃ TẮT'}`, 'ok');
          renderApp();
          break;
        case 'filter-alerts':
          ui.alertFilter = actEl.getAttribute('data-filter') || 'ALL';
          renderApp();
          break;
        case 'filter-sensor-lot':
          ui.sensorLotFilter = actEl.getAttribute('data-filter') || 'ALL';
          renderApp();
          break;
        case 'ack-alert':
          TPK.Engine.acknowledgeAlert(actEl.getAttribute('data-id'));
          renderApp();
          break;
        case 'resolve-alert':
          TPK.Engine.resolveAlert(actEl.getAttribute('data-id'));
          toast('Đã đánh dấu xử lý xong sự cố.', 'ok');
          renderApp();
          break;
        case 'credit-user-modal':
          openCreditModal(actEl.getAttribute('data-user'));
          break;
        case 'export-customers': {
          const rows = state.users
            .filter((u) => u.role !== 'admin')
            .map((u) => [u.name, u.phone, u.email, u.vehicleModel, u.plate, u.totalVisits, u.totalSpent, u.balance]);
          TPK.Engine.exportCsv('toyota-smartpark-khachhang.csv', ['HoTen', 'SDT', 'Email', 'DongXe', 'BienSo', 'LuotDo', 'DaChi', 'SoDuVi'], rows);
          toast('Đã xuất CSV danh sách khách hàng!', 'ok');
          break;
        }
        case 'export-feedback': {
          const rows = state.feedback.map((f) => [f.id, f.userName, f.plate, f.topic, f.rating, f.comment, TPK.fmtDateTime(f.ts)]);
          TPK.Engine.exportCsv('toyota-smartpark-gopy.csv', ['ID', 'KhachHang', 'BienSo', 'ChuDe', 'Sao', 'NoiDung', 'ThoiGian'], rows);
          toast('Đã xuất CSV danh sách góp ý!', 'ok');
          break;
        }
        case 'broadcast-voucher':
          TPK.Engine.broadcastNotice({
            title: `Ưu đãi mới: ${actEl.getAttribute('data-code')}`,
            body: actEl.getAttribute('data-title'),
            severity: 'INFO',
            target: 'ALL'
          });
          toast('Đã phát thông báo mã ưu đãi tới tất cả khách hàng!', 'ok');
          renderApp();
          break;
      }
    });

    document.addEventListener('change', (e) => {
      const target = e.target;
      if (target && target.getAttribute('data-action') === 'select-lot-dropdown') {
        const state = TPK.Engine.getState();
        state.selectedLotId = target.value;
        TPK.Engine.saveState();
        renderApp();
      } else if (target && target.id === 'lprPhotoInput' && target.files && target.files[0]) {
        const file = target.files[0];
        if (file.size > 3 * 1024 * 1024) {
          toast('Ảnh vượt quá 3MB, vui lòng chọn ảnh nhỏ hơn.', 'warn');
          target.value = '';
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            TPK.Engine.setLprPreviewPhoto(reader.result);
            toast('Đã nạp ảnh thực tế vào khung Camera AI LPR!', 'ok');
            renderApp();
          }
        };
        reader.readAsDataURL(file);
      }
    });

    document.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'savingsSlider') {
        const kmDay = Number(e.target.value) || 25;
        TPK.Engine.getUi().savingsKmPerDay = kmDay;
        const monthlyVisits = Math.max(8, Math.round(kmDay * 0.8));
        const hoursSaved = (monthlyVisits * 0.22).toFixed(1);
        const co2Saved = (monthlyVisits * 0.65).toFixed(1);
        const moneySaved = monthlyVisits * 12000;
        const b = document.getElementById('savingsKmBadge');
        const v = document.getElementById('savVisits');
        const h = document.getElementById('savHours');
        const c = document.getElementById('savCo2');
        const m = document.getElementById('savMoney');
        if (b) b.textContent = `${kmDay} km/ngày`;
        if (v) v.textContent = `${monthlyVisits} lượt`;
        if (h) h.textContent = `${hoursSaved} giờ`;
        if (c) c.textContent = `${co2Saved} kg`;
        if (m) m.textContent = TPK.fmtMoney(moneySaved);
      }
    });

    document.addEventListener('submit', (e) => {
      const form = e.target;
      if (!form || !form.id) return;
      e.preventDefault();
      const fd = new FormData(form);
      const data = Object.fromEntries(fd.entries());

      if (form.id === 'loginPasswordForm') {
        TPK.Engine.loginWithPasswordAsync(data.identifier, data.password).then((res) => {
          if (!res.ok) return toast(res.error, 'danger');
          showLoginLobby(`Chào mừng ${res.user.name} quay lại Toyota SmartPark!`);
        });
      } else if (form.id === 'loginOtpForm') {
        const res = TPK.Engine.loginWithOtp(data.phone, data.otp);
        if (!res.ok) return toast(res.error, 'danger');
        toast(`Đăng nhập OTP thành công (${res.user.name})!`, 'ok');
        navigate('home');
        renderApp();
      } else if (form.id === 'registerForm') {
        TPK.Engine.registerAccountAsync(data).then((res) => {
          if (!res.ok) return toast(res.error, 'danger');
          toast('Tạo tài khoản thành công! Đã tặng 50.000₫ vào ví Toyota Pay.', 'ok');
          navigate('home');
          renderApp();
        });
      } else if (form.id === 'lprSimForm') {
        TPK.Engine.simulateLprGate(data, () => renderApp()).then((res) => {
          if (!res.ok) {
            toast(res.error, 'danger');
          } else if (res.direction === 'IN') {
            toast(`LPR OK (${res.conf}%) · Mở Barrier vào -> Ô ${res.bayId}!`, 'ok');
          } else {
            toast(`LPR Ra OK (${res.conf}%) · Đã thu ${TPK.fmtMoney(res.feeBreakdown.finalFee)} & mở Barrier!`, 'ok');
          }
          renderApp();
        });
      } else if (form.id === 'topupForm') {
        const res = TPK.Engine.topUpWallet(data.amount, data.method);
        if (!res.ok) return toast(res.error, 'danger');
        toast(`Nạp ví thành công! Số dư mới: ${TPK.fmtMoney(res.balance)}`, 'ok');
        renderApp();
      } else if (form.id === 'referralForm') {
        const res = TPK.Engine.applyReferral(data.code);
        if (!res.ok) return toast(res.error, 'warn');
        toast('Áp dụng mã giới thiệu thành công (+20.000₫ & +20đ)!', 'ok');
        renderApp();
      } else if (form.id === 'feedbackForm') {
        const res = TPK.Engine.submitFeedback(data);
        if (!res.ok) return toast(res.error, 'warn');
        toast(res.message, 'ok');
        renderApp();
      } else if (form.id === 'profileForm') {
        const res = TPK.Engine.updateProfile(data);
        if (!res.ok) return toast(res.error, 'danger');
        toast('Đã cập nhật thông tin hồ sơ & biển số LPR!', 'ok');
        renderApp();
      } else if (form.id === 'broadcastForm') {
        const res = TPK.Engine.broadcastNotice(data);
        if (!res.ok) return toast(res.error, 'warn');
        toast('Đã phát thông báo tới toàn bộ ứng dụng khách hàng!', 'ok');
        form.reset();
        renderApp();
      } else if (form.id === 'configForm') {
        TPK.Engine.updateConfig(data);
        toast('Đã lưu ngưỡng cảm biến kép, LPR & bảng giá mới!', 'ok');
        renderApp();
      } else if (form.id === 'creditUserForm') {
        const userId = form.getAttribute('data-user');
        const res = TPK.Engine.creditCustomerWallet(userId, data.amount);
        closeModal();
        if (!res.ok) return toast(res.error, 'danger');
        toast('Đã cộng tiền vào ví khách hàng!', 'ok');
        renderApp();
      } else if (form.id === 'createVoucherForm') {
        const res = TPK.Engine.createVoucher(data);
        if (!res.ok) return toast(res.error, 'warn');
        toast(`Đã phát hành mã ưu đãi ${String(data.code).toUpperCase()}!`, 'ok');
        renderApp();
      } else if (form.id === 'iotTelemetryForm') {
        TPK.Engine.sendIoTTelemetry(data).then((res) => {
          toast(
            res.ok
              ? `IoT API OK (${res.status}): Ô ${data.bayId} -> ${res.body && res.body.fusionState}`
              : res.error || 'Lỗi gửi gói Telemetry',
            res.ok ? 'ok' : 'danger'
          );
          renderApp();
        });
      }
    });

    window.addEventListener('hashchange', () => {
      if (!lobbyActive && TPK.Engine.getCurrentUser()) {
        renderApp();
      }
    });
  }

  TPK.App = {
    onEngineEvent(kind) {
      if (lobbyActive) return;
      if (kind === 'auth') {
        if (TPK.Engine.getCurrentUser()) renderApp();
        else renderAuth();
        return;
      }
      if (kind === 'barrier' || kind === 'connection' || kind === 'sync') {
        const activeTag = document.activeElement ? document.activeElement.tagName : '';
        if (kind === 'sync' && (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT')) {
          return;
        }
        if (TPK.Engine.getCurrentUser()) renderApp();
      }
    },
    patchLiveElements
  };

  document.addEventListener('DOMContentLoaded', () => {
    TPK.Engine.init();
    bindGlobalEvents();
    if (TPK.Engine.getCurrentUser()) {
      renderApp();
    } else {
      renderAuth();
    }
  });
})();
