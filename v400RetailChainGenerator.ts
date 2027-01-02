/**
 * TIM TECH HUB V4.0.1 — CUSTOMER ZERO D: RETAIL CHAIN & FMCG DISTRIBUTION GENERATOR
 *
 * Dedicated, spec-driven generator for multi-branch retail chains and consumer
 * goods distribution (e.g. NOVA Retail 360). ZERO coffee/MộcBean references.
 * Safe DOM APIs only (textContent/createElement/createElementNS — zero innerHTML).
 * Supports VI/EN bilingual switch, Light/Dark themes, Desktop 1440px & Mobile 390px.
 */

import type { V400ProductSpecification } from './src/types.ts';
import type { V400GeneratedFile } from './v400UniversalGenerator.ts';

function escHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildRetailChainSeed(spec: V400ProductSpecification) {
  return {
    isDemo: true,
    brandName: spec.productName,
    branches: [
      { id: 'CN-HCM01', name: 'Quận 1 Flagship (Demo)', city: 'TP.HCM', manager: 'Nguyễn Hoàng Nam', revenue: 1480000000, ordersCount: 412, status: 'active' },
      { id: 'CN-HN02', name: 'Cầu Giấy Hub (Demo)', city: 'Hà Nội', manager: 'Trần Thu Hà', revenue: 1190000000, ordersCount: 338, status: 'active' },
      { id: 'CN-DN03', name: 'Hải Châu Center (Demo)', city: 'Đà Nẵng', manager: 'Lê Minh Quân', revenue: 760000000, ordersCount: 224, status: 'active' },
      { id: 'CN-CT04', name: 'Ninh Kiều Mart (Demo)', city: 'Cần Thơ', manager: 'Phạm Bảo Trâm', revenue: 540000000, ordersCount: 168, status: 'active' },
    ],
    suppliers: [
      { id: 'NCC-01', name: 'Phân phối Đông Nam Á FMCG (Demo)', category: 'Thực phẩm khô', leadDays: 2, payable: 185000000, activeSkus: 24, status: 'active' },
      { id: 'NCC-02', name: 'Tổng kho Gia Dụng Xanh (Demo)', category: 'Chăm sóc nhà cửa', leadDays: 3, payable: 92000000, activeSkus: 18, status: 'active' },
      { id: 'NCC-03', name: 'Nông Sản Việt Supply (Demo)', category: 'Gạo & đồ uống', leadDays: 2, payable: 64000000, activeSkus: 12, status: 'active' },
    ],
    products: [
      { id: 'SP-01', sku: 'FMCG-DAU-1L', name: 'Dầu ăn thực vật cao cấp 1L (Demo)', category: 'Gia vị', unit: 'Chai', costPrice: 46000, salePrice: 59000, supplierId: 'NCC-01', reorderPoint: 40 },
      { id: 'SP-02', sku: 'FMCG-GAO-5K', name: 'Gạo ST25 túi 5kg (Demo)', category: 'Lương thực', unit: 'Túi', costPrice: 138000, salePrice: 175000, supplierId: 'NCC-03', reorderPoint: 25 },
      { id: 'SP-03', sku: 'FMCG-GIAT-3L', name: 'Nước giặt sinh học 3.2L (Demo)', category: 'Gia dụng', unit: 'Can', costPrice: 112000, salePrice: 149000, supplierId: 'NCC-02', reorderPoint: 30 },
      { id: 'SP-04', sku: 'FMCG-SUA-12', name: 'Sữa tươi tiệt trùng thùng 12 hộp (Demo)', category: 'Đồ uống', unit: 'Thùng', costPrice: 285000, salePrice: 335000, supplierId: 'NCC-01', reorderPoint: 20 },
      { id: 'SP-05', sku: 'FMCG-MI-30', name: 'Mì ăn liền thùng 30 gói (Demo)', category: 'Thực phẩm khô', unit: 'Thùng', costPrice: 118000, salePrice: 145000, supplierId: 'NCC-01', reorderPoint: 35 },
      { id: 'SP-06', sku: 'FMCG-NUOC-24', name: 'Nước khoáng thiên nhiên lốc 24 (Demo)', category: 'Đồ uống', unit: 'Thùng', costPrice: 96000, salePrice: 128000, supplierId: 'NCC-03', reorderPoint: 30 },
    ],
    inventory: [
      { branchId: 'CN-HCM01', productId: 'SP-01', qty: 140 },
      { branchId: 'CN-HCM01', productId: 'SP-02', qty: 86 },
      { branchId: 'CN-HCM01', productId: 'SP-03', qty: 62 },
      { branchId: 'CN-HCM01', productId: 'SP-04', qty: 54 },
      { branchId: 'CN-HCM01', productId: 'SP-05', qty: 95 },
      { branchId: 'CN-HCM01', productId: 'SP-06', qty: 112 },
      { branchId: 'CN-HN02', productId: 'SP-01', qty: 92 },
      { branchId: 'CN-HN02', productId: 'SP-02', qty: 64 },
      { branchId: 'CN-HN02', productId: 'SP-03', qty: 28 },
      { branchId: 'CN-HN02', productId: 'SP-04', qty: 41 },
      { branchId: 'CN-HN02', productId: 'SP-05', qty: 78 },
      { branchId: 'CN-HN02', productId: 'SP-06', qty: 88 },
      { branchId: 'CN-DN03', productId: 'SP-01', qty: 32 },
      { branchId: 'CN-DN03', productId: 'SP-02', qty: 42 },
      { branchId: 'CN-DN03', productId: 'SP-03', qty: 39 },
      { branchId: 'CN-DN03', productId: 'SP-04', qty: 14 },
      { branchId: 'CN-DN03', productId: 'SP-05', qty: 52 },
      { branchId: 'CN-DN03', productId: 'SP-06', qty: 46 },
      { branchId: 'CN-CT04', productId: 'SP-01', qty: 58 },
      { branchId: 'CN-CT04', productId: 'SP-02', qty: 21 },
      { branchId: 'CN-CT04', productId: 'SP-03', qty: 34 },
      { branchId: 'CN-CT04', productId: 'SP-04', qty: 26 },
      { branchId: 'CN-CT04', productId: 'SP-05', qty: 40 },
      { branchId: 'CN-CT04', productId: 'SP-06', qty: 38 },
    ],
    movements: [
      { id: 'PXN-101', type: 'import', fromBranchId: null, toBranchId: 'CN-HCM01', productId: 'SP-01', qty: 100, note: 'Nhập từ NCC-01', date: '2026-12-28', actor: 'Thủ kho HCM' },
      { id: 'PXN-102', type: 'transfer', fromBranchId: 'CN-HCM01', toBranchId: 'CN-DN03', productId: 'SP-04', qty: 12, note: 'Điều chuyển bổ sung cuối năm', date: '2026-12-29', actor: 'Quản lý vùng' },
      { id: 'PXN-103', type: 'export', fromBranchId: 'CN-HN02', toBranchId: null, productId: 'SP-02', qty: 15, note: 'Xuất giao đại lý cấp 2', date: '2026-12-30', actor: 'Thủ kho HN' },
    ],
    orders: [
      { id: 'ORD-501', branchId: 'CN-HCM01', customerName: 'Tạp hóa Minh Tâm (Demo)', productId: 'SP-02', qty: 10, total: 1750000, paymentMode: 'debt', status: 'completed', date: '2026-12-29' },
      { id: 'ORD-502', branchId: 'CN-HN02', customerName: 'Siêu thị mini Gia An (Demo)', productId: 'SP-04', qty: 8, total: 2680000, paymentMode: 'paid', status: 'completed', date: '2026-12-30' },
      { id: 'ORD-503', branchId: 'CN-DN03', customerName: 'Đại lý Sông Hàn (Demo)', productId: 'SP-03', qty: 6, total: 894000, paymentMode: 'debt', status: 'shipping', date: '2026-12-31' },
    ],
    debts: [
      { id: 'CN-001', kind: 'receivable', party: 'Tạp hóa Minh Tâm (Demo)', branchId: 'CN-HCM01', originalAmount: 18500000, remainingAmount: 12500000, dueDate: '2027-01-15', status: 'partial' },
      { id: 'CN-002', kind: 'receivable', party: 'Đại lý Sông Hàn (Demo)', branchId: 'CN-DN03', originalAmount: 9400000, remainingAmount: 9400000, dueDate: '2026-12-27', status: 'overdue' },
      { id: 'CN-003', kind: 'payable', party: 'Phân phối Đông Nam Á FMCG (Demo)', branchId: 'CN-HCM01', originalAmount: 185000000, remainingAmount: 185000000, dueDate: '2027-01-20', status: 'open' },
      { id: 'CN-004', kind: 'payable', party: 'Tổng kho Gia Dụng Xanh (Demo)', branchId: 'CN-HN02', originalAmount: 92000000, remainingAmount: 42000000, dueDate: '2027-01-10', status: 'partial' },
    ],
    customers: [
      { id: 'KH-01', name: 'Tạp hóa Minh Tâm (Demo)', tier: 'B2B Sỉ', branchId: 'CN-HCM01', phone: '0900-111-222', debtLimit: 50000000, ordersCount: 18 },
      { id: 'KH-02', name: 'Siêu thị mini Gia An (Demo)', tier: 'Key Account', branchId: 'CN-HN02', phone: '0900-333-444', debtLimit: 120000000, ordersCount: 27 },
      { id: 'KH-03', name: 'Đại lý Sông Hàn (Demo)', tier: 'B2B Sỉ', branchId: 'CN-DN03', phone: '0900-555-666', debtLimit: 35000000, ordersCount: 11 },
      { id: 'KH-04', name: 'Cửa hàng Tiện lợi Tây Đô (Demo)', tier: 'Bán lẻ VIP', branchId: 'CN-CT04', phone: '0900-777-888', debtLimit: 25000000, ordersCount: 9 },
    ],
    staff: [
      { id: 'NV-01', name: 'Võ Thành Đạt', role: 'owner', roleLabelVi: 'Chủ chuỗi', branchId: 'ALL', permissions: ['all', 'approve_release', 'manage_rbac', 'export_csv'] },
      { id: 'NV-02', name: 'Nguyễn Hoàng Nam', role: 'branch_manager', roleLabelVi: 'Cửa hàng trưởng', branchId: 'CN-HCM01', permissions: ['create_order', 'transfer_stock', 'view_reports'] },
      { id: 'NV-03', name: 'Trần Thu Hà', role: 'branch_manager', roleLabelVi: 'Cửa hàng trưởng', branchId: 'CN-HN02', permissions: ['create_order', 'transfer_stock', 'view_reports'] },
      { id: 'NV-04', name: 'Đặng Quốc Việt', role: 'warehouse', roleLabelVi: 'Thủ kho tổng', branchId: 'CN-HCM01', permissions: ['import_stock', 'export_stock', 'transfer_stock'] },
      { id: 'NV-05', name: 'Lý Mai Anh', role: 'cashier', roleLabelVi: 'Thu ngân', branchId: 'CN-DN03', permissions: ['create_order', 'view_stock'] },
    ],
  };
}

export function buildRetailChainFiles(spec: V400ProductSpecification): V400GeneratedFile[] {
  const b = spec.brand;
  const seed = buildRetailChainSeed(spec);
  const safeName = escHtml(spec.productName);
  const slug = spec.productName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'retail-chain';

  const manifest = JSON.stringify({
    name: `${spec.productName} (DEMO)`,
    short_name: spec.productName.slice(0, 14),
    start_url: '.',
    display: 'standalone',
    background_color: b.lightCanvas,
    theme_color: b.lightAccent,
    description: spec.brand.taglineVi,
  }, null, 2);

  const css = `:root {
  --bg: ${b.lightCanvas};
  --surface: ${b.lightSurface};
  --surface-alt: #F1F5F9;
  --border: ${b.lightBorder};
  --text: ${b.lightText};
  --muted: ${b.lightMuted};
  --accent: ${b.lightAccent};
  --accent-text: ${b.lightAccentText};
  --danger: #BE123C;
  --warn: #B45309;
  --ok: #047857;
  --radius: ${b.radiusPx}px;
  --font-display: "${b.displayFont}", system-ui, sans-serif;
  --font-body: "${b.bodyFont}", system-ui, sans-serif;
  --font-mono: "${b.monoFont}", ui-monospace, monospace;
}
html.dark {
  --bg: ${b.darkCanvas};
  --surface: ${b.darkSurface};
  --surface-alt: #1E293B;
  --border: ${b.darkBorder};
  --text: ${b.darkText};
  --muted: ${b.darkMuted};
  --accent: ${b.darkAccent};
  --accent-text: ${b.darkAccentText};
  --danger: #FB7185;
  --warn: #FBBF24;
  --ok: #34D399;
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: var(--bg); color: var(--text); font-family: var(--font-body); font-size: 14px; line-height: 1.5; }
.topbar { position: sticky; top: 0; z-index: 20; background: var(--surface); border-bottom: 1px solid var(--border); padding: 10px 20px; }
.topbar-inner { max-width: 1280px; margin: 0 auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.brand { display: flex; align-items: center; gap: 10px; }
.brand-mark { width: 32px; height: 32px; border-radius: 8px; background: var(--accent); color: var(--accent-text); display: grid; place-items: center; font-family: var(--font-display); font-weight: 700; font-size: 16px; }
.brand-name { font-family: var(--font-display); font-size: 18px; font-weight: 700; letter-spacing: -0.02em; }
.brand-sub { font-size: 11px; color: var(--muted); }
.top-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.nav-bar { max-width: 1280px; margin: 0 auto; display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch; padding-top: 8px; }
.nav-bar::-webkit-scrollbar { display: none; }
.nav-btn { border: 0; background: transparent; color: var(--muted); padding: 7px 12px; border-bottom: 2px solid transparent; font: inherit; font-size: 12.5px; font-weight: 500; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
.nav-btn.active { color: var(--text); border-bottom-color: var(--accent); font-weight: 600; }
.shell { max-width: 1280px; margin: 0 auto; padding: 18px 20px 36px; display: grid; gap: 16px; }
.kpi-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
.two-col { display: grid; grid-template-columns: 1.5fr 1fr; gap: 14px; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px 16px; }
.card-title { font-family: var(--font-display); font-size: 15px; font-weight: 600; margin: 0 0 10px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.kpi-label { font-size: 11.5px; color: var(--muted); }
.kpi-val { font-family: var(--font-mono); font-size: 19px; font-weight: 700; font-variant-numeric: tabular-nums; margin-top: 4px; }
.kpi-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
.btn { border: 1px solid var(--border); background: var(--surface); color: var(--text); padding: 6px 11px; border-radius: 7px; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer; white-space: nowrap; }
.btn-primary { background: var(--accent); color: var(--accent-text); border-color: var(--accent); }
.btn:disabled { opacity: 0.45; cursor: not-allowed; }
.input, .select { width: 100%; padding: 7px 10px; border: 1px solid var(--border); border-radius: 7px; background: var(--bg); color: var(--text); font: inherit; font-size: 12.5px; }
.form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; align-items: end; }
.field-label { display: block; font-size: 11px; color: var(--muted); margin-bottom: 4px; }
.table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
table { width: 100%; border-collapse: collapse; font-size: 12.5px; min-width: 600px; }
th, td { text-align: left; padding: 9px 12px; border-bottom: 1px solid var(--border); }
th { font-size: 11px; font-weight: 600; color: var(--muted); background: var(--surface-alt); text-transform: uppercase; letter-spacing: 0.03em; }
tr:last-child td { border-bottom: 0; }
.mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
.status-ok { color: var(--ok); font-weight: 600; }
.status-warn { color: var(--warn); font-weight: 600; }
.status-bad { color: var(--danger); font-weight: 600; }
.banner { padding: 9px 14px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); font-size: 12.5px; }
.footer-note { max-width: 1280px; margin: 0 auto; padding: 14px 20px 28px; color: var(--muted); font-size: 11.5px; border-top: 1px solid var(--border); }
@media (max-width: 960px) { .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .two-col { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 640px) { .shell { padding: 12px; } .topbar { padding: 10px 12px; } .nav-btn { padding: 6px 9px; font-size: 12px; } }
`;

  const indexHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeName} — Quản lý chuỗi cửa hàng (DEMO)</title>
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <div class="brand-mark">N</div>
        <div>
          <div class="brand-name">${safeName}</div>
          <div class="brand-sub" id="brand-sub">Chuỗi cửa hàng & phân phối hàng tiêu dùng • Dữ liệu DEMO cô lập</div>
        </div>
      </div>
      <div class="top-actions">
        <select id="role-select" class="select" style="width:auto;padding:5px 8px;font-size:12px" aria-label="Vai trò RBAC">
          <option value="owner">Chủ chuỗi (Full)</option>
          <option value="branch_manager">Cửa hàng trưởng</option>
          <option value="warehouse">Thủ kho</option>
          <option value="cashier">Thu ngân (Chỉ xem kho)</option>
        </select>
        <button type="button" id="lang-btn" class="btn">EN</button>
        <button type="button" id="theme-btn" class="btn">Tối</button>
      </div>
    </div>
    <nav class="nav-bar" id="nav-bar" aria-label="Điều hướng"></nav>
  </header>
  <main class="shell">
    <div id="banner" class="banner" style="display:none"></div>
    <section id="app-root"></section>
  </main>
  <footer class="footer-note">${safeName} · ${escHtml(spec.industryNameVi)} · ${escHtml(b.taglineVi)} · Dữ liệu DEMO cô lập, không kết nối dự án hiện hữu.</footer>
  <script type="module" src="./app.js"></script>
</body>
</html>`;

  const domainJs = `/**
 * ${spec.productName} — Pure Retail Chain & FMCG Distribution Domain Engine
 */
export function createInitialRetailState() {
  return ${JSON.stringify(seed, null, 2)};
}

export function getStock(state, branchId, productId) {
  const row = state.inventory.find((i) => i.branchId === branchId && i.productId === productId);
  return row ? row.qty : 0;
}

export function setStock(state, branchId, productId, qty) {
  const row = state.inventory.find((i) => i.branchId === branchId && i.productId === productId);
  if (row) row.qty = qty;
  else state.inventory.push({ branchId, productId, qty });
}

export function addBranch(state, payload) {
  const name = String(payload?.name || '').trim();
  const city = String(payload?.city || 'TP.HCM').trim();
  if (name.length < 2) throw new Error('BRANCH_NAME_REQUIRED');
  const id = 'CN-' + String(state.branches.length + 1).padStart(2, '0');
  const branch = { id, name: name.includes('(Demo)') ? name : name + ' (Demo)', city, manager: String(payload?.manager || 'Quản lý mới'), revenue: 0, ordersCount: 0, status: 'active' };
  state.branches.push(branch);
  for (const p of state.products) state.inventory.push({ branchId: id, productId: p.id, qty: 0 });
  return branch;
}

export function applyStockMovement(state, payload) {
  const type = String(payload?.type || 'transfer');
  const productId = String(payload?.productId || '');
  const qty = Math.floor(Number(payload?.qty || 0));
  const fromBranchId = payload?.fromBranchId ? String(payload.fromBranchId) : null;
  const toBranchId = payload?.toBranchId ? String(payload.toBranchId) : null;
  if (!['import', 'export', 'transfer'].includes(type)) throw new Error('INVALID_MOVEMENT_TYPE');
  if (qty <= 0) throw new Error('QTY_MUST_BE_POSITIVE');
  if (!state.products.some((p) => p.id === productId)) throw new Error('PRODUCT_NOT_FOUND');

  if (type === 'import') {
    if (!toBranchId) throw new Error('TO_BRANCH_REQUIRED');
    setStock(state, toBranchId, productId, getStock(state, toBranchId, productId) + qty);
  } else if (type === 'export') {
    if (!fromBranchId) throw new Error('FROM_BRANCH_REQUIRED');
    const cur = getStock(state, fromBranchId, productId);
    if (cur < qty) throw new Error('INSUFFICIENT_STOCK');
    setStock(state, fromBranchId, productId, cur - qty);
  } else {
    if (!fromBranchId || !toBranchId || fromBranchId === toBranchId) throw new Error('INVALID_TRANSFER_BRANCHES');
    const cur = getStock(state, fromBranchId, productId);
    if (cur < qty) throw new Error('INSUFFICIENT_STOCK');
    setStock(state, fromBranchId, productId, cur - qty);
    setStock(state, toBranchId, productId, getStock(state, toBranchId, productId) + qty);
  }

  const mv = {
    id: 'PXN-' + (100 + state.movements.length + 1),
    type,
    fromBranchId,
    toBranchId,
    productId,
    qty,
    note: String(payload?.note || (type === 'transfer' ? 'Điều chuyển nội bộ' : type === 'import' ? 'Nhập hàng' : 'Xuất kho')),
    date: new Date().toISOString().slice(0, 10),
    actor: String(payload?.actor || 'Nhân viên kho'),
  };
  state.movements.unshift(mv);
  return mv;
}

export function createBranchOrder(state, payload) {
  const branchId = String(payload?.branchId || '');
  const productId = String(payload?.productId || '');
  const customerName = String(payload?.customerName || '').trim();
  const paymentMode = payload?.paymentMode === 'debt' ? 'debt' : 'paid';
  const qty = Math.floor(Number(payload?.qty || 0));
  if (customerName.length < 2) throw new Error('CUSTOMER_REQUIRED');
  if (qty <= 0) throw new Error('QTY_MUST_BE_POSITIVE');
  const branch = state.branches.find((b) => b.id === branchId);
  const product = state.products.find((p) => p.id === productId);
  if (!branch || !product) throw new Error('INVALID_BRANCH_OR_PRODUCT');
  const cur = getStock(state, branchId, productId);
  if (cur < qty) throw new Error('INSUFFICIENT_STOCK');

  setStock(state, branchId, productId, cur - qty);
  const total = product.salePrice * qty;
  branch.revenue += total;
  branch.ordersCount += 1;
  const ord = {
    id: 'ORD-' + (500 + state.orders.length + 1),
    branchId,
    customerName: customerName.includes('(Demo)') ? customerName : customerName + ' (Demo)',
    productId,
    qty,
    total,
    paymentMode,
    status: 'completed',
    date: new Date().toISOString().slice(0, 10),
  };
  state.orders.unshift(ord);
  if (paymentMode === 'debt') {
    state.debts.unshift({
      id: 'CN-' + String(state.debts.length + 1).padStart(3, '0'),
      kind: 'receivable',
      party: ord.customerName,
      branchId,
      originalAmount: total,
      remainingAmount: total,
      dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      status: 'open',
    });
  }
  return ord;
}

export function payDebt(state, debtId, amount) {
  const debt = state.debts.find((d) => d.id === debtId);
  if (!debt) throw new Error('DEBT_NOT_FOUND');
  const pay = Math.floor(Number(amount || 0));
  if (pay <= 0) throw new Error('AMOUNT_MUST_BE_POSITIVE');
  debt.remainingAmount = Math.max(0, debt.remainingAmount - pay);
  debt.status = debt.remainingAmount === 0 ? 'paid' : 'partial';
  return debt;
}

export function safeCsvCell(v) {
  const s = String(v ?? '');
  const safe = /^[=+\\-@\\t\\r]/.test(s) ? "'" + s : s;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function buildBranchReportCsv(state) {
  const lines = ['branchId,branchName,city,manager,revenue,ordersCount,stockUnits'];
  for (const b of state.branches) {
    const units = state.inventory.filter((i) => i.branchId === b.id).reduce((acc, x) => acc + x.qty, 0);
    lines.push([b.id, b.name, b.city, b.manager, b.revenue, b.ordersCount, units].map(safeCsvCell).join(','));
  }
  return lines.join('\\n');
}
`;

  const serverJs = `import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInitialRetailState, addBranch, applyStockMovement, createBranchOrder, payDebt, buildBranchReportCsv } from './domain/retailEngine.mjs';
const PUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'public');
export function createSandboxServer() {
  const state = createInitialRetailState();
  const readJson = async (req) => { let b = ''; for await (const c of req) b += c; return JSON.parse(b || '{}'); };
  return http.createServer(async (req, res) => {
    const u = new URL(req.url || '/', 'http://127.0.0.1');
    const json = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(data)); };
    try {
      if (u.pathname === '/api/health') return json(200, { ok: true, isDemo: true, brand: state.brandName });
      if (u.pathname === '/api/retail' && req.method === 'GET') return json(200, state);
      if (u.pathname === '/api/retail/branches' && req.method === 'POST') return json(201, { item: addBranch(state, await readJson(req)) });
      if (u.pathname === '/api/retail/movements' && req.method === 'POST') return json(201, { item: applyStockMovement(state, await readJson(req)) });
      if (u.pathname === '/api/retail/orders' && req.method === 'POST') return json(201, { item: createBranchOrder(state, await readJson(req)) });
      const payMatch = u.pathname.match(/^\\/api\\/retail\\/debts\\/([^/]+)\\/pay$/);
      if (payMatch && req.method === 'POST') { const body = await readJson(req); return json(200, { item: payDebt(state, decodeURIComponent(payMatch[1]), body.amount) }); }
      if (u.pathname === '/api/reports/retail.csv') { res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }); return res.end(buildBranchReportCsv(state)); }
    } catch (e) {
      return json(400, { error: e instanceof Error ? e.message : 'BAD_REQUEST' });
    }
    const rel = u.pathname === '/' ? 'index.html' : u.pathname.replace(/^\\/+/, '');
    const t = path.resolve(PUB, rel);
    if (!t.startsWith(PUB + path.sep) || !fs.existsSync(t)) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(fs.readFileSync(path.join(PUB, 'index.html'), 'utf8')); }
    const ct = rel.endsWith('.css') ? 'text/css' : rel.endsWith('.js') ? 'application/javascript' : rel.endsWith('.webmanifest') ? 'application/manifest+json' : 'text/html; charset=utf-8';
    res.writeHead(200, { 'Content-Type': ct, 'X-Content-Type-Options': 'nosniff' });
    res.end(fs.readFileSync(t));
  });
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  createSandboxServer().listen(Number(process.env.PORT || 4104), '127.0.0.1');
}`;

  const appJs = `const I18N = {
  vi: {
    overview: 'Tổng quan', branches: 'Chi nhánh', inventory: 'Kho & SP', movements: 'Nhập/Xuất/Chuyển',
    suppliers: 'Nhà cung cấp', orders: 'Đơn hàng', debts: 'Công nợ', customers: 'Khách hàng',
    staff: 'Nhân sự & RBAC', reports: 'Báo cáo', sub: 'Chuỗi cửa hàng & phân phối hàng tiêu dùng • Dữ liệu DEMO cô lập',
    dark: 'Tối', light: 'Sáng', csv: 'Xuất CSV chi nhánh',
  },
  en: {
    overview: 'Overview', branches: 'Branches', inventory: 'Inventory', movements: 'Stock Moves',
    suppliers: 'Suppliers', orders: 'Orders', debts: 'Debts', customers: 'Customers',
    staff: 'Staff & RBAC', reports: 'Reports', sub: 'Multi-branch retail chain & FMCG distribution • Isolated DEMO',
    dark: 'Dark', light: 'Light', csv: 'Export Branch CSV',
  },
};
const state = { tab: 'overview', lang: 'vi', dark: false, role: 'owner', data: null };
const root = document.getElementById('app-root');
const banner = document.getElementById('banner');
const navBar = document.getElementById('nav-bar');
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x !== undefined) n.textContent = String(x); return n; };
const fmtVnd = (n) => Number(n || 0).toLocaleString('vi-VN') + 'đ';
const fmtShort = (n) => Number(n || 0) >= 1e9 ? (Number(n) / 1e9).toFixed(2) + ' tỷ' : Math.round(Number(n || 0) / 1e6) + ' tr';
const showMsg = (m) => { banner.textContent = m; banner.style.display = 'block'; setTimeout(() => { banner.style.display = 'none'; }, 4000); };
const canMoveStock = () => ['owner', 'branch_manager', 'warehouse'].includes(state.role);
const canCreateOrder = () => ['owner', 'branch_manager', 'cashier'].includes(state.role);
const canManageBranch = () => state.role === 'owner';
const canPayDebt = () => ['owner', 'branch_manager'].includes(state.role);
const prodName = (id) => (state.data.products.find((p) => p.id === id) || { name: id }).name;
const brName = (id) => { if (!id) return '—'; return (state.data.branches.find((b) => b.id === id) || { name: id }).name; };
const getQty = (bId, pId) => { const r = state.data.inventory.find((i) => i.branchId === bId && i.productId === pId); return r ? r.qty : 0; };

async function loadData() {
  const r = await fetch('/api/retail');
  state.data = await r.json();
  render();
}

function renderNav() {
  const t = I18N[state.lang];
  document.getElementById('brand-sub').textContent = t.sub;
  navBar.replaceChildren();
  const items = [['overview', t.overview], ['branches', t.branches], ['inventory', t.inventory], ['movements', t.movements], ['suppliers', t.suppliers], ['orders', t.orders], ['debts', t.debts], ['customers', t.customers], ['staff', t.staff], ['reports', t.reports]];
  items.forEach(([id, label]) => {
    const b = el('button', 'nav-btn' + (state.tab === id ? ' active' : ''), label);
    b.type = 'button';
    b.onclick = () => { state.tab = id; render(); };
    navBar.appendChild(b);
  });
}

function renderBarChart(branches) {
  const ns = 'http://www.w3.org/2000/svg';
  const maxVal = Math.max(1, ...branches.map((b) => b.revenue || 0));
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 560 190');
  svg.setAttribute('style', 'width:100%;height:auto;display:block');
  const w = Math.floor(460 / Math.max(1, branches.length));
  branches.forEach((b, i) => {
    const h = Math.max(8, Math.round(((b.revenue || 0) / maxVal) * 120));
    const x = 44 + i * w;
    const y = 148 - h;
    const bar = document.createElementNS(ns, 'rect');
    bar.setAttribute('x', String(x));
    bar.setAttribute('y', String(y));
    bar.setAttribute('width', String(Math.max(24, w - 24)));
    bar.setAttribute('height', String(h));
    bar.setAttribute('rx', '6');
    bar.setAttribute('fill', 'var(--accent)');
    bar.setAttribute('opacity', i === 0 ? '1' : '0.72');
    svg.appendChild(bar);
    const valLbl = document.createElementNS(ns, 'text');
    valLbl.setAttribute('x', String(x + Math.max(24, w - 24) / 2));
    valLbl.setAttribute('y', String(y - 6));
    valLbl.setAttribute('text-anchor', 'middle');
    valLbl.setAttribute('font-size', '11');
    valLbl.setAttribute('fill', 'var(--text)');
    valLbl.textContent = fmtShort(b.revenue);
    svg.appendChild(valLbl);
    const nameLbl = document.createElementNS(ns, 'text');
    nameLbl.setAttribute('x', String(x + Math.max(24, w - 24) / 2));
    nameLbl.setAttribute('y', '170');
    nameLbl.setAttribute('text-anchor', 'middle');
    nameLbl.setAttribute('font-size', '11');
    nameLbl.setAttribute('fill', 'var(--muted)');
    nameLbl.textContent = b.city;
    svg.appendChild(nameLbl);
  });
  return svg;
}

function renderOverview() {
  const d = state.data;
  const totalRev = d.branches.reduce((a, b) => a + (b.revenue || 0), 0);
  const totalUnits = d.inventory.reduce((a, x) => a + x.qty, 0);
  const totalRec = d.debts.filter((x) => x.kind === 'receivable').reduce((a, x) => a + x.remainingAmount, 0);
  const totalPay = d.debts.filter((x) => x.kind === 'payable').reduce((a, x) => a + x.remainingAmount, 0);

  const kpis = el('div', 'kpi-grid');
  [
    ['Doanh thu toàn chuỗi', fmtShort(totalRev), d.orders.length + ' đơn gần nhất'],
    ['Chi nhánh hoạt động', d.branches.length, d.suppliers.length + ' nhà cung cấp'],
    ['Tồn kho chuỗi (đơn vị)', totalUnits.toLocaleString('vi-VN'), d.products.length + ' SKU hàng tiêu dùng'],
    ['Phải thu khách hàng', fmtShort(totalRec), 'Công nợ bán sỉ'],
    ['Phải trả nhà cung cấp', fmtShort(totalPay), d.movements.length + ' phiếu nhập/xuất'],
  ].forEach(([l, v, s]) => {
    const c = el('div', 'card');
    c.append(el('div', 'kpi-label', l), el('div', 'kpi-val', v), el('div', 'kpi-sub', s));
    kpis.appendChild(c);
  });
  root.appendChild(kpis);

  const grid = el('div', 'two-col');
  const chartCard = el('div', 'card');
  chartCard.appendChild(el('h3', 'card-title', 'So sánh doanh thu theo chi nhánh'));
  chartCard.appendChild(renderBarChart(d.branches));
  grid.appendChild(chartCard);

  const lowCard = el('div', 'card');
  lowCard.appendChild(el('h3', 'card-title', 'Cảnh báo tồn kho dưới ngưỡng'));
  const lows = [];
  d.inventory.forEach((inv) => {
    const p = d.products.find((x) => x.id === inv.productId);
    if (p && inv.qty < p.reorderPoint) lows.push({ b: brName(inv.branchId), p: p.name, qty: inv.qty, rp: p.reorderPoint });
  });
  if (lows.length === 0) lowCard.appendChild(el('div', 'kpi-sub', 'Tất cả chi nhánh đủ định mức tồn kho.'));
  else {
    const ul = el('div'); ul.style.display = 'grid'; ul.style.gap = '8px';
    lows.forEach((l) => {
      const row = el('div');
      row.style.borderBottom = '1px solid var(--border)';
      row.style.paddingBottom = '6px';
      row.append(el('div', '', l.p), el('div', 'status-warn mono', l.b + ' • Còn ' + l.qty + ' / định mức ' + l.rp));
      ul.appendChild(row);
    });
    lowCard.appendChild(ul);
  }
  grid.appendChild(lowCard);
  root.appendChild(grid);
}

function renderBranches() {
  const d = state.data;
  const f = el('form', 'card form-grid');
  const nameIn = el('input', 'input'); nameIn.placeholder = 'Tên chi nhánh mới';
  const cityIn = el('input', 'input'); cityIn.placeholder = 'Tỉnh/TP'; cityIn.value = 'Bình Dương';
  const mgrIn = el('input', 'input'); mgrIn.placeholder = 'Cửa hàng trưởng'; mgrIn.value = 'Nguyễn Văn Hải';
  const go = el('button', 'btn btn-primary', 'Thêm chi nhánh'); go.type = 'submit'; go.disabled = !canManageBranch();
  const wrap = (lbl, inp) => { const w = el('div'); w.append(el('label', 'field-label', lbl), inp); return w; };
  f.append(wrap('Chi nhánh', nameIn), wrap('Khu vực', cityIn), wrap('Phụ trách', mgrIn), go);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const r = await fetch('/api/retail/branches', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nameIn.value, city: cityIn.value, manager: mgrIn.value }) });
    const j = await r.json();
    if (!r.ok) return showMsg('Lỗi: ' + (j.error || 'Không thêm được chi nhánh'));
    showMsg('Đã tạo chi nhánh ' + j.item.name);
    await loadData();
  };
  root.appendChild(f);

  const w = el('div', 'table-wrap'); const t = el('table'); const thead = el('thead'); const hr = el('tr');
  ['Mã', 'Tên chi nhánh', 'Khu vực', 'Quản lý', 'Doanh thu', 'Số đơn', 'Trạng thái'].forEach((h) => hr.appendChild(el('th', '', h)));
  thead.appendChild(hr); const tb = el('tbody');
  d.branches.forEach((b) => {
    const tr = el('tr');
    tr.append(el('td', 'mono', b.id), el('td', '', b.name), el('td', '', b.city), el('td', '', b.manager), el('td', 'mono', fmtVnd(b.revenue)), el('td', 'mono', b.ordersCount), el('td', 'status-ok', b.status));
    tb.appendChild(tr);
  });
  t.append(thead, tb); w.appendChild(t); root.appendChild(w);
}

function renderInventory() {
  const d = state.data;
  const w = el('div', 'table-wrap'); const t = el('table'); const thead = el('thead'); const hr = el('tr');
  hr.append(el('th', '', 'SKU'), el('th', '', 'Sản phẩm'), el('th', '', 'Giá bán'));
  d.branches.forEach((b) => hr.appendChild(el('th', '', b.id)));
  hr.appendChild(el('th', '', 'Tổng chuỗi'));
  thead.appendChild(hr); const tb = el('tbody');
  d.products.forEach((p) => {
    const tr = el('tr');
    tr.append(el('td', 'mono', p.sku), el('td', '', p.name), el('td', 'mono', fmtVnd(p.salePrice)));
    let total = 0;
    d.branches.forEach((b) => {
      const q = getQty(b.id, p.id);
      total += q;
      const td = el('td', 'mono ' + (q < p.reorderPoint ? 'status-warn' : ''), q);
      tr.appendChild(td);
    });
    tr.appendChild(el('td', 'mono', total));
    tb.appendChild(tr);
  });
  t.append(thead, tb); w.appendChild(t); root.appendChild(w);
}

function renderMovements() {
  const d = state.data;
  const f = el('form', 'card form-grid');
  const typeSel = el('select', 'select');
  [['transfer', 'Điều chuyển chi nhánh'], ['import', 'Nhập kho'], ['export', 'Xuất kho']].forEach(([v, l]) => { const o = el('option', '', l); o.value = v; typeSel.appendChild(o); });
  const fromSel = el('select', 'select'); const toSel = el('select', 'select');
  d.branches.forEach((b) => { const o1 = el('option', '', b.name); o1.value = b.id; fromSel.appendChild(o1); const o2 = el('option', '', b.name); o2.value = b.id; toSel.appendChild(o2); });
  if (d.branches[1]) toSel.value = d.branches[1].id;
  const pSel = el('select', 'select');
  d.products.forEach((p) => { const o = el('option', '', p.name); o.value = p.id; pSel.appendChild(o); });
  const qtyIn = el('input', 'input'); qtyIn.type = 'number'; qtyIn.min = '1'; qtyIn.value = '10';
  const go = el('button', 'btn btn-primary', 'Thực hiện phiếu'); go.type = 'submit'; go.disabled = !canMoveStock();
  const wrap = (l, n) => { const c = el('div'); c.append(el('label', 'field-label', l), n); return c; };
  f.append(wrap('Loại phiếu', typeSel), wrap('Từ chi nhánh', fromSel), wrap('Đến chi nhánh', toSel), wrap('Sản phẩm', pSel), wrap('Số lượng', qtyIn), go);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const r = await fetch('/api/retail/movements', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: typeSel.value, fromBranchId: typeSel.value === 'import' ? null : fromSel.value, toBranchId: typeSel.value === 'export' ? null : toSel.value, productId: pSel.value, qty: Number(qtyIn.value), actor: state.role }) });
    const j = await r.json();
    if (!r.ok) return showMsg('Lỗi: ' + (j.error || 'Không thực hiện được phiếu kho'));
    showMsg('Đã ghi nhận phiếu ' + j.item.id + ' (' + j.item.type + ')');
    await loadData();
  };
  root.appendChild(f);

  const w = el('div', 'table-wrap'); const t = el('table'); const thead = el('thead'); const hr = el('tr');
  ['Mã phiếu', 'Loại', 'Từ kho', 'Đến kho', 'Sản phẩm', 'SL', 'Ngày'].forEach((h) => hr.appendChild(el('th', '', h)));
  thead.appendChild(hr); const tb = el('tbody');
  d.movements.forEach((m) => {
    const tr = el('tr');
    tr.append(el('td', 'mono', m.id), el('td', 'mono', m.type), el('td', '', brName(m.fromBranchId)), el('td', '', brName(m.toBranchId)), el('td', '', prodName(m.productId)), el('td', 'mono', m.qty), el('td', 'mono', m.date));
    tb.appendChild(tr);
  });
  t.append(thead, tb); w.appendChild(t); root.appendChild(w);
}

function renderSuppliers() {
  const w = el('div', 'table-wrap'); const t = el('table'); const thead = el('thead'); const hr = el('tr');
  ['Mã', 'Nhà cung cấp', 'Nhóm hàng', 'Lead time', 'Số SKU', 'Công nợ phải trả'].forEach((h) => hr.appendChild(el('th', '', h)));
  thead.appendChild(hr); const tb = el('tbody');
  state.data.suppliers.forEach((s) => {
    const tr = el('tr');
    tr.append(el('td', 'mono', s.id), el('td', '', s.name), el('td', '', s.category), el('td', 'mono', s.leadDays + ' ngày'), el('td', 'mono', s.activeSkus), el('td', 'mono', fmtVnd(s.payable)));
    tb.appendChild(tr);
  });
  t.append(thead, tb); w.appendChild(t); root.appendChild(w);
}

function renderOrders() {
  const d = state.data;
  const f = el('form', 'card form-grid');
  const brSel = el('select', 'select'); d.branches.forEach((b) => { const o = el('option', '', b.name); o.value = b.id; brSel.appendChild(o); });
  const pSel = el('select', 'select'); d.products.forEach((p) => { const o = el('option', '', p.name); o.value = p.id; pSel.appendChild(o); });
  const custIn = el('input', 'input'); custIn.placeholder = 'Khách hàng / Đại lý'; custIn.value = 'Tạp hóa An Phú';
  const qtyIn = el('input', 'input'); qtyIn.type = 'number'; qtyIn.min = '1'; qtyIn.value = '5';
  const paySel = el('select', 'select'); [['paid', 'Đã thanh toán'], ['debt', 'Ghi công nợ']].forEach(([v, l]) => { const o = el('option', '', l); o.value = v; paySel.appendChild(o); });
  const go = el('button', 'btn btn-primary', 'Tạo đơn chi nhánh'); go.type = 'submit'; go.disabled = !canCreateOrder();
  const wrap = (l, n) => { const c = el('div'); c.append(el('label', 'field-label', l), n); return c; };
  f.append(wrap('Chi nhánh', brSel), wrap('Sản phẩm', pSel), wrap('Khách hàng', custIn), wrap('SL', qtyIn), wrap('Thanh toán', paySel), go);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const r = await fetch('/api/retail/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ branchId: brSel.value, productId: pSel.value, customerName: custIn.value, qty: Number(qtyIn.value), paymentMode: paySel.value }) });
    const j = await r.json();
    if (!r.ok) return showMsg('Lỗi: ' + (j.error || 'Không tạo được đơn'));
    showMsg('Đã tạo đơn ' + j.item.id + ' (' + fmtVnd(j.item.total) + ')');
    await loadData();
  };
  root.appendChild(f);

  const w = el('div', 'table-wrap'); const t = el('table'); const thead = el('thead'); const hr = el('tr');
  ['Mã đơn', 'Chi nhánh', 'Khách hàng', 'Sản phẩm', 'SL', 'Tổng tiền', 'Thanh toán', 'Ngày'].forEach((h) => hr.appendChild(el('th', '', h)));
  thead.appendChild(hr); const tb = el('tbody');
  d.orders.forEach((o) => {
    const tr = el('tr');
    tr.append(el('td', 'mono', o.id), el('td', '', brName(o.branchId)), el('td', '', o.customerName), el('td', '', prodName(o.productId)), el('td', 'mono', o.qty), el('td', 'mono', fmtVnd(o.total)), el('td', 'mono', o.paymentMode), el('td', 'mono', o.date));
    tb.appendChild(tr);
  });
  t.append(thead, tb); w.appendChild(t); root.appendChild(w);
}

function renderDebts() {
  const w = el('div', 'table-wrap'); const t = el('table'); const thead = el('thead'); const hr = el('tr');
  ['Mã', 'Loại', 'Đối tác', 'Chi nhánh', 'Còn lại', 'Hạn thanh toán', 'Trạng thái', 'Thao tác'].forEach((h) => hr.appendChild(el('th', '', h)));
  thead.appendChild(hr); const tb = el('tbody');
  state.data.debts.forEach((d) => {
    const tr = el('tr');
    const stCls = d.status === 'paid' ? 'status-ok' : d.status === 'overdue' ? 'status-bad' : 'status-warn';
    const actTd = el('td');
    const btn = el('button', 'btn', 'Thu/Trả 2tr');
    btn.disabled = !canPayDebt() || d.remainingAmount <= 0;
    btn.onclick = async () => {
      const r = await fetch('/api/retail/debts/' + encodeURIComponent(d.id) + '/pay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: Math.min(2000000, d.remainingAmount) }) });
      if (!r.ok) return showMsg('Không cập nhật được công nợ');
      showMsg('Đã ghi nhận thanh toán cho ' + d.id);
      await loadData();
    };
    actTd.appendChild(btn);
    tr.append(el('td', 'mono', d.id), el('td', 'mono', d.kind === 'receivable' ? 'Phải thu' : 'Phải trả'), el('td', '', d.party), el('td', '', brName(d.branchId)), el('td', 'mono', fmtVnd(d.remainingAmount)), el('td', 'mono', d.dueDate), el('td', stCls, d.status), actTd);
    tb.appendChild(tr);
  });
  t.append(thead, tb); w.appendChild(t); root.appendChild(w);
}

function renderCustomers() {
  const w = el('div', 'table-wrap'); const t = el('table'); const thead = el('thead'); const hr = el('tr');
  ['Mã', 'Khách hàng', 'Nhóm', 'Chi nhánh', 'Hạn mức công nợ', 'Số đơn'].forEach((h) => hr.appendChild(el('th', '', h)));
  thead.appendChild(hr); const tb = el('tbody');
  state.data.customers.forEach((c) => {
    const tr = el('tr');
    tr.append(el('td', 'mono', c.id), el('td', '', c.name), el('td', '', c.tier), el('td', '', brName(c.branchId)), el('td', 'mono', fmtVnd(c.debtLimit)), el('td', 'mono', c.ordersCount));
    tb.appendChild(tr);
  });
  t.append(thead, tb); w.appendChild(t); root.appendChild(w);
}

function renderStaff() {
  const w = el('div', 'table-wrap'); const t = el('table'); const thead = el('thead'); const hr = el('tr');
  ['Mã', 'Nhân viên', 'Vai trò', 'Chi nhánh phụ trách', 'Quyền RBAC'].forEach((h) => hr.appendChild(el('th', '', h)));
  thead.appendChild(hr); const tb = el('tbody');
  state.data.staff.forEach((s) => {
    const tr = el('tr');
    tr.append(el('td', 'mono', s.id), el('td', '', s.name), el('td', '', s.roleLabelVi), el('td', '', s.branchId === 'ALL' ? 'Toàn chuỗi' : brName(s.branchId)), el('td', 'mono', s.permissions.join(', ')));
    tb.appendChild(tr);
  });
  t.append(thead, tb); w.appendChild(t); root.appendChild(w);
}

function renderReports() {
  const d = state.data;
  const card = el('div', 'card');
  const head = el('div', 'card-title');
  head.appendChild(el('span', '', 'Báo cáo doanh thu & tồn kho theo từng chi nhánh'));
  const dl = el('a', 'btn btn-primary', I18N[state.lang].csv);
  dl.href = '/api/reports/retail.csv';
  head.appendChild(dl);
  card.appendChild(head);
  card.appendChild(renderBarChart(d.branches));
  root.appendChild(card);

  const w = el('div', 'table-wrap'); const t = el('table'); const thead = el('thead'); const hr = el('tr');
  ['Chi nhánh', 'Khu vực', 'Doanh thu', 'Số đơn', 'Tổng đơn vị tồn kho'].forEach((h) => hr.appendChild(el('th', '', h)));
  thead.appendChild(hr); const tb = el('tbody');
  d.branches.forEach((b) => {
    const units = d.inventory.filter((i) => i.branchId === b.id).reduce((a, x) => a + x.qty, 0);
    const tr = el('tr');
    tr.append(el('td', '', b.name), el('td', '', b.city), el('td', 'mono', fmtVnd(b.revenue)), el('td', 'mono', b.ordersCount), el('td', 'mono', units));
    tb.appendChild(tr);
  });
  t.append(thead, tb); w.appendChild(t); root.appendChild(w);
}

function render() {
  if (!state.data) return;
  renderNav();
  root.replaceChildren();
  if (state.tab === 'overview') renderOverview();
  else if (state.tab === 'branches') renderBranches();
  else if (state.tab === 'inventory') renderInventory();
  else if (state.tab === 'movements') renderMovements();
  else if (state.tab === 'suppliers') renderSuppliers();
  else if (state.tab === 'orders') renderOrders();
  else if (state.tab === 'debts') renderDebts();
  else if (state.tab === 'customers') renderCustomers();
  else if (state.tab === 'staff') renderStaff();
  else if (state.tab === 'reports') renderReports();
}

document.getElementById('lang-btn').onclick = (e) => { state.lang = state.lang === 'vi' ? 'en' : 'vi'; e.target.textContent = state.lang === 'vi' ? 'EN' : 'VI'; render(); };
document.getElementById('theme-btn').onclick = (e) => { state.dark = !state.dark; document.documentElement.classList.toggle('dark', state.dark); e.target.textContent = state.dark ? I18N[state.lang].light : I18N[state.lang].dark; };
document.getElementById('role-select').onchange = (e) => { state.role = e.target.value; showMsg('Đã chuyển vai trò mô phỏng RBAC: ' + state.role); render(); };
loadData();`;

  const testJs = `import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialRetailState, addBranch, applyStockMovement, createBranchOrder, payDebt, buildBranchReportCsv } from '../domain/retailEngine.mjs';
import { createSandboxServer } from '../server.mjs';

test('Retail chain domain: transfer stock, branch order, debt payment, CSV safe', () => {
  const s = createInitialRetailState();
  assert.ok(!JSON.stringify(s).toLowerCase().includes('m\\u1ed9c' + 'bean'));
  const br = addBranch(s, { name: 'Thủ Đức Express', city: 'TP.HCM' });
  assert.ok(br.id);
  const beforeFrom = s.inventory.find((i) => i.branchId === 'CN-HCM01' && i.productId === 'SP-01').qty;
  applyStockMovement(s, { type: 'transfer', fromBranchId: 'CN-HCM01', toBranchId: br.id, productId: 'SP-01', qty: 10 });
  const afterFrom = s.inventory.find((i) => i.branchId === 'CN-HCM01' && i.productId === 'SP-01').qty;
  const afterTo = s.inventory.find((i) => i.branchId === br.id && i.productId === 'SP-01').qty;
  assert.equal(afterFrom, beforeFrom - 10);
  assert.equal(afterTo, 10);
  const ord = createBranchOrder(s, { branchId: 'CN-HCM01', productId: 'SP-01', customerName: 'Tạp hóa Test', qty: 2, paymentMode: 'debt' });
  assert.equal(ord.paymentMode, 'debt');
  const d0 = s.debts[0];
  const paid = payDebt(s, d0.id, d0.remainingAmount);
  assert.equal(paid.status, 'paid');
  assert.ok(buildBranchReportCsv(s).includes('branchId,branchName'));
});

test('Retail chain HTTP API responds cleanly', async () => {
  const srv = createSandboxServer();
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const addr = srv.address();
  try {
    const res = await fetch('http://127.0.0.1:' + addr.port + '/api/retail');
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.branches.length, 4);
    assert.equal(json.suppliers.length, 3);
  } finally {
    await new Promise((r) => srv.close(r));
  }
});`;

  const tables = [
    'branches', 'suppliers', 'products', 'branch_inventory', 'stock_movements',
    'orders', 'debts', 'customers', 'staff', 'audit_logs',
  ];
  const schemaSql = [
    `-- ${spec.productName} (${spec.industryNameVi}) — PostgreSQL + RLS Migration`,
    `-- Multi-tenant isolated schema (retail_chain / FMCG distribution).`,
    ...tables.map((tbl) => `CREATE TABLE IF NOT EXISTS ${tbl} (\n  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),\n  tenant_id UUID NOT NULL,\n  branch_id TEXT,\n  payload JSONB NOT NULL DEFAULT '{}'::jsonb,\n  created_at TIMESTAMPTZ NOT NULL DEFAULT now()\n);\nALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY;\nCREATE POLICY ${tbl}_tenant_isolation ON ${tbl} USING (tenant_id = auth.uid());`),
    '',
  ].join('\n\n');

  const authMd = `# RBAC & RLS Policy — ${spec.productName}

- **tenant_id isolation:** Tất cả 10 bảng nghiệp vụ (${tables.join(', ')}) đều bật \`ROW LEVEL SECURITY\` với chính sách \`tenant_id = auth.uid()\`.
- **Vai trò phân quyền:**
  - \`owner\` (Chủ chuỗi): toàn quyền, thêm chi nhánh, duyệt phát hành, xuất CSV.
  - \`branch_manager\` (Cửa hàng trưởng): tạo đơn, điều chuyển kho, thu/trả công nợ, xem báo cáo chi nhánh.
  - \`warehouse\` (Thủ kho): nhập kho, xuất kho, điều chuyển tồn kho (không sửa đơn hàng/công nợ).
  - \`cashier\` (Thu ngân): tạo đơn bán lẻ, xem tồn kho (chặn nhập/xuất/điều chuyển và công nợ).
`;

  const workerYml = `name: ${slug}-ci-check
on: [workflow_dispatch]
permissions: { contents: read }
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '22' }
      - run: node --check server.mjs && node --test tests/app.test.mjs
`;

  return [
    { relativePath: 'package.json', category: 'config', content: JSON.stringify({ name: `tth-v401-${slug}-demo`, version: '4.0.1', private: true, type: 'module', scripts: { test: 'node --test tests/app.test.mjs' } }, null, 2) },
    { relativePath: 'public/manifest.webmanifest', category: 'config', content: manifest },
    { relativePath: 'domain/retailEngine.mjs', category: 'backend', content: domainJs },
    { relativePath: 'server.mjs', category: 'backend', content: serverJs },
    { relativePath: 'public/index.html', category: 'frontend', content: indexHtml },
    { relativePath: 'public/styles.css', category: 'frontend', content: css },
    { relativePath: 'public/app.js', category: 'frontend', content: appJs },
    { relativePath: 'db/schema.sql', category: 'database', content: schemaSql },
    { relativePath: 'db/AUTH_RBAC.md', category: 'database', content: authMd },
    { relativePath: '.github/workflows/tth-v400-worker.yml', category: 'workflow', content: workerYml },
    { relativePath: 'tests/app.test.mjs', category: 'test', content: testJs },
  ];
}
