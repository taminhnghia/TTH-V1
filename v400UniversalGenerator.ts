/**
 * TIM TECH HUB V4.0 — SUPER MEGA 03/04/05: UNIVERSAL SOFTWARE GENERATION ENGINE
 *
 * Generates genuinely distinct full-stack multi-file web applications tailored
 * to each industry's `V400ProductSpecification`:
 * - `architectural_studio` (Real Estate — Customer Zero A)
 * - `editorial_storefront` (Coffee & Food E-Commerce — Customer Zero B, + F&B/Travel/Marketplace/Media)
 * - `edtech_discovery` (Education & Training Hub — Customer Zero C, + Professional Services)
 * - `operations_command` / `kanban_workspace` (remaining industries from structured entities)
 *
 * Hard security invariants:
 * - Zero `innerHTML`, `eval`, `exec`, or hardcoded secrets in any generated file.
 * - Pure Vietnamese copy in VI mode; clean EN switch.
 * - CSV formula-injection guard on all exports.
 * - Supabase Postgres migration with `ENABLE ROW LEVEL SECURITY` & `tenant_id`.
 */

import type { V400ProductSpecification } from './src/types.ts';
import { V400_VERSION } from './v400IdeaEngine.ts';

export interface V400GeneratedFile {
  relativePath: string;
  category: 'frontend' | 'backend' | 'database' | 'test' | 'docs' | 'config' | 'workflow';
  content: string;
}

function escHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildCssTokens(spec: V400ProductSpecification): string {
  const b = spec.brand;
  const inner = Math.max(4, b.radiusPx - 4);
  return `:root {
  --bg: ${b.lightCanvas};
  --surface: ${b.lightSurface};
  --border: ${b.lightBorder};
  --text: ${b.lightText};
  --muted: ${b.lightMuted};
  --accent: ${b.lightAccent};
  --accent-text: ${b.lightAccentText};
  --radius-outer: ${b.radiusPx}px;
  --radius-inner: ${inner}px;
  --font-display: "${b.displayFont}", Georgia, system-ui, serif;
  --font-body: "${b.bodyFont}", system-ui, -apple-system, sans-serif;
  --font-mono: "${b.monoFont}", ui-monospace, monospace;
}
html.dark {
  --bg: ${b.darkCanvas};
  --surface: ${b.darkSurface};
  --border: ${b.darkBorder};
  --text: ${b.darkText};
  --muted: ${b.darkMuted};
  --accent: ${b.darkAccent};
  --accent-text: ${b.darkAccentText};
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; overflow-x: hidden; background: var(--bg); color: var(--text); font-family: var(--font-body); font-size: 14px; line-height: 1.55; }
img, svg { max-width: 100%; height: auto; display: block; }
button, input, select { font: inherit; }
button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.btn { border: 1px solid var(--border); background: var(--surface); color: var(--text); border-radius: var(--radius-inner); padding: 8px 14px; font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap; transition: opacity 150ms ease; }
.btn:hover { opacity: 0.88; }
.btn-primary { background: var(--accent); color: var(--accent-text); border-color: var(--accent); }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-outer); padding: 16px; min-width: 0; }
.num { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
.muted { color: var(--muted); }
.table-wrap { width: 100%; overflow-x: auto; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-outer); }
table { width: 100%; border-collapse: collapse; font-size: 13px; min-width: 580px; }
th, td { text-align: left; padding: 10px 14px; border-bottom: 1px solid var(--border); }
th { font-size: 11.5px; font-weight: 600; color: var(--muted); }
tr:last-child td { border-bottom: none; }
td.right, th.right { text-align: right; }
.state-msg { padding: 10px 14px; border: 1px solid var(--border); border-radius: var(--radius-inner); background: var(--surface); font-size: 12.5px; color: var(--muted); }
.state-err { color: #b91c1c; border-color: #fecaca; }
.footer-note { padding: 18px 24px 28px; font-size: 11.5px; color: var(--muted); border-top: 1px solid var(--border); margin-top: 12px; }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
`;
}

function buildSqlAndRls(spec: V400ProductSpecification): { schemaSql: string; authMd: string } {
  const tables = spec.entities.map((e) => {
    const colLines = e.fields.map((f) => {
      const sqlType =
        f.type === 'number' ? 'INTEGER NOT NULL DEFAULT 0'
          : f.type === 'currency' ? 'NUMERIC(14,2) NOT NULL DEFAULT 0'
            : f.type === 'boolean' ? 'BOOLEAN NOT NULL DEFAULT false'
              : f.type === 'date' ? 'DATE'
                : 'TEXT NOT NULL DEFAULT \'\'';
      return `  ${f.name.replace(/[^a-zA-Z0-9_]/g, '_')} ${sqlType}`;
    });
    const tName = e.tableName.replace(/[^a-zA-Z0-9_]/g, '_');
    return `CREATE TABLE IF NOT EXISTS public.${tName} (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT true,
${colLines.join(',\n')},
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.${tName} ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ${tName}_tenant_isolation ON public.${tName};
CREATE POLICY ${tName}_tenant_isolation ON public.${tName}
  USING (tenant_id = auth.uid())
  WITH CHECK (tenant_id = auth.uid());`;
  });

  const schemaSql = `-- TIM TECH HUB V${V400_VERSION} — Supabase Postgres Migration
-- Product: ${spec.productName} (${spec.industryNameVi})
-- Status: PROPOSAL ONLY — do not auto-run on production without Owner approval.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

${tables.join('\n\n')}

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY audit_logs_tenant_select ON public.audit_logs FOR SELECT USING (tenant_id = auth.uid());
`;

  const authMd = `# Chính sách Xác thực, Phân quyền (RBAC) & Cô lập dữ liệu (RLS)

- **Sản phẩm:** ${spec.productName} (${spec.industryNameVi})
- **Database mục tiêu:** Supabase Postgres (chính) · Neon Postgres (LAB độc lập)
- **Nguyên tắc:** Mọi bảng dữ liệu đều bật \`ROW LEVEL SECURITY\` và lọc theo \`tenant_id = auth.uid()\`.
- **Vai trò:**
${spec.roles.map((r) => `  - **${r.labelVi}** (\`${r.roleKey}\`): ${r.permissionsVi.join(', ')}.`).join('\n')}
- **Cảnh báo:** Không tắt RLS và không nhúng \`service_role\` key ở trình duyệt.
`;
  return { schemaSql, authMd };
}

function buildWorkerWorkflowYaml(): string {
  return `name: TTH V4.0 Durable Worker (Free Tier Blueprint)
on:
  workflow_dispatch:
    inputs:
      run_id:
        description: "ID phien chay V4.0 can thuc thi"
        required: true
jobs:
  execute-sandbox:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
      - run: node --check server.mjs
      - run: node --test tests/app.test.mjs
`;
}

function buildManifestJson(spec: V400ProductSpecification): string {
  return JSON.stringify(
    {
      name: `${spec.productName} (Demo)`,
      short_name: spec.productName.slice(0, 12),
      description: spec.brand.taglineVi,
      start_url: '/',
      display: 'standalone',
      background_color: spec.brand.lightCanvas,
      theme_color: spec.brand.lightAccent,
    },
    null,
    2
  );
}

// ===========================================================================
// 1. E-COMMERCE / COFFEE & FOOD STOREFRONT (Customer Zero B)
// ===========================================================================
function buildCoffeeEcommerceSeed() {
  return {
    isDemo: true,
    products: [
      { id: 'CF-01', name: 'Cầu Đất Arabica Honey (Demo)', category: 'Cà phê hạt', origin: 'Lâm Đồng', roast: 'Vừa', price: 245000, stock: 48, unit: 'Gói 250g', note: 'Hương hoa trắng, hậu vị mật ong dịu.' },
      { id: 'CF-02', name: 'Đắk Lắk Fine Robusta (Demo)', category: 'Cà phê phin', origin: 'Buôn Ma Thuột', roast: 'Đậm', price: 165000, stock: 72, unit: 'Gói 500g', note: 'Đậm vị sô cô la đen, crema dày.' },
      { id: 'CF-03', name: 'Cold Brew Cam Sả (Demo)', category: 'Đóng chai', origin: 'Xưởng Rang Mộc', roast: 'Nhẹ', price: 78000, stock: 36, unit: 'Chai 330ml', note: 'Ủ lạnh 18 giờ, tươi mát tự nhiên.' },
      { id: 'CF-04', name: 'Hạt Điều Rang Củi (Demo)', category: 'Thực phẩm', origin: 'Bình Phước', roast: 'Rang củi', price: 145000, stock: 60, unit: 'Hộp 250g', note: 'Giòn béo tự nhiên, không phụ gia.' },
      { id: 'CF-05', name: 'Mật Ong Hoa Cà Phê (Demo)', category: 'Thực phẩm', origin: 'Gia Lai', roast: 'Nguyên chất', price: 190000, stock: 29, unit: 'Chai 500ml', note: 'Thu hoạch đầu mùa nắng Tây Nguyên.' },
      { id: 'CF-06', name: 'Bộ Phin Nhôm Anodized (Demo)', category: 'Dụng cụ', origin: 'Việt Nam', roast: 'Thủ công', price: 135000, stock: 22, unit: 'Bộ 1 chiếc', note: 'Lỗ lọc chuẩn chiết xuất đều vị.' },
    ],
    orders: [
      { id: 'DH-101', customer: 'Phạm Hải Đăng (Demo)', itemsCount: 3, total: 555000, status: 'preparing', createdAt: '2026-12-28' },
      { id: 'DH-102', customer: 'Ngô Minh Thư (Demo)', itemsCount: 2, total: 410000, status: 'completed', createdAt: '2026-12-29' },
      { id: 'DH-103', customer: 'Đỗ Quốc Anh (Demo)', itemsCount: 1, total: 165000, status: 'shipping', createdAt: '2026-12-30' },
    ],
    customers: [
      { id: 'KH-01', name: 'Phạm Hải Đăng (Demo)', phone: '0901-000-011', ordersCount: 4, tier: 'Thân thiết' },
      { id: 'KH-02', name: 'Ngô Minh Thư (Demo)', phone: '0901-000-022', ordersCount: 7, tier: 'Vàng' },
      { id: 'KH-03', name: 'Đỗ Quốc Anh (Demo)', phone: '0901-000-033', ordersCount: 2, tier: 'Mới' },
    ],
    promotions: [
      { code: 'MOC10', discountPct: 10, labelVi: 'Giảm 10% đơn đầu tiên', active: true },
      { code: 'FREESHIP', discountPct: 5, labelVi: 'Ưu đãi phí giao 5%', active: true },
    ],
    monthlyRevenueMil: [
      { month: 'T07', revenue: 48 },
      { month: 'T08', revenue: 62 },
      { month: 'T09', revenue: 58 },
      { month: 'T10', revenue: 74 },
      { month: 'T11', revenue: 89 },
      { month: 'T12', revenue: 112 },
    ],
  };
}

function buildEcommerceFiles(spec: V400ProductSpecification): V400GeneratedFile[] {
  const seed = buildCoffeeEcommerceSeed();
  const baseCss = buildCssTokens(spec);
  const styles = `${baseCss}
.store-header { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 14px 24px; background: var(--surface); border-bottom: 1px solid var(--border); }
.brand-mark { font-family: var(--font-display); font-size: 21px; font-weight: 700; white-space: nowrap; flex-shrink: 0; letter-spacing: -0.02em; }
.top-nav { display: flex; align-items: center; gap: 14px; overflow-x: auto; max-width: 100%; min-width: 0; scrollbar-width: none; -webkit-overflow-scrolling: touch; padding-bottom: 2px; }
.top-nav::-webkit-scrollbar { display: none; }
.top-nav button { background: none; border: none; border-bottom: 2px solid transparent; padding: 6px 2px; font-size: 13px; font-weight: 500; color: var(--muted); cursor: pointer; white-space: nowrap; flex-shrink: 0; }
.top-nav button.active { color: var(--text); border-bottom-color: var(--accent); font-weight: 600; }
.header-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.wrap { max-width: 1220px; margin: 0 auto; padding: 20px 24px; display: grid; gap: 20px; min-width: 0; }
.wrap > * { min-width: 0; }
.store-hero { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 24px; align-items: stretch; padding: 24px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-outer); }
.store-hero h1 { margin: 0 0 10px; font-family: var(--font-display); font-size: clamp(26px, 3vw, 38px); line-height: 1.15; text-wrap: balance; }
.store-hero p { margin: 0 0 16px; color: var(--muted); max-width: 56ch; }
.hero-visual { background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-inner); display: flex; align-items: center; justify-content: center; padding: 18px; min-height: 180px; }
.filter-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.cat-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
.cat-tabs button { border: 1px solid var(--border); background: var(--surface); color: var(--muted); border-radius: var(--radius-inner); padding: 6px 12px; font-size: 12px; font-weight: 500; cursor: pointer; white-space: nowrap; }
.cat-tabs button.active { background: var(--accent); color: var(--accent-text); border-color: var(--accent); }
.product-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
.prod-card { display: flex; flex-direction: column; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-outer); overflow: hidden; transition: transform 150ms ease; }
.prod-card:hover { transform: translateY(-2px); }
.prod-art { background: var(--bg); aspect-ratio: 4 / 3; display: flex; align-items: center; justify-content: center; padding: 18px; border-bottom: 1px solid var(--border); }
.prod-body { padding: 14px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
.prod-kicker { font-size: 11px; color: var(--muted); }
.prod-title { margin: 0; font-size: 15.5px; font-weight: 600; }
.prod-note { margin: 0; font-size: 12.5px; color: var(--muted); flex: 1; }
.prod-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 8px; }
.price { font-family: var(--font-mono); font-size: 14.5px; font-weight: 700; font-variant-numeric: tabular-nums; }
.kpi-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.cart-layout { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 16px; }
.cart-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--border); }
.cart-row:last-child { border-bottom: none; }
.qty-ctrl { display: inline-flex; align-items: center; gap: 6px; }
.qty-ctrl button { width: 28px; height: 28px; border: 1px solid var(--border); background: var(--bg); color: var(--text); border-radius: 6px; cursor: pointer; }
.field { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
.input { width: 100%; border: 1px solid var(--border); background: var(--bg); color: var(--text); border-radius: var(--radius-inner); padding: 8px 10px; }
.form-stack { display: grid; gap: 10px; }
@media (max-width: 960px) {
  .store-header { padding: 10px 14px; flex-wrap: wrap; gap: 8px; }
  .top-nav { order: 3; width: 100%; gap: 12px; }
  .top-nav button { font-size: 12.5px; padding: 5px 1px; }
  .wrap { padding: 14px; }
  .store-hero { grid-template-columns: minmax(0, 1fr); padding: 16px; }
  .product-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cart-layout { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 560px) {
  .product-grid { grid-template-columns: minmax(0, 1fr); }
}
`;

  const indexHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(spec.productName)} — Demo</title>
  <meta name="description" content="${escHtml(spec.brand.taglineVi)}" />
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="store-header">
    <span class="brand-mark">${escHtml(spec.productName)}</span>
    <nav class="top-nav" aria-label="Điều hướng cửa hàng">
      <button type="button" data-tab="shop" class="active">Cửa hàng</button>
      <button type="button" data-tab="orders">Đơn hàng</button>
      <button type="button" data-tab="inventory">Tồn kho</button>
      <button type="button" data-tab="customers">Khách hàng</button>
      <button type="button" data-tab="reports">Báo cáo</button>
    </nav>
    <div class="header-actions">
      <button type="button" id="lang-btn" class="btn">EN</button>
      <button type="button" id="theme-btn" class="btn">Tối</button>
      <button type="button" id="cart-btn" class="btn btn-primary">Giỏ (0)</button>
    </div>
  </header>
  <main class="wrap">
    <div id="banner" class="state-msg" hidden></div>
    <section id="app-root"></section>
  </main>
  <footer class="footer-note">
    ${escHtml(spec.productName)} · Dữ liệu DEMO cô lập · Font: ${escHtml(spec.brand.displayFont)} / ${escHtml(spec.brand.bodyFont)} · Không kết nối ROAR Coffee hay thanh toán thật.
  </footer>
  <script type="module" src="./app.js"></script>
</body>
</html>`;

  const domainJs = `export const IS_DEMO_DATA = true;
export function createInitialState() { return ${JSON.stringify(seed, null, 2)}; }
export function calcCartTotal(state, cartItems, promoCode) {
  let subtotal = 0;
  for (const item of cartItems || []) {
    const prod = state.products.find((p) => p.id === item.productId);
    if (prod && item.qty > 0) subtotal += prod.price * Number(item.qty);
  }
  const promo = state.promotions.find((x) => x.active && x.code === String(promoCode || '').trim().toUpperCase());
  const discount = promo ? Math.round((subtotal * promo.discountPct) / 100) : 0;
  return { subtotal, discount, total: Math.max(0, subtotal - discount), appliedCode: promo ? promo.code : null };
}
export function placeCodOrder(state, payload) {
  const customer = String(payload?.customer || '').trim();
  if (customer.length < 2) throw new Error('CUSTOMER_REQUIRED');
  const items = Array.isArray(payload?.items) ? payload.items.filter((x) => x.qty > 0) : [];
  if (!items.length) throw new Error('CART_EMPTY');
  const totals = calcCartTotal(state, items, payload?.promoCode);
  for (const item of items) {
    const prod = state.products.find((p) => p.id === item.productId);
    if (prod) prod.stock = Math.max(0, prod.stock - Number(item.qty));
  }
  const order = {
    id: 'DH-' + String(101 + state.orders.length),
    customer: customer.includes('(Demo)') ? customer : customer + ' (Demo)',
    itemsCount: items.reduce((s, i) => s + Number(i.qty), 0),
    total: totals.total,
    status: 'preparing',
    createdAt: '2026-12-31',
  };
  state.orders = [order, ...state.orders];
  return { order, totals };
}
export function csvSafeCell(v) {
  let s = String(v ?? '');
  if (/^[=+\\-@\\t\\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
export function exportOrdersCsv(state) {
  const head = 'id,customer,itemsCount,total,status,createdAt';
  const rows = state.orders.map((o) => [o.id, o.customer, o.itemsCount, o.total, o.status, o.createdAt].map(csvSafeCell).join(','));
  return [head, ...rows].join('\\n');
}
`;

  const serverJs = `import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInitialState, placeCodOrder, exportOrdersCsv } from './domain/storeEngine.mjs';
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.resolve(ROOT, 'public');
const MIME = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'application/javascript; charset=utf-8', '.webmanifest':'application/manifest+json; charset=utf-8' };
const sendJson = (res, status, data) => { res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'X-Content-Type-Options':'nosniff' }); res.end(JSON.stringify(data)); };
export function createSandboxServer() {
  const state = createInitialState();
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (url.pathname === '/api/health') return sendJson(res, 200, { ok: true, isDemo: true, product: ${JSON.stringify(spec.productName)} });
    if (url.pathname === '/api/store' && req.method === 'GET') return sendJson(res, 200, state);
    if (url.pathname === '/api/orders' && req.method === 'POST') {
      let body = ''; for await (const c of req) body += c;
      try { const result = placeCodOrder(state, JSON.parse(body || '{}')); return sendJson(res, 201, { isDemo: true, ...result }); }
      catch (e) { return sendJson(res, 400, { error: e instanceof Error ? e.message : 'BAD_REQUEST' }); }
    }
    if (url.pathname === '/api/reports/orders.csv') {
      res.writeHead(200, { 'Content-Type':'text/csv; charset=utf-8', 'X-Content-Type-Options':'nosniff' });
      return res.end(exportOrdersCsv(state));
    }
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\\/+/, '');
    if (rel.includes('..')) { res.writeHead(403); return res.end('Forbidden'); }
    const target = path.resolve(PUB, rel);
    if (!target.startsWith(PUB + path.sep) || !fs.existsSync(target)) {
      res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'X-Content-Type-Options':'nosniff' });
      return res.end(fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'));
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(target)] || 'application/octet-stream', 'X-Content-Type-Options':'nosniff' });
    res.end(fs.readFileSync(target));
  });
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const srv = createSandboxServer();
  srv.listen(Number(process.env.PORT || 4102), '127.0.0.1');
}
`;

  const appJs = `const I18N = {
  vi: { shop:'Cửa hàng', orders:'Đơn hàng', inventory:'Tồn kho', customers:'Khách hàng', reports:'Báo cáo', cart:'Giỏ', dark:'Tối', light:'Sáng', heroH:'Cà phê rang mộc & thực phẩm chọn lọc', heroP:'Đặt nhanh thanh toán khi nhận hàng, quản lý tồn kho, khuyến mãi và doanh thu trên cùng một không gian. Dữ liệu DEMO cô lập.', add:'Thêm vào giỏ', all:'Tất cả', checkout:'Đặt hàng COD', emptyCart:'Giỏ hàng chưa có sản phẩm nào.', csv:'Tải CSV đơn hàng' },
  en: { shop:'Storefront', orders:'Orders', inventory:'Inventory', customers:'Customers', reports:'Reports', cart:'Cart', dark:'Dark', light:'Light', heroH:'Small-batch coffee & pantry', heroP:'Fast COD checkout, live inventory deduction, promo codes, and revenue reporting. Isolated DEMO data.', add:'Add to Cart', all:'All', checkout:'Place COD Order', emptyCart:'Your cart is empty.', csv:'Export Orders CSV' },
};
const state = { tab:'shop', cat:'all', lang:'vi', dark:false, data:null, cart:[], promo:'MOC10' };
const root = document.getElementById('app-root');
const banner = document.getElementById('banner');
const fmtVnd = (n) => Number(n || 0).toLocaleString('vi-VN') + 'đ';
const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt !== undefined) x.textContent = String(txt); return x; };
const notify = (msg, err) => { banner.textContent = msg; banner.hidden = !msg; banner.className = err ? 'state-msg state-err' : 'state-msg'; };
const updateCartBtn = () => { const c = state.cart.reduce((s, i) => s + i.qty, 0); document.getElementById('cart-btn').textContent = I18N[state.lang].cart + ' (' + c + ')'; };
function svgEl(ns, tag, attrs) {
  const n = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}
function makeHeroSvg(accent) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = svgEl(ns, 'svg', { viewBox: '0 0 260 150', width: 260, height: 150, role: 'img', 'aria-label': 'Minh họa cà phê rang mộc' });
  s.appendChild(svgEl(ns, 'ellipse', { cx: 130, cy: 132, rx: 92, ry: 10, fill: accent, opacity: '0.12' }));
  // Craft bag
  s.appendChild(svgEl(ns, 'rect', { x: 42, y: 34, width: 68, height: 92, rx: 8, fill: accent, opacity: '0.18', stroke: accent, 'stroke-width': 2 }));
  s.appendChild(svgEl(ns, 'path', { d: 'M48 34 L54 22 L98 22 L104 34 Z', fill: accent, opacity: '0.88' }));
  s.appendChild(svgEl(ns, 'rect', { x: 54, y: 58, width: 44, height: 34, rx: 4, fill: 'var(--surface)', stroke: accent, 'stroke-width': 1.5 }));
  s.appendChild(svgEl(ns, 'circle', { cx: 76, cy: 75, r: 9, fill: accent, opacity: '0.85' }));
  // Vietnamese phin + cup
  s.appendChild(svgEl(ns, 'rect', { x: 134, y: 84, width: 66, height: 40, rx: 12, fill: 'var(--surface)', stroke: accent, 'stroke-width': 2.2 }));
  s.appendChild(svgEl(ns, 'path', { d: 'M200 94 C216 94 216 114 200 114', fill: 'none', stroke: accent, 'stroke-width': 2.2 }));
  s.appendChild(svgEl(ns, 'rect', { x: 128, y: 76, width: 78, height: 8, rx: 4, fill: accent, opacity: '0.9' }));
  s.appendChild(svgEl(ns, 'rect', { x: 142, y: 46, width: 50, height: 30, rx: 4, fill: accent, opacity: '0.25', stroke: accent, 'stroke-width': 1.8 }));
  s.appendChild(svgEl(ns, 'path', { d: 'M152 38 Q148 28 154 20 M167 36 Q163 26 169 18 M182 38 Q178 28 184 20', fill: 'none', stroke: accent, 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: '0.6' }));
  // Coffee beans
  s.appendChild(svgEl(ns, 'ellipse', { cx: 118, cy: 122, rx: 8, ry: 5, fill: accent, opacity: '0.78', transform: 'rotate(-20 118 122)' }));
  s.appendChild(svgEl(ns, 'ellipse', { cx: 132, cy: 128, rx: 7, ry: 4.5, fill: accent, opacity: '0.65', transform: 'rotate(15 132 128)' }));
  return s;
}
function makeProductSvg(productId, accent) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = svgEl(ns, 'svg', { viewBox: '0 0 200 130', width: 200, height: 130, role: 'img', 'aria-label': 'Minh họa sản phẩm' });
  s.appendChild(svgEl(ns, 'ellipse', { cx: 100, cy: 114, rx: 56, ry: 7, fill: accent, opacity: '0.12' }));
  if (productId === 'CF-01') {
    // Arabica bean bag
    s.appendChild(svgEl(ns, 'rect', { x: 64, y: 24, width: 72, height: 86, rx: 9, fill: accent, opacity: '0.16', stroke: accent, 'stroke-width': 2 }));
    s.appendChild(svgEl(ns, 'path', { d: 'M68 24 L74 14 L126 14 L132 24 Z', fill: accent, opacity: '0.88' }));
    s.appendChild(svgEl(ns, 'rect', { x: 76, y: 48, width: 48, height: 34, rx: 4, fill: 'var(--surface)', stroke: accent, 'stroke-width': 1.5 }));
    s.appendChild(svgEl(ns, 'circle', { cx: 100, cy: 65, r: 10, fill: accent, opacity: '0.82' }));
    s.appendChild(svgEl(ns, 'path', { d: 'M97 56 C103 62 97 68 103 74', fill: 'none', stroke: 'var(--surface)', 'stroke-width': 1.6 }));
  } else if (productId === 'CF-02') {
    // Robusta kraft tin/pack
    s.appendChild(svgEl(ns, 'rect', { x: 58, y: 28, width: 84, height: 82, rx: 10, fill: accent, opacity: '0.86' }));
    s.appendChild(svgEl(ns, 'rect', { x: 68, y: 44, width: 64, height: 38, rx: 4, fill: 'var(--surface)', opacity: '0.96' }));
    s.appendChild(svgEl(ns, 'ellipse', { cx: 88, cy: 63, rx: 8, ry: 5, fill: accent, transform: 'rotate(-25 88 63)' }));
    s.appendChild(svgEl(ns, 'ellipse', { cx: 112, cy: 63, rx: 8, ry: 5, fill: accent, transform: 'rotate(25 112 63)' }));
    s.appendChild(svgEl(ns, 'rect', { x: 74, y: 18, width: 52, height: 10, rx: 4, fill: accent, opacity: '0.45' }));
  } else if (productId === 'CF-03') {
    // Cold brew glass bottle
    s.appendChild(svgEl(ns, 'rect', { x: 88, y: 12, width: 24, height: 10, rx: 3, fill: accent }));
    s.appendChild(svgEl(ns, 'path', { d: 'M90 22 L110 22 L116 44 L116 106 Q116 112 110 112 L90 112 Q84 112 84 106 L84 44 Z', fill: accent, opacity: '0.2', stroke: accent, 'stroke-width': 2 }));
    s.appendChild(svgEl(ns, 'rect', { x: 86, y: 58, width: 28, height: 50, rx: 4, fill: accent, opacity: '0.8' }));
    s.appendChild(svgEl(ns, 'rect', { x: 88, y: 66, width: 24, height: 22, rx: 2, fill: 'var(--surface)' }));
    s.appendChild(svgEl(ns, 'circle', { cx: 132, cy: 96, r: 13, fill: accent, opacity: '0.32', stroke: accent, 'stroke-width': 1.5 }));
  } else if (productId === 'CF-04') {
    // Roasted cashew box
    s.appendChild(svgEl(ns, 'rect', { x: 56, y: 42, width: 88, height: 66, rx: 10, fill: accent, opacity: '0.18', stroke: accent, 'stroke-width': 2 }));
    s.appendChild(svgEl(ns, 'rect', { x: 52, y: 34, width: 96, height: 12, rx: 5, fill: accent, opacity: '0.88' }));
    s.appendChild(svgEl(ns, 'path', { d: 'M78 72 C74 58 92 58 90 74 C88 84 80 82 78 72 Z', fill: accent, opacity: '0.82' }));
    s.appendChild(svgEl(ns, 'path', { d: 'M106 78 C104 62 122 62 120 78 C118 88 108 88 106 78 Z', fill: accent, opacity: '0.7' }));
  } else if (productId === 'CF-05') {
    // Wildflower honey jar
    s.appendChild(svgEl(ns, 'rect', { x: 76, y: 24, width: 48, height: 12, rx: 4, fill: accent }));
    s.appendChild(svgEl(ns, 'rect', { x: 66, y: 38, width: 68, height: 70, rx: 18, fill: accent, opacity: '0.26', stroke: accent, 'stroke-width': 2 }));
    s.appendChild(svgEl(ns, 'path', { d: 'M70 56 Q100 66 130 56 L130 92 Q130 104 116 104 L84 104 Q70 104 70 92 Z', fill: accent, opacity: '0.76' }));
    s.appendChild(svgEl(ns, 'rect', { x: 78, y: 66, width: 44, height: 22, rx: 4, fill: 'var(--surface)' }));
  } else {
    // Anodized Vietnamese phin set
    s.appendChild(svgEl(ns, 'rect', { x: 58, y: 98, width: 84, height: 8, rx: 4, fill: accent, opacity: '0.88' }));
    s.appendChild(svgEl(ns, 'rect', { x: 68, y: 44, width: 64, height: 54, rx: 6, fill: accent, opacity: '0.2', stroke: accent, 'stroke-width': 2.2 }));
    s.appendChild(svgEl(ns, 'rect', { x: 64, y: 36, width: 72, height: 8, rx: 4, fill: accent, opacity: '0.88' }));
    s.appendChild(svgEl(ns, 'circle', { cx: 100, cy: 28, r: 6, fill: 'none', stroke: accent, 'stroke-width': 2.2 }));
    s.appendChild(svgEl(ns, 'line', { x1: 78, y1: 68, x2: 122, y2: 68, stroke: accent, 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }));
  }
  return s;
}
function renderShop() {
  const t = I18N[state.lang];
  const hero = el('div', 'store-hero');
  const left = el('div');
  left.append(el('h1', '', t.heroH), el('p', '', t.heroP));
  const cta = el('button', 'btn btn-primary', state.lang === 'vi' ? 'Xem giỏ hàng' : 'Open Cart');
  cta.type = 'button'; cta.onclick = () => { state.tab = 'cart'; render(); };
  left.appendChild(cta);
  const vis = el('div', 'hero-visual'); vis.appendChild(makeHeroSvg('var(--accent)'));
  hero.append(left, vis);
  root.appendChild(hero);

  const cats = [t.all, ...new Set(state.data.products.map((p) => p.category))];
  const bar = el('div', 'filter-bar');
  const tabs = el('div', 'cat-tabs');
  for (const c of cats) {
    const val = c === t.all ? 'all' : c;
    const b = el('button', state.cat === val ? 'active' : '', c);
    b.type = 'button'; b.onclick = () => { state.cat = val; render(); };
    tabs.appendChild(b);
  }
  bar.appendChild(tabs);
  const meta = el('span', 'muted', state.data.promotions.map((p) => p.code + ' (-' + p.discountPct + '%)').join(' · '));
  bar.appendChild(meta);
  root.appendChild(bar);

  const grid = el('div', 'product-grid');
  const items = state.data.products.filter((p) => state.cat === 'all' || p.category === state.cat);
  for (const p of items) {
    const card = el('article', 'prod-card');
    const art = el('div', 'prod-art'); art.appendChild(makeProductSvg(p.id, 'var(--accent)'));
    const body = el('div', 'prod-body');
    body.append(el('div', 'prod-kicker', p.category + ' · ' + p.origin + ' · ' + p.unit), el('h2', 'prod-title', p.name), el('p', 'prod-note', p.note));
    const foot = el('div', 'prod-foot');
    foot.appendChild(el('span', 'price', fmtVnd(p.price)));
    const add = el('button', 'btn btn-primary', t.add);
    add.type = 'button';
    add.onclick = () => {
      const f = state.cart.find((x) => x.productId === p.id);
      if (f) f.qty += 1; else state.cart.push({ productId: p.id, qty: 1 });
      updateCartBtn();
      notify((state.lang === 'vi' ? 'Đã thêm ' : 'Added ') + p.name);
    };
    foot.appendChild(add); body.appendChild(foot);
    card.append(art, body); grid.appendChild(card);
  }
  root.appendChild(grid);
}
function renderCart() {
  const t = I18N[state.lang];
  const layout = el('div', 'cart-layout');
  const left = el('div', 'card');
  left.appendChild(el('h2', '', state.lang === 'vi' ? 'Sản phẩm trong giỏ' : 'Cart Items'));
  if (!state.cart.length) {
    left.appendChild(el('p', 'muted', t.emptyCart));
  } else {
    for (const item of state.cart) {
      const p = state.data.products.find((x) => x.id === item.productId);
      if (!p) continue;
      const row = el('div', 'cart-row');
      row.appendChild(el('div', '', p.name + ' · ' + fmtVnd(p.price)));
      const q = el('div', 'qty-ctrl');
      const m = el('button', '', '-'); m.type = 'button'; m.onclick = () => { item.qty -= 1; state.cart = state.cart.filter((x) => x.qty > 0); updateCartBtn(); render(); };
      const pBtn = el('button', '', '+'); pBtn.type = 'button'; pBtn.onclick = () => { item.qty += 1; updateCartBtn(); render(); };
      q.append(m, el('span', 'num', item.qty), pBtn); row.appendChild(q); left.appendChild(row);
    }
  }
  const right = el('div', 'card');
  const sub = state.cart.reduce((s, i) => { const p = state.data.products.find((x) => x.id === i.productId); return s + (p ? p.price * i.qty : 0); }, 0);
  const pr = state.data.promotions.find((x) => x.active && x.code === state.promo.toUpperCase());
  const disc = pr ? Math.round((sub * pr.discountPct) / 100) : 0;
  const f = el('form', 'form-stack');
  const nameIn = el('input', 'input'); nameIn.placeholder = state.lang === 'vi' ? 'Họ tên nhận hàng (Demo)...' : 'Recipient name (Demo)...';
  const promoIn = el('input', 'input'); promoIn.value = state.promo;
  promoIn.oninput = (e) => { state.promo = e.target.value; };
  f.append(el('div', 'num', 'Tạm tính: ' + fmtVnd(sub) + ' · Giảm: ' + fmtVnd(disc)));
  f.append(el('div', 'price', 'Tổng cộng: ' + fmtVnd(sub - disc)));
  f.append(el('label', 'field', state.lang === 'vi' ? 'Người nhận' : 'Customer'), nameIn, el('label', 'field', state.lang === 'vi' ? 'Mã khuyến mãi (MOC10)' : 'Promo Code (MOC10)'), promoIn);
  const go = el('button', 'btn btn-primary', t.checkout); go.type = 'submit'; f.appendChild(go);
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await fetch('/api/orders', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ customer: nameIn.value, items: state.cart, promoCode: promoIn.value }) });
      const j = await r.json();
      if (!r.ok) { notify(j.error || 'Lỗi đặt hàng', true); return; }
      state.cart = []; updateCartBtn();
      notify((state.lang === 'vi' ? 'Đã tạo đơn ' : 'Created order ') + j.order.id + ' (DEMO)');
      await load(); state.tab = 'orders'; render();
    } catch { notify('Không gửi được đơn hàng.', true); }
  };
  right.appendChild(f); layout.append(left, right); root.appendChild(layout);
}
function renderTable(headers, rows) {
  const wrap = el('div', 'table-wrap'); const tbl = el('table'); const thead = el('thead'); const hr = el('tr');
  headers.forEach((h) => hr.appendChild(el('th', h.r ? 'right' : '', h.l))); thead.appendChild(hr); tbl.appendChild(thead);
  const tb = el('tbody');
  rows.forEach((cells) => { const tr = el('tr'); cells.forEach((c) => tr.appendChild(el('td', c.r ? 'right num' : '', c.v))); tb.appendChild(tr); });
  tbl.appendChild(tb); wrap.appendChild(tbl); return wrap;
}
function renderOrders() {
  root.appendChild(renderTable([{l:'Mã đơn'},{l:'Khách hàng'},{l:'SL',r:1},{l:'Tổng tiền',r:1},{l:'Trạng thái'},{l:'Ngày'}], state.data.orders.map((o) => [{v:o.id},{v:o.customer},{v:o.itemsCount ?? o.items ?? 1,r:1},{v:fmtVnd(o.total),r:1},{v:o.status},{v:o.createdAt ?? o.date ?? ''}])));
}
function renderInventory() {
  root.appendChild(renderTable([{l:'Mã'},{l:'Sản phẩm'},{l:'Danh mục'},{l:'Tồn kho',r:1},{l:'Giá bán',r:1}], state.data.products.map((p) => [{v:p.id},{v:p.name},{v:p.category},{v:p.stock,r:1},{v:fmtVnd(p.price),r:1}])));
}
function renderCustomers() {
  root.appendChild(renderTable([{l:'Mã'},{l:'Khách hàng'},{l:'Điện thoại'},{l:'Số đơn',r:1},{l:'Hạng'}], state.data.customers.map((c) => [{v:c.id},{v:c.name},{v:c.phone},{v:c.ordersCount,r:1},{v:c.tier}])));
}
function renderReports() {
  const strip = el('div', 'kpi-strip');
  const rev = state.data.orders.reduce((s, o) => s + o.total, 0);
  const stock = state.data.products.reduce((s, p) => s + p.stock, 0);
  [['Sản phẩm', state.data.products.length],['Đơn hàng', state.data.orders.length],['Tồn kho', stock],['Doanh thu', fmtVnd(rev)]].forEach(([l,v]) => {
    const c = el('div', 'card'); c.append(el('div','muted',l), el('div','price',v)); strip.appendChild(c);
  });
  root.appendChild(strip);
  const card = el('div', 'card');
  const a = el('a', 'btn btn-primary', I18N[state.lang].csv); a.href = '/api/reports/orders.csv'; a.download = 'don-hang-demo.csv';
  card.append(el('h2','',state.lang === 'vi' ? 'Báo cáo doanh thu 6 tháng (triệu VNĐ)' : '6-Month Revenue (M VND)'), a);
  const ns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox','0 0 480 150'); svg.setAttribute('width','100%'); svg.style.marginTop = '14px';
  const maxV = Math.max(...state.data.monthlyRevenueMil.map((m) => m.revenue), 1);
  state.data.monthlyRevenueMil.forEach((m, i) => {
    const h = Math.round((m.revenue / maxV) * 95); const x = 30 + i * 72; const y = 115 - h;
    const r = document.createElementNS(ns,'rect'); r.setAttribute('x',x); r.setAttribute('y',y); r.setAttribute('width','42'); r.setAttribute('height',h); r.setAttribute('rx','6'); r.setAttribute('fill','var(--accent)'); r.setAttribute('opacity', i === 5 ? '1' : '0.68');
    const lbl = document.createElementNS(ns,'text'); lbl.setAttribute('x', x + 21); lbl.setAttribute('y', 135); lbl.setAttribute('text-anchor','middle'); lbl.setAttribute('fill','var(--muted)'); lbl.setAttribute('font-size','11'); lbl.textContent = m.month;
    const val = document.createElementNS(ns,'text'); val.setAttribute('x', x + 21); val.setAttribute('y', y - 5); val.setAttribute('text-anchor','middle'); val.setAttribute('fill','var(--text)'); val.setAttribute('font-size','11'); val.textContent = String(m.revenue);
    svg.append(r, lbl, val);
  });
  card.appendChild(svg); root.appendChild(card);
}
function render() {
  root.replaceChildren();
  document.querySelectorAll('.top-nav button').forEach((b) => b.classList.toggle('active', b.dataset.tab === state.tab));
  if (!state.data) { root.appendChild(el('div','state-msg','Đang tải cửa hàng...')); return; }
  if (state.tab === 'shop') renderShop();
  else if (state.tab === 'cart') renderCart();
  else if (state.tab === 'orders') renderOrders();
  else if (state.tab === 'inventory') renderInventory();
  else if (state.tab === 'customers') renderCustomers();
  else if (state.tab === 'reports') renderReports();
}
async function load() { state.data = await fetch('/api/store').then((r) => r.json()); }
document.querySelectorAll('.top-nav button').forEach((b) => { b.onclick = () => { state.tab = b.dataset.tab; render(); }; });
document.getElementById('cart-btn').onclick = () => { state.tab = 'cart'; render(); };
document.getElementById('lang-btn').onclick = (e) => { state.lang = state.lang === 'vi' ? 'en' : 'vi'; e.target.textContent = state.lang === 'vi' ? 'EN' : 'VI'; updateCartBtn(); render(); };
document.getElementById('theme-btn').onclick = (e) => { state.dark = !state.dark; document.documentElement.classList.toggle('dark', state.dark); e.target.textContent = state.dark ? I18N[state.lang].light : I18N[state.lang].dark; };
load().then(() => { updateCartBtn(); render(); }).catch(() => notify('Không tải được dữ liệu cửa hàng.', true));
`;

  const testJs = `import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, calcCartTotal, placeCodOrder, csvSafeCell } from '../domain/storeEngine.mjs';
import { createSandboxServer } from '../server.mjs';
test('Ecommerce domain: cart promo calculation, stock deduction & CSV safety', () => {
  const s = createInitialState();
  const c = calcCartTotal(s, [{ productId: 'CF-01', qty: 2 }], 'MOC10');
  assert.equal(c.subtotal, 490000);
  assert.equal(c.discount, 49000);
  const res = placeCodOrder(s, { customer: 'Khách Kiểm Thử', items: [{ productId: 'CF-01', qty: 2 }], promoCode: 'MOC10' });
  assert.equal(res.order.total, 441000);
  assert.equal(s.products.find((p) => p.id === 'CF-01').stock, 46);
  assert.equal(csvSafeCell('=CMD|x'), "\\"'=CMD|x\\"");
});
test('Ecommerce HTTP API health & COD order endpoint', async () => {
  const srv = createSandboxServer();
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  try {
    const h = await (await fetch(base + '/api/health')).json();
    assert.equal(h.ok, true);
    const o = await fetch(base + '/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customer: 'An', items: [{ productId: 'CF-02', qty: 1 }] }) });
    assert.equal(o.status, 201);
  } finally { await new Promise((r) => srv.close(r)); }
});
`;

  const { schemaSql, authMd } = buildSqlAndRls(spec);
  return [
    { relativePath: 'package.json', category: 'config', content: JSON.stringify({ name: 'tth-v400-ecommerce-demo', version: V400_VERSION, private: true, type: 'module', scripts: { start: 'node server.mjs', test: 'node --test tests/app.test.mjs' } }, null, 2) },
    { relativePath: 'public/manifest.webmanifest', category: 'config', content: buildManifestJson(spec) },
    { relativePath: 'domain/storeEngine.mjs', category: 'backend', content: domainJs },
    { relativePath: 'server.mjs', category: 'backend', content: serverJs },
    { relativePath: 'public/index.html', category: 'frontend', content: indexHtml },
    { relativePath: 'public/styles.css', category: 'frontend', content: styles },
    { relativePath: 'public/app.js', category: 'frontend', content: appJs },
    { relativePath: 'db/schema.sql', category: 'database', content: schemaSql },
    { relativePath: 'db/AUTH_RBAC.md', category: 'database', content: authMd },
    { relativePath: '.github/workflows/tth-v400-worker.yml', category: 'workflow', content: buildWorkerWorkflowYaml() },
    { relativePath: 'tests/app.test.mjs', category: 'test', content: testJs },
  ];
}

// ===========================================================================
// 2. EDUCATION & TRAINING HUB (Customer Zero C)
// ===========================================================================
function buildEducationSeed() {
  return {
    isDemo: true,
    courses: [
      { id: 'KH-101', title: 'Lập trình Web Full-Stack TypeScript (Demo)', track: 'Công nghệ', level: 'Cơ bản → Nâng cao', tuition: 4800000, seatsTotal: 25, seatsLeft: 8, campus: 'TP.HCM · Q3', startDate: '2027-01-18' },
      { id: 'KH-102', title: 'Thiết kế UI/UX Hệ thống sản phẩm (Demo)', track: 'Thiết kế', level: 'Thực hành', tuition: 3900000, seatsTotal: 20, seatsLeft: 5, campus: 'Hà Nội · Cầu Giấy', startDate: '2027-01-22' },
      { id: 'KH-103', title: 'Phân tích dữ liệu SQL & Power BI (Demo)', track: 'Dữ liệu', level: 'Cơ bản', tuition: 3200000, seatsTotal: 30, seatsLeft: 14, campus: 'Trực tuyến', startDate: '2027-02-05' },
      { id: 'KH-104', title: 'Tiếng Anh giao tiếp công sở (Demo)', track: 'Ngoại ngữ', level: 'Trung cấp', tuition: 2600000, seatsTotal: 18, seatsLeft: 6, campus: 'Đà Nẵng · Hải Châu', startDate: '2027-02-10' },
      { id: 'KH-105', title: 'Quản trị dự án Agile thực chiến (Demo)', track: 'Quản trị', level: 'Chuyên viên', tuition: 3500000, seatsTotal: 22, seatsLeft: 11, campus: 'Trực tuyến', startDate: '2027-02-15' },
      { id: 'KH-106', title: 'Tự động hóa vận hành doanh nghiệp (Demo)', track: 'Công nghệ', level: 'Nâng cao', tuition: 4200000, seatsTotal: 16, seatsLeft: 4, campus: 'TP.HCM · Thủ Đức', startDate: '2027-02-20' },
    ],
    students: [
      { id: 'HV-01', name: 'Lê Minh Tuấn (Demo)', email: 'tuan.demo@academy.vn', courseId: 'KH-101', progressPct: 72 },
      { id: 'HV-02', name: 'Võ Thanh Hà (Demo)', email: 'ha.demo@academy.vn', courseId: 'KH-102', progressPct: 88 },
      { id: 'HV-03', name: 'Trịnh Gia Bảo (Demo)', email: 'bao.demo@academy.vn', courseId: 'KH-103', progressPct: 45 },
    ],
    enrollments: [
      { id: 'DK-01', studentName: 'Lê Minh Tuấn (Demo)', courseTitle: 'Lập trình Web Full-Stack TypeScript (Demo)', campus: 'TP.HCM · Q3', status: 'confirmed' },
      { id: 'DK-02', studentName: 'Võ Thanh Hà (Demo)', courseTitle: 'Thiết kế UI/UX Hệ thống sản phẩm (Demo)', campus: 'Hà Nội · Cầu Giấy', status: 'confirmed' },
    ],
  };
}

function buildEducationFiles(spec: V400ProductSpecification): V400GeneratedFile[] {
  const seed = buildEducationSeed();
  const baseCss = buildCssTokens(spec);
  const styles = `${baseCss}
.edu-header { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 24px; background: var(--surface); border-bottom: 1px solid var(--border); }
.edu-brand { font-family: var(--font-display); font-size: 20px; font-weight: 700; white-space: nowrap; flex-shrink: 0; }
.edu-nav { display: flex; gap: 6px; overflow-x: auto; max-width: 100%; min-width: 0; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
.edu-nav::-webkit-scrollbar { display: none; }
.edu-nav button { border: 1px solid transparent; background: transparent; color: var(--muted); padding: 7px 12px; border-radius: var(--radius-inner); font-size: 13px; font-weight: 500; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
.edu-nav button.active { background: var(--accent); color: var(--accent-text); }
.edu-wrap { max-width: 1220px; margin: 0 auto; padding: 20px 24px; display: grid; gap: 18px; min-width: 0; }
.edu-wrap > * { min-width: 0; }
.edu-split { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 18px; align-items: start; }
.search-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.search-bar input { flex: 1; min-width: 200px; border: 1px solid var(--border); background: var(--bg); color: var(--text); border-radius: var(--radius-inner); padding: 9px 12px; }
.course-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.course-card { display: flex; flex-direction: column; gap: 8px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-outer); padding: 16px; }
.course-card h3 { margin: 0; font-family: var(--font-display); font-size: 16.5px; line-height: 1.3; }
.meter { height: 6px; border-radius: 99px; background: var(--bg); border: 1px solid var(--border); overflow: hidden; }
.meter > span { display: block; height: 100%; background: var(--accent); }
.side-panel { display: grid; gap: 14px; position: sticky; top: 74px; }
.field { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
.input, .select { width: 100%; border: 1px solid var(--border); background: var(--bg); color: var(--text); border-radius: var(--radius-inner); padding: 8px 10px; }
.kpi-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
@media (max-width: 960px) {
  .edu-header { flex-wrap: wrap; padding: 10px 14px; }
  .edu-nav { order: 3; width: 100%; }
  .edu-wrap { padding: 14px; }
  .edu-split { grid-template-columns: minmax(0, 1fr); }
  .course-list { grid-template-columns: minmax(0, 1fr); }
  .kpi-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .side-panel { position: static; }
}
`;
  const indexHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(spec.productName)} — Demo</title>
  <meta name="description" content="${escHtml(spec.brand.taglineVi)}" />
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="edu-header">
    <span class="edu-brand">${escHtml(spec.productName)}</span>
    <nav class="edu-nav" aria-label="Điều hướng học viện">
      <button type="button" data-tab="discover" class="active">Khóa học</button>
      <button type="button" data-tab="schedules">Lịch học</button>
      <button type="button" data-tab="students">Học viên</button>
      <button type="button" data-tab="reports">Báo cáo</button>
    </nav>
    <div style="display:flex;gap:8px;flex-shrink:0">
      <button type="button" id="lang-btn" class="btn">EN</button>
      <button type="button" id="theme-btn" class="btn">Tối</button>
    </div>
  </header>
  <main class="edu-wrap">
    <div id="banner" class="state-msg" hidden></div>
    <section id="app-root"></section>
  </main>
  <footer class="footer-note">
    ${escHtml(spec.productName)} · Dữ liệu DEMO cô lập · Font: ${escHtml(spec.brand.displayFont)} / ${escHtml(spec.brand.bodyFont)} · Không kết nối dự án Học Hành hiện hữu.
  </footer>
  <script type="module" src="./app.js"></script>
</body>
</html>`;

  const domainJs = `export const IS_DEMO_DATA = true;
export function createInitialState() { return ${JSON.stringify(seed, null, 2)}; }
export function enrollStudent(state, payload) {
  const name = String(payload?.studentName || '').trim();
  const courseId = String(payload?.courseId || '').trim();
  if (name.length < 2) throw new Error('STUDENT_NAME_REQUIRED');
  const course = state.courses.find((c) => c.id === courseId);
  if (!course) throw new Error('COURSE_NOT_FOUND');
  if (course.seatsLeft <= 0) throw new Error('COURSE_FULL');
  course.seatsLeft -= 1;
  const student = { id: 'HV-' + String(state.students.length + 1).padStart(2, '0'), name: name.includes('(Demo)') ? name : name + ' (Demo)', email: String(payload?.email || 'hocvien@demo.vn'), courseId: course.id, progressPct: 0 };
  state.students = [student, ...state.students];
  const enroll = { id: 'DK-' + String(state.enrollments.length + 1).padStart(2, '0'), studentName: student.name, courseTitle: course.title, campus: course.campus, status: 'confirmed' };
  state.enrollments = [enroll, ...state.enrollments];
  return { student, enroll, course };
}
export function csvSafeCell(v) {
  let s = String(v ?? '');
  if (/^[=+\\-@\\t\\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
export function exportEnrollmentsCsv(state) {
  const head = 'id,studentName,courseTitle,campus,status';
  return [head, ...state.enrollments.map((e) => [e.id, e.studentName, e.courseTitle, e.campus, e.status].map(csvSafeCell).join(','))].join('\\n');
}
`;

  const serverJs = `import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInitialState, enrollStudent, exportEnrollmentsCsv } from './domain/eduEngine.mjs';
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.resolve(ROOT, 'public');
const MIME = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'application/javascript; charset=utf-8', '.webmanifest':'application/manifest+json; charset=utf-8' };
const sendJson = (res, status, data) => { res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'X-Content-Type-Options':'nosniff' }); res.end(JSON.stringify(data)); };
export function createSandboxServer() {
  const state = createInitialState();
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (url.pathname === '/api/health') return sendJson(res, 200, { ok: true, isDemo: true, product: ${JSON.stringify(spec.productName)} });
    if (url.pathname === '/api/academy' && req.method === 'GET') return sendJson(res, 200, state);
    if (url.pathname === '/api/enroll' && req.method === 'POST') {
      let body = ''; for await (const c of req) body += c;
      try { return sendJson(res, 201, { isDemo: true, ...enrollStudent(state, JSON.parse(body || '{}')) }); }
      catch (e) { return sendJson(res, 400, { error: e instanceof Error ? e.message : 'BAD_REQUEST' }); }
    }
    if (url.pathname === '/api/reports/enrollments.csv') {
      res.writeHead(200, { 'Content-Type':'text/csv; charset=utf-8', 'X-Content-Type-Options':'nosniff' });
      return res.end(exportEnrollmentsCsv(state));
    }
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\\/+/, '');
    if (rel.includes('..')) { res.writeHead(403); return res.end('Forbidden'); }
    const target = path.resolve(PUB, rel);
    if (!target.startsWith(PUB + path.sep) || !fs.existsSync(target)) {
      res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'X-Content-Type-Options':'nosniff' });
      return res.end(fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'));
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(target)] || 'application/octet-stream', 'X-Content-Type-Options':'nosniff' });
    res.end(fs.readFileSync(target));
  });
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const srv = createSandboxServer();
  srv.listen(Number(process.env.PORT || 4103), '127.0.0.1');
}
`;

  const appJs = `const state = { tab:'discover', lang:'vi', dark:false, q:'', track:'all', selected:'KH-101', data:null };
const root = document.getElementById('app-root');
const banner = document.getElementById('banner');
const fmt = (n) => Number(n || 0).toLocaleString('vi-VN') + 'đ';
const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt !== undefined) x.textContent = String(txt); return x; };
const notify = (m, err) => { banner.textContent = m; banner.hidden = !m; banner.className = err ? 'state-msg state-err' : 'state-msg'; };
function renderTable(headers, rows) {
  const w = el('div', 'table-wrap'); const t = el('table'); const th = el('thead'); const hr = el('tr');
  headers.forEach((h) => hr.appendChild(el('th', h.r ? 'right' : '', h.l))); th.appendChild(hr); t.appendChild(th);
  const tb = el('tbody'); rows.forEach((r) => { const tr = el('tr'); r.forEach((c) => tr.appendChild(el('td', c.r ? 'right num' : '', c.v))); tb.appendChild(tr); });
  t.appendChild(tb); w.appendChild(t); return w;
}
function renderDiscover() {
  const split = el('div', 'edu-split');
  const left = el('div'); left.style.display = 'grid'; left.style.gap = '14px';
  const sbar = el('div', 'search-bar');
  const qIn = el('input'); qIn.value = state.q; qIn.placeholder = state.lang === 'vi' ? 'Tìm khóa học theo tên hoặc cơ sở...' : 'Search courses...';
  qIn.oninput = (e) => { state.q = e.target.value; render(); };
  const sel = el('select', 'select'); sel.style.width = 'auto';
  ['all', ...new Set(state.data.courses.map((c) => c.track))].forEach((tr) => {
    const o = el('option', '', tr === 'all' ? (state.lang === 'vi' ? 'Tất cả lĩnh vực' : 'All tracks') : tr); o.value = tr; if (state.track === tr) o.selected = true; sel.appendChild(o);
  });
  sel.onchange = (e) => { state.track = e.target.value; render(); };
  sbar.append(qIn, sel); left.appendChild(sbar);

  const list = el('div', 'course-list');
  const filtered = state.data.courses.filter((c) => (state.track === 'all' || c.track === state.track) && (!state.q.trim() || (c.title + ' ' + c.campus).toLowerCase().includes(state.q.toLowerCase())));
  if (!filtered.length) { left.appendChild(el('div','state-msg',state.lang === 'vi' ? 'Không tìm thấy khóa học phù hợp.' : 'No matching courses.')); }
  for (const c of filtered) {
    const card = el('article', 'course-card');
    const filled = Math.round(((c.seatsTotal - c.seatsLeft) / c.seatsTotal) * 100);
    card.append(el('div','muted',c.track + ' · ' + c.level + ' · ' + c.campus), el('h3','',c.title), el('div','num',fmt(c.tuition) + ' · Khai giảng ' + c.startDate));
    const meter = el('div','meter'); const bar = el('span'); bar.style.width = filled + '%'; meter.appendChild(bar);
    card.append(meter, el('div','muted','Còn ' + c.seatsLeft + '/' + c.seatsTotal + ' chỗ trống'));
    const pick = el('button','btn ' + (state.selected === c.id ? 'btn-primary' : ''), state.lang === 'vi' ? 'Chọn đăng ký' : 'Select Course');
    pick.type = 'button'; pick.onclick = () => { state.selected = c.id; render(); };
    card.appendChild(pick); list.appendChild(card);
  }
  left.appendChild(list);

  const side = el('div', 'side-panel');
  const formCard = el('div', 'card');
  const activeCourse = state.data.courses.find((c) => c.id === state.selected) || state.data.courses[0];
  formCard.append(el('h3','',state.lang === 'vi' ? 'Đăng ký giữ chỗ (Demo)' : 'Enrollment Form (Demo)'), el('p','muted',activeCourse.title));
  const f = el('form'); f.style.display = 'grid'; f.style.gap = '10px';
  const nIn = el('input','input'); nIn.placeholder = state.lang === 'vi' ? 'Họ tên học viên...' : 'Student name...';
  const eIn = el('input','input'); eIn.placeholder = 'email@demo.vn';
  const sub = el('button','btn btn-primary', state.lang === 'vi' ? 'Xác nhận ghi danh' : 'Confirm Enrollment'); sub.type = 'submit';
  f.append(el('label','field',state.lang === 'vi' ? 'Họ tên' : 'Full Name'), nIn, el('label','field','Email'), eIn, sub);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const r = await fetch('/api/enroll', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ studentName: nIn.value, email: eIn.value, courseId: activeCourse.id }) });
    const j = await r.json();
    if (!r.ok) { notify(j.error || 'Lỗi đăng ký', true); return; }
    notify('Đã ghi danh ' + j.student.name + ' (DEMO)');
    await load(); render();
  };
  formCard.appendChild(f); side.appendChild(formCard);
  split.append(left, side); root.appendChild(split);
}
function renderSchedules() {
  root.appendChild(renderTable([{l:'Mã'},{l:'Khóa học'},{l:'Cơ sở'},{l:'Khai giảng'},{l:'Còn trống',r:1}], state.data.courses.map((c) => [{v:c.id},{v:c.title},{v:c.campus},{v:c.startDate},{v:c.seatsLeft + '/' + c.seatsTotal,r:1}])));
}
function renderStudents() {
  root.appendChild(renderTable([{l:'Mã'},{l:'Học viên'},{l:'Email'},{l:'Khóa học'},{l:'Tiến độ',r:1}], state.data.students.map((s) => [{v:s.id},{v:s.name},{v:s.email},{v:s.courseId},{v:s.progressPct + '%',r:1}])));
}
function renderReports() {
  const row = el('div', 'kpi-row');
  const seats = state.data.courses.reduce((s,c) => s + c.seatsLeft, 0);
  [['Khóa học', state.data.courses.length],['Học viên', state.data.students.length],['Lượt ghi danh', state.data.enrollments.length],['Chỗ còn trống', seats]].forEach(([l,v]) => {
    const c = el('div','card'); c.append(el('div','muted',l), el('div','num',v)); c.lastChild.style.fontSize = '22px'; c.lastChild.style.fontWeight = '700'; row.appendChild(c);
  });
  root.appendChild(row);
  const a = el('a','btn btn-primary', state.lang === 'vi' ? 'Tải CSV đăng ký học' : 'Export Enrollments CSV');
  a.href = '/api/reports/enrollments.csv'; a.download = 'dang-ky-demo.csv'; a.style.justifySelf = 'start';
  root.appendChild(a);
}
function render() {
  root.replaceChildren();
  document.querySelectorAll('.edu-nav button').forEach((b) => b.classList.toggle('active', b.dataset.tab === state.tab));
  if (!state.data) { root.appendChild(el('div','state-msg','Đang tải dữ liệu đào tạo...')); return; }
  if (state.tab === 'discover') renderDiscover();
  else if (state.tab === 'schedules') renderSchedules();
  else if (state.tab === 'students') renderStudents();
  else renderReports();
}
async function load() { state.data = await fetch('/api/academy').then((r) => r.json()); }
document.querySelectorAll('.edu-nav button').forEach((b) => { b.onclick = () => { state.tab = b.dataset.tab; render(); }; });
document.getElementById('lang-btn').onclick = (e) => { state.lang = state.lang === 'vi' ? 'en' : 'vi'; e.target.textContent = state.lang === 'vi' ? 'EN' : 'VI'; render(); };
document.getElementById('theme-btn').onclick = (e) => { state.dark = !state.dark; document.documentElement.classList.toggle('dark', state.dark); e.target.textContent = state.dark ? (state.lang === 'vi' ? 'Sáng' : 'Light') : (state.lang === 'vi' ? 'Tối' : 'Dark'); };
load().then(render).catch(() => notify('Không tải được danh sách khóa học.', true));
`;

  const testJs = `import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, enrollStudent, csvSafeCell } from '../domain/eduEngine.mjs';
import { createSandboxServer } from '../server.mjs';
test('Education domain: enrollment deducts seats & CSV formula safe', () => {
  const s = createInitialState();
  const r = enrollStudent(s, { studentName: 'Học Viên Test', courseId: 'KH-101' });
  assert.equal(r.course.seatsLeft, 7);
  assert.equal(csvSafeCell('=SUM(A1)'), "\\"'=SUM(A1)\\"");
});
test('Education HTTP API health & enroll endpoint', async () => {
  const srv = createSandboxServer();
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  try {
    const h = await (await fetch(base + '/api/health')).json();
    assert.equal(h.ok, true);
    const e = await fetch(base + '/api/enroll', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentName: 'Nam', courseId: 'KH-102' }) });
    assert.equal(e.status, 201);
  } finally { await new Promise((r) => srv.close(r)); }
});
`;

  const { schemaSql, authMd } = buildSqlAndRls(spec);
  return [
    { relativePath: 'package.json', category: 'config', content: JSON.stringify({ name: 'tth-v400-education-demo', version: V400_VERSION, private: true, type: 'module', scripts: { start: 'node server.mjs', test: 'node --test tests/app.test.mjs' } }, null, 2) },
    { relativePath: 'public/manifest.webmanifest', category: 'config', content: buildManifestJson(spec) },
    { relativePath: 'domain/eduEngine.mjs', category: 'backend', content: domainJs },
    { relativePath: 'server.mjs', category: 'backend', content: serverJs },
    { relativePath: 'public/index.html', category: 'frontend', content: indexHtml },
    { relativePath: 'public/styles.css', category: 'frontend', content: styles },
    { relativePath: 'public/app.js', category: 'frontend', content: appJs },
    { relativePath: 'db/schema.sql', category: 'database', content: schemaSql },
    { relativePath: 'db/AUTH_RBAC.md', category: 'database', content: authMd },
    { relativePath: '.github/workflows/tth-v400-worker.yml', category: 'workflow', content: buildWorkerWorkflowYaml() },
    { relativePath: 'tests/app.test.mjs', category: 'test', content: testJs },
  ];
}

// ===========================================================================
// 3. V4.1 UNIVERSAL CUSTOM FULL-STACK APP ENGINE (any industry beyond 20 templates)
// ===========================================================================
function buildGenericSpecFiles(spec: V400ProductSpecification): V400GeneratedFile[] {
  const entities = spec.entities.length > 0
    ? spec.entities
    : [{
        id: 'records',
        tableName: 'records',
        labelVi: 'Bản ghi nghiệp vụ',
        labelEn: 'Operational Records',
        fields: [
          { name: 'title', type: 'text' as const, labelVi: 'Tiêu đề', labelEn: 'Title' },
          { name: 'owner', type: 'text' as const, labelVi: 'Phụ trách', labelEn: 'Owner' },
          { name: 'amount', type: 'currency' as const, labelVi: 'Giá trị', labelEn: 'Amount' },
          { name: 'status', type: 'status' as const, labelVi: 'Trạng thái', labelEn: 'Status' },
        ],
      }];

  const prefix = spec.productName.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'APP';
  const seedCollections: Record<string, Array<Record<string, unknown>>> = {};
  entities.forEach((ent, eIdx) => {
    const labelBase = ent.labelVi;
    seedCollections[ent.tableName] = [
      { id: `${prefix}-${eIdx + 1}01`, title: `${labelBase} mẫu A (Demo)`, owner: 'Điều phối chính', amount: 1250000 + eIdx * 450000, status: 'active', updatedAt: '2027-01-02' },
      { id: `${prefix}-${eIdx + 1}02`, title: `${labelBase} mẫu B (Demo)`, owner: 'Chuyên viên', amount: 890000 + eIdx * 320000, status: 'pending', updatedAt: '2027-01-02' },
      { id: `${prefix}-${eIdx + 1}03`, title: `${labelBase} mẫu C (Demo)`, owner: 'Kiểm soát', amount: 2150000 + eIdx * 600000, status: 'completed', updatedAt: '2027-01-01' },
    ];
  });

  const seed = {
    isDemo: true,
    productName: spec.productName,
    industryNameVi: spec.industryNameVi,
    industryNameEn: spec.industryNameEn,
    entities: entities.map((e) => ({ id: e.id, tableName: e.tableName, labelVi: e.labelVi, labelEn: e.labelEn })),
    roles: spec.roles,
    workflowsVi: spec.workflowsVi,
    collections: seedCollections,
  };

  const baseCss = buildCssTokens(spec);
  const styles = `${baseCss}
.univ-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 24px; background: var(--surface); border-bottom: 1px solid var(--border); position: sticky; top: 0; z-index: 10; }
.brand-row { display: flex; align-items: center; gap: 10px; min-width: 0; }
.brand-mark { width: 34px; height: 34px; border-radius: var(--radius-inner); background: var(--accent); color: var(--accent-text); display: grid; place-items: center; font-family: var(--font-display); font-weight: 700; font-size: 16px; flex-shrink: 0; }
.controls-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.nav-tabs { display: flex; gap: 4px; overflow-x: auto; padding: 0 24px; background: var(--surface); border-bottom: 1px solid var(--border); scrollbar-width: none; }
.nav-tabs::-webkit-scrollbar { display: none; }
.tab-btn { border: none; background: transparent; color: var(--muted); padding: 11px 12px; font-size: 13px; font-weight: 600; cursor: pointer; border-bottom: 2px solid transparent; white-space: nowrap; }
.tab-btn.active { color: var(--accent); border-bottom-color: var(--accent); }
.univ-wrap { max-width: 1280px; margin: 0 auto; padding: 20px 24px; display: grid; gap: 16px; }
.kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.kpi-val { font-size: 24px; font-weight: 700; margin-top: 4px; }
.split-grid { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 14px; }
.form-grid { display: grid; grid-template-columns: 2fr 1.2fr 1fr auto; gap: 8px; align-items: center; }
.input, select { border: 1px solid var(--border); background: var(--bg); color: var(--text); border-radius: var(--radius-inner); padding: 8px 10px; font-size: 13px; min-width: 0; }
.pill-stat { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 6px; border: 1px solid var(--border); display: inline-block; }
.stat-active { color: #047857; border-color: #6ee7b7; }
.stat-pending { color: #b45309; border-color: #fcd34d; }
.stat-completed { color: #1d4ed8; border-color: #93c5fd; }
.wf-item { padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius-inner); background: var(--bg); font-size: 13px; }
@media (max-width: 900px) { .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .split-grid { grid-template-columns: minmax(0, 1fr); } .form-grid { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 640px) { .univ-header { padding: 12px 14px; } .nav-tabs { padding: 0 10px; } .univ-wrap { padding: 14px; } }
`;

  const indexHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(spec.productName)} — ${escHtml(spec.industryNameVi)} (DEMO)</title>
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="univ-header">
    <div class="brand-row">
      <div class="brand-mark">${escHtml(prefix.slice(0, 1))}</div>
      <div style="min-width:0">
        <div style="font-family:var(--font-display);font-size:18px;font-weight:700;line-height:1.2">${escHtml(spec.productName)}</div>
        <div id="brand-sub" class="muted" style="font-size:11.5px">${escHtml(spec.industryNameVi)} • Dữ liệu DEMO cô lập</div>
      </div>
    </div>
    <div class="controls-row">
      <select id="role-select" aria-label="Role">
        ${spec.roles.map((r) => `<option value="${escHtml(r.roleKey)}">${escHtml(r.labelVi)}</option>`).join('')}
      </select>
      <button type="button" id="lang-btn" class="btn">EN</button>
      <button type="button" id="theme-btn" class="btn">Tối</button>
    </div>
  </header>
  <nav id="nav-tabs" class="nav-tabs" aria-label="Navigation"></nav>
  <main class="univ-wrap"><section id="root"></section></main>
  <footer class="footer-note">${escHtml(spec.productName)} · ${escHtml(spec.brand.taglineVi)} · Dữ liệu DEMO cô lập, không kết nối dự án hiện hữu.</footer>
  <script type="module" src="./app.js"></script>
</body>
</html>`;

  const domainJs = `export function createInitialState() {
  return ${JSON.stringify(seed, null, 2)};
}

export function safeCsvCell(value) {
  let s = String(value ?? '');
  if (/^[=+\\-@\\t\\r]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}

export function addEntityRecord(state, tableName, payload) {
  const list = state.collections[tableName];
  if (!Array.isArray(list)) throw new Error('UNKNOWN_ENTITY');
  const title = String(payload?.title || '').trim();
  if (title.length < 2) throw new Error('TITLE_REQUIRED');
  const owner = String(payload?.owner || 'Vận hành').trim().slice(0, 60);
  const amount = Math.max(0, Number(payload?.amount) || 0);
  const rec = {
    id: tableName.slice(0, 3).toUpperCase() + '-' + (list.length + 101),
    title: title.slice(0, 120),
    owner,
    amount,
    status: 'active',
    updatedAt: new Date().toISOString().slice(0, 10),
  };
  state.collections[tableName] = [rec, ...list];
  return rec;
}

export function advanceEntityStatus(state, tableName, recordId) {
  const list = state.collections[tableName];
  if (!Array.isArray(list)) throw new Error('UNKNOWN_ENTITY');
  const item = list.find((r) => r.id === recordId);
  if (!item) throw new Error('RECORD_NOT_FOUND');
  const nextMap = { pending: 'active', active: 'completed', completed: 'active' };
  item.status = nextMap[item.status] || 'active';
  item.updatedAt = new Date().toISOString().slice(0, 10);
  return item;
}

export function buildSummaryCsv(state) {
  const rows = [['entity', 'id', 'title', 'owner', 'amount', 'status', 'updatedAt']];
  for (const [table, items] of Object.entries(state.collections)) {
    for (const r of items) {
      rows.push([table, r.id, r.title, r.owner, r.amount, r.status, r.updatedAt]);
    }
  }
  return rows.map((row) => row.map(safeCsvCell).join(',')).join('\\n');
}
`;

  const serverJs = `import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInitialState, addEntityRecord, advanceEntityStatus, buildSummaryCsv } from './domain/appEngine.mjs';

const PUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'public');
const SEC_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' };

export function createSandboxServer() {
  const state = createInitialState();
  return http.createServer(async (req, res) => {
    const u = new URL(req.url || '/', 'http://127.0.0.1');
    if (u.pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json', ...SEC_HEADERS });
      return res.end(JSON.stringify({ ok: true, isDemo: true, product: state.productName }));
    }
    if (u.pathname === '/api/records' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json', ...SEC_HEADERS });
      return res.end(JSON.stringify(state));
    }
    if (u.pathname === '/api/records' && req.method === 'POST') {
      let body = '';
      for await (const chunk of req) body += chunk;
      try {
        const parsed = JSON.parse(body || '{}');
        const table = parsed.tableName || state.entities[0].tableName;
        const item = addEntityRecord(state, table, parsed);
        res.writeHead(201, { 'Content-Type': 'application/json', ...SEC_HEADERS });
        return res.end(JSON.stringify({ item, state }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json', ...SEC_HEADERS });
        return res.end(JSON.stringify({ error: e instanceof Error ? e.message : 'BAD_REQUEST' }));
      }
    }
    if (u.pathname === '/api/records/advance' && req.method === 'POST') {
      let body = '';
      for await (const chunk of req) body += chunk;
      try {
        const parsed = JSON.parse(body || '{}');
        const item = advanceEntityStatus(state, parsed.tableName, parsed.id);
        res.writeHead(200, { 'Content-Type': 'application/json', ...SEC_HEADERS });
        return res.end(JSON.stringify({ item, state }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json', ...SEC_HEADERS });
        return res.end(JSON.stringify({ error: e instanceof Error ? e.message : 'BAD_REQUEST' }));
      }
    }
    if (u.pathname === '/api/reports/export.csv' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="export.csv"', ...SEC_HEADERS });
      return res.end(buildSummaryCsv(state));
    }
    const rel = u.pathname === '/' ? 'index.html' : u.pathname.replace(/^\\/+/, '');
    const t = path.resolve(PUB, rel);
    if (!t.startsWith(PUB + path.sep) || !fs.existsSync(t)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...SEC_HEADERS });
      return res.end(fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'));
    }
    const mime = rel.endsWith('.css') ? 'text/css' : rel.endsWith('.js') ? 'application/javascript' : rel.endsWith('.webmanifest') ? 'application/json' : 'text/html; charset=utf-8';
    res.writeHead(200, { 'Content-Type': mime, ...SEC_HEADERS });
    res.end(fs.readFileSync(t));
  });
}
`;

  const appJs = `const root = document.getElementById('root');
const navTabs = document.getElementById('nav-tabs');
const roleSelect = document.getElementById('role-select');
const langBtn = document.getElementById('lang-btn');
const themeBtn = document.getElementById('theme-btn');
const brandSub = document.getElementById('brand-sub');

let state = null;
let dark = false;
let lang = 'vi';
let activeTab = 'overview';
let role = roleSelect?.value || 'owner';
let search = '';
let notice = '';

const I18N = {
  vi: {
    overview: 'Tổng quan',
    workflows: 'Quy trình',
    rbac: 'Phân quyền',
    reports: 'Báo cáo',
    totalRecs: 'Tổng bản ghi',
    active: 'Đang xử lý',
    pending: 'Chờ duyệt',
    completed: 'Hoàn tất',
    chartTitle: 'Phân bổ bản ghi theo phân hệ',
    addPlaceholder: 'Nhập tên bản ghi mới...',
    ownerPlaceholder: 'Người phụ trách',
    amountPlaceholder: 'Giá trị (VND)',
    addBtn: 'Thêm mới',
    searchPlaceholder: 'Tìm theo tên hoặc mã...',
    advance: 'Chuyển trạng thái',
    exportCsv: 'Xuất CSV an toàn',
    readOnlyHint: 'Vai trò hiện tại chỉ có quyền xem dữ liệu.',
    empty: 'Chưa có dữ liệu khớp bộ lọc.',
    sub: (n) => n + ' • Dữ liệu DEMO cô lập',
  },
  en: {
    overview: 'Overview',
    workflows: 'Workflows',
    rbac: 'RBAC Roles',
    reports: 'Reports',
    totalRecs: 'Total Records',
    active: 'Active',
    pending: 'Pending',
    completed: 'Completed',
    chartTitle: 'Record Distribution by Module',
    addPlaceholder: 'Enter new record title...',
    ownerPlaceholder: 'Owner',
    amountPlaceholder: 'Amount (VND)',
    addBtn: 'Add Record',
    searchPlaceholder: 'Search by title or code...',
    advance: 'Advance Status',
    exportCsv: 'Export Safe CSV',
    readOnlyHint: 'Current role has read-only access.',
    empty: 'No matching records found.',
    sub: (n) => n + ' • Isolated DEMO Workspace',
  },
};

const t = () => I18N[lang];
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = String(text);
  return node;
};
const fmtMoney = (v) => Number(v || 0).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US') + ' đ';
const canWrite = () => role !== 'viewer' && role !== 'cashier';

function renderChart() {
  const box = el('div', 'card');
  box.appendChild(el('div', '', t().chartTitle));
  const svgNS = 'http://www.w3.org/2000/svg';
  const entries = state.entities.map((e) => ({
    label: lang === 'vi' ? e.labelVi : e.labelEn,
    count: (state.collections[e.tableName] || []).length,
  }));
  const maxVal = Math.max(1, ...entries.map((x) => x.count));
  const svg = document.createElementNS(svgNS, 'svg');
  const w = Math.max(320, entries.length * 110);
  svg.setAttribute('viewBox', '0 0 ' + w + ' 170');
  svg.style.width = '100%';
  svg.style.marginTop = '12px';
  entries.forEach((item, i) => {
    const bw = Math.min(64, Math.floor((w - 40) / entries.length) - 18);
    const x = 24 + i * ((w - 40) / entries.length);
    const bh = Math.round((item.count / maxVal) * 96);
    const y = 120 - bh;
    const rect = document.createElementNS(svgNS, 'rect');
    rect.setAttribute('x', String(x));
    rect.setAttribute('y', String(y));
    rect.setAttribute('width', String(bw));
    rect.setAttribute('height', String(bh));
    rect.setAttribute('rx', '6');
    rect.setAttribute('fill', i === 0 ? 'var(--accent)' : '#64748b');
    svg.appendChild(rect);
    const valTxt = document.createElementNS(svgNS, 'text');
    valTxt.setAttribute('x', String(x + bw / 2));
    valTxt.setAttribute('y', String(y - 6));
    valTxt.setAttribute('text-anchor', 'middle');
    valTxt.setAttribute('font-size', '11');
    valTxt.setAttribute('fill', 'var(--text)');
    valTxt.textContent = String(item.count);
    svg.appendChild(valTxt);
    const lblTxt = document.createElementNS(svgNS, 'text');
    lblTxt.setAttribute('x', String(x + bw / 2));
    lblTxt.setAttribute('y', '142');
    lblTxt.setAttribute('text-anchor', 'middle');
    lblTxt.setAttribute('font-size', '11');
    lblTxt.setAttribute('fill', 'var(--muted)');
    lblTxt.textContent = item.label.slice(0, 14);
    svg.appendChild(lblTxt);
  });
  box.appendChild(svg);
  return box;
}

function renderTabs() {
  navTabs.replaceChildren();
  const defs = [
    { id: 'overview', label: t().overview },
    ...state.entities.map((e) => ({ id: e.tableName, label: lang === 'vi' ? e.labelVi : e.labelEn })),
    { id: 'workflows', label: t().workflows },
    { id: 'rbac', label: t().rbac },
    { id: 'reports', label: t().reports },
  ];
  defs.forEach((d) => {
    const btn = el('button', 'tab-btn' + (activeTab === d.id ? ' active' : ''), d.label);
    btn.type = 'button';
    btn.onclick = () => { activeTab = d.id; render(); };
    navTabs.appendChild(btn);
  });
}

function renderOverview() {
  const all = Object.values(state.collections).flat();
  const kpis = el('div', 'kpi-grid');
  [
    [t().totalRecs, all.length],
    [t().active, all.filter((r) => r.status === 'active').length],
    [t().pending, all.filter((r) => r.status === 'pending').length],
    [t().completed, all.filter((r) => r.status === 'completed').length],
  ].forEach(([label, val]) => {
    const c = el('div', 'card');
    c.append(el('div', 'muted', label), el('div', 'kpi-val num', val));
    kpis.appendChild(c);
  });
  root.appendChild(kpis);
  const split = el('div', 'split-grid');
  split.appendChild(renderChart());
  const wfCard = el('div', 'card');
  wfCard.appendChild(el('div', '', t().workflows));
  const wfList = el('div', '');
  wfList.style.display = 'grid';
  wfList.style.gap = '8px';
  wfList.style.marginTop = '12px';
  state.workflowsVi.forEach((w) => wfList.appendChild(el('div', 'wf-item', w)));
  wfCard.appendChild(wfList);
  split.appendChild(wfCard);
  root.appendChild(split);
}

function renderEntityTab(tableName) {
  const rows = state.collections[tableName] || [];
  const form = el('form', 'card form-grid');
  const titleInp = el('input', 'input'); titleInp.placeholder = t().addPlaceholder;
  const ownerInp = el('input', 'input'); ownerInp.placeholder = t().ownerPlaceholder;
  const amtInp = el('input', 'input'); amtInp.type = 'number'; amtInp.min = '0'; amtInp.placeholder = t().amountPlaceholder;
  const submitBtn = el('button', 'btn btn-primary', t().addBtn); submitBtn.type = 'submit';
  submitBtn.disabled = !canWrite();
  form.append(titleInp, ownerInp, amtInp, submitBtn);
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!canWrite()) return;
    const res = await fetch('/api/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableName, title: titleInp.value, owner: ownerInp.value, amount: Number(amtInp.value || 0) }),
    });
    if (res.ok) {
      const payload = await res.json();
      state = payload.state;
      notice = lang === 'vi' ? 'Đã thêm bản ghi mới (DEMO).' : 'Record created (DEMO).';
      render();
    }
  };
  root.appendChild(form);
  if (!canWrite()) {
    root.appendChild(el('div', 'state-msg', t().readOnlyHint));
  }
  const searchInp = el('input', 'input');
  searchInp.placeholder = t().searchPlaceholder;
  searchInp.value = search;
  searchInp.oninput = (e) => { search = e.target.value; render(); };
  root.appendChild(searchInp);

  const filtered = rows.filter((r) => !search.trim() || (r.id + ' ' + r.title + ' ' + r.owner).toLowerCase().includes(search.toLowerCase()));
  const wrap = el('div', 'table-wrap');
  const tbl = el('table');
  const thead = el('thead');
  const hr = el('tr');
  ['ID', lang === 'vi' ? 'Nội dung' : 'Title', lang === 'vi' ? 'Phụ trách' : 'Owner', lang === 'vi' ? 'Giá trị' : 'Amount', lang === 'vi' ? 'Trạng thái' : 'Status', ''].forEach((h) => hr.appendChild(el('th', '', h)));
  thead.appendChild(hr); tbl.appendChild(thead);
  const tb = el('tbody');
  if (filtered.length === 0) {
    const tr = el('tr'); const td = el('td', 'muted', t().empty); td.colSpan = 6; tr.appendChild(td); tb.appendChild(tr);
  } else {
    filtered.forEach((r) => {
      const tr = el('tr');
      const stBadge = el('span', 'pill-stat stat-' + r.status, r.status);
      const stTd = el('td'); stTd.appendChild(stBadge);
      const actBtn = el('button', 'btn', t().advance);
      actBtn.type = 'button';
      actBtn.disabled = !canWrite();
      actBtn.onclick = async () => {
        const res = await fetch('/api/records/advance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tableName, id: r.id }),
        });
        if (res.ok) { state = (await res.json()).state; render(); }
      };
      const actTd = el('td', 'right'); actTd.appendChild(actBtn);
      tr.append(el('td', 'num', r.id), el('td', '', r.title), el('td', '', r.owner), el('td', 'num', fmtMoney(r.amount)), stTd, actTd);
      tb.appendChild(tr);
    });
  }
  tbl.appendChild(tb); wrap.appendChild(tbl); root.appendChild(wrap);
}

function render() {
  if (!state) return;
  brandSub.textContent = t().sub(lang === 'vi' ? state.industryNameVi : state.industryNameEn);
  renderTabs();
  root.replaceChildren();
  if (notice) root.appendChild(el('div', 'state-msg', notice));
  if (activeTab === 'overview') {
    renderOverview();
  } else if (activeTab === 'workflows') {
    const c = el('div', 'card'); c.appendChild(el('div', '', t().workflows));
    state.workflowsVi.forEach((w) => { const item = el('div', 'wf-item', w); item.style.marginTop = '8px'; c.appendChild(item); });
    root.appendChild(c);
  } else if (activeTab === 'rbac') {
    const w = el('div', 'table-wrap'); const tbl = el('table'); const tb = el('tbody');
    state.roles.forEach((r) => { const tr = el('tr'); tr.append(el('td', 'num', r.roleKey), el('td', '', r.labelVi), el('td', '', r.permissionsVi.join(', '))); tb.appendChild(tr); });
    tbl.appendChild(tb); w.appendChild(tbl); root.appendChild(w);
  } else if (activeTab === 'reports') {
    const c = el('div', 'card');
    const a = el('a', 'btn btn-primary', t().exportCsv);
    a.href = './api/reports/export.csv';
    a.setAttribute('download', 'export.csv');
    c.appendChild(a);
    root.appendChild(c);
  } else {
    renderEntityTab(activeTab);
  }
}

langBtn.onclick = () => { lang = lang === 'vi' ? 'en' : 'vi'; langBtn.textContent = lang === 'vi' ? 'EN' : 'VI'; render(); };
themeBtn.onclick = () => { dark = !dark; document.documentElement.classList.toggle('dark', dark); themeBtn.textContent = dark ? (lang === 'vi' ? 'Sáng' : 'Light') : (lang === 'vi' ? 'Tối' : 'Dark'); };
roleSelect.onchange = (e) => { role = e.target.value; notice = (lang === 'vi' ? 'Chuyển vai trò RBAC: ' : 'RBAC role: ') + role; render(); };

fetch('./api/records').then((r) => r.json()).then((d) => { state = d; render(); });
`;

  const testJs = `import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createInitialState, addEntityRecord, advanceEntityStatus, buildSummaryCsv, safeCsvCell } from '../domain/appEngine.mjs';
import { createSandboxServer } from '../server.mjs';

test('Universal custom app domain CRUD, status transition & safe CSV', () => {
  const s = createInitialState();
  const table = s.entities[0].tableName;
  const before = s.collections[table].length;
  const created = addEntityRecord(s, table, { title: 'Test item', owner: 'Lead', amount: 500000 });
  assert.equal(s.collections[table].length, before + 1);
  assert.equal(created.status, 'active');
  const advanced = advanceEntityStatus(s, table, created.id);
  assert.equal(advanced.status, 'completed');
  assert.ok(safeCsvCell('=CMD()').includes("'=CMD()"));
  const csv = buildSummaryCsv(s);
  assert.ok(csv.includes('Test item'));
});

test('Universal custom app HTTP API health, records & CSV safety', async () => {
  const srv = createSandboxServer();
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const port = srv.address().port;
    const h = await fetch('http://127.0.0.1:' + port + '/api/health');
    assert.equal(h.status, 200);
    assert.equal(h.headers.get('x-content-type-options'), 'nosniff');
    const list = await fetch('http://127.0.0.1:' + port + '/api/records');
    assert.equal(list.status, 200);
    const data = await list.json();
    assert.ok(data.collections && Object.keys(data.collections).length >= 2);
  } finally {
    srv.close();
  }
});
`;

  const { schemaSql, authMd } = buildSqlAndRls(spec);
  return [
    { relativePath: 'package.json', category: 'config', content: JSON.stringify({ name: `tth-v410-${spec.industryId}-app`, version: '4.1.0', private: true, type: 'module', scripts: { test: 'node --test tests/app.test.mjs' } }, null, 2) },
    { relativePath: 'public/manifest.webmanifest', category: 'config', content: buildManifestJson(spec) },
    { relativePath: 'domain/appEngine.mjs', category: 'backend', content: domainJs },
    { relativePath: 'server.mjs', category: 'backend', content: serverJs },
    { relativePath: 'public/index.html', category: 'frontend', content: indexHtml },
    { relativePath: 'public/styles.css', category: 'frontend', content: styles },
    { relativePath: 'public/app.js', category: 'frontend', content: appJs },
    { relativePath: 'db/schema.sql', category: 'database', content: schemaSql },
    { relativePath: 'db/AUTH_RBAC.md', category: 'database', content: authMd },
    { relativePath: '.github/workflows/tth-v400-worker.yml', category: 'workflow', content: buildWorkerWorkflowYaml() },
    { relativePath: 'tests/app.test.mjs', category: 'test', content: testJs },
  ];
}

// ===========================================================================
// Dispatcher across all 20 industries
// ===========================================================================
import { buildGeneratedSandboxApp } from './realEstateAppTemplate.ts';
import { generateBrandIdentity, generateDesignSystem } from './designEngine.ts';
import { buildFoodDiscoveryFiles, buildFoodDiscoverySeed } from './v400FoodDiscoveryGenerator.ts';
import { buildPortfolioFiles, buildPortfolioSeed } from './v400PortfolioGenerator.ts';
import { buildRetailChainFiles, buildRetailChainSeed } from './v400RetailChainGenerator.ts';

export function buildUniversalAppFiles(spec: V400ProductSpecification): V400GeneratedFile[] {
  if (spec.layoutArchetype === 'personal_portfolio') return buildPortfolioFiles(spec);
  if (spec.layoutArchetype === 'food_discovery') return buildFoodDiscoveryFiles(spec, buildCssTokens(spec));
  if (spec.industryId === 'retail_chain') {
    return buildRetailChainFiles(spec);
  }
  if (spec.industryId === 'ecommerce' || spec.industryId === 'fnb' || spec.industryId === 'marketplace') {
    return buildEcommerceFiles(spec);
  }
  if (spec.industryId === 'education') {
    return buildEducationFiles(spec);
  }
  if (spec.industryId === 'realestate') {
    const brandKit = generateBrandIdentity({ idea: spec.idea, projectName: spec.productName, industryId: 'realestate' });
    const designSystem = generateDesignSystem(brandKit);
    const base = buildGeneratedSandboxApp({ idea: spec.idea, brandKit, designSystem, version: V400_VERSION, isRealEstate: true });
    const { schemaSql, authMd } = buildSqlAndRls(spec);
    return [
      ...base.filter((f) => f.relativePath !== 'db/schema.sql' && f.relativePath !== 'db/AUTH_RLS_POLICY.md').map((f) => {
        let content = f.content;
        if (f.relativePath === 'public/index.html') {
          content = content.replaceAll('VietEstate Pulse', escHtml(spec.productName));
        } else if (f.relativePath === 'public/styles.css') {
          content += `\n.nav { scrollbar-width: none; -webkit-overflow-scrolling: touch; gap: 6px !important; }\n.nav::-webkit-scrollbar { display: none; }\n@media (max-width: 640px) { .nav button { padding: 7px 10px !important; font-size: 12px !important; } }\n`;
        }
        return {
          relativePath: f.relativePath,
          category: f.category,
          content,
        };
      }),
      { relativePath: 'public/manifest.webmanifest', category: 'config', content: buildManifestJson(spec) },
      { relativePath: 'db/schema.sql', category: 'database', content: schemaSql },
      { relativePath: 'db/AUTH_RBAC.md', category: 'database', content: authMd },
      { relativePath: '.github/workflows/tth-v400-worker.yml', category: 'workflow', content: buildWorkerWorkflowYaml() },
    ];
  }
  return buildGenericSpecFiles(spec);
}

export function buildPreviewSeedForSpec(spec: V400ProductSpecification): Record<string, unknown> {
  if (spec.layoutArchetype === 'personal_portfolio') return buildPortfolioSeed();
  if (spec.layoutArchetype === 'food_discovery') return buildFoodDiscoverySeed();
  if (spec.industryId === 'retail_chain') {
    return buildRetailChainSeed(spec);
  }
  if (spec.industryId === 'ecommerce' || spec.industryId === 'fnb' || spec.industryId === 'marketplace') {
    return buildCoffeeEcommerceSeed();
  }
  if (spec.industryId === 'education') {
    return buildEducationSeed();
  }
  if (spec.industryId === 'realestate') {
    return {
      isDemo: true,
      projects: [
        { id: 'PRJ-01', name: 'Thủ Thiêm Riverfront (Demo)', city: 'TP.HCM', segment: 'Cao cấp', totalUnits: 320, soldUnits: 248, avgPriceMilPerSqm: 148, status: 'Đang mở bán' },
        { id: 'PRJ-02', name: 'Tây Hồ Heritage (Demo)', city: 'Hà Nội', segment: 'Hạng sang', totalUnits: 180, soldUnits: 126, avgPriceMilPerSqm: 132, status: 'Đang mở bán' },
        { id: 'PRJ-03', name: 'Sơn Trà Bayline (Demo)', city: 'Đà Nẵng', segment: 'Nghỉ dưỡng', totalUnits: 240, soldUnits: 152, avgPriceMilPerSqm: 86, status: 'Sắp bàn giao' },
        { id: 'PRJ-04', name: 'Bình Dương Metro Park (Demo)', city: 'Bình Dương', segment: 'Trung cấp', totalUnits: 420, soldUnits: 344, avgPriceMilPerSqm: 44, status: 'Đang mở bán' },
      ],
      units: [
        { id: 'U-101', projectId: 'PRJ-01', code: 'TT-A1204', bedrooms: 2, areaSqm: 78, priceBillion: 11.4, status: 'available' },
        { id: 'U-102', projectId: 'PRJ-01', code: 'TT-B0802', bedrooms: 3, areaSqm: 112, priceBillion: 16.9, status: 'reserved' },
        { id: 'U-103', projectId: 'PRJ-02', code: 'TH-C1501', bedrooms: 3, areaSqm: 126, priceBillion: 17.2, status: 'sold' },
      ],
      customers: [
        { id: 'CUS-01', name: 'Nguyễn Minh Quân (Demo)', phone: '0900-000-001', city: 'TP.HCM', tier: 'VIP', budgetBillion: 15.0 },
        { id: 'CUS-02', name: 'Trần Thảo Vy (Demo)', phone: '0900-000-002', city: 'Hà Nội', tier: 'Investor', budgetBillion: 18.5 },
      ],
      transactions: [
        { id: 'TX-01', projectId: 'PRJ-01', unitCode: 'TT-B0802', customerName: 'Nguyễn Minh Quân (Demo)', amountBillion: 16.9, stage: 'deposit', month: '2026-10' },
        { id: 'TX-02', projectId: 'PRJ-02', unitCode: 'TH-C1501', customerName: 'Trần Thảo Vy (Demo)', amountBillion: 17.2, stage: 'completed', month: '2026-12' },
      ],
      monthlyTrend: [
        { month: 'T07', volumeBillion: 142, absorptionPct: 58 },
        { month: 'T08', volumeBillion: 168, absorptionPct: 62 },
        { month: 'T09', volumeBillion: 159, absorptionPct: 60 },
        { month: 'T10', volumeBillion: 194, absorptionPct: 67 },
        { month: 'T11', volumeBillion: 221, absorptionPct: 72 },
        { month: 'T12', volumeBillion: 248, absorptionPct: 75 },
      ],
    };
  }
  const entities = spec.entities.length > 0
    ? spec.entities
    : [{
        id: 'records',
        tableName: 'records',
        labelVi: 'Bản ghi nghiệp vụ',
        labelEn: 'Operational Records',
        fields: [],
      }];
  const prefix = spec.productName.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'APP';
  const collections: Record<string, Array<Record<string, unknown>>> = {};
  entities.forEach((ent, eIdx) => {
    collections[ent.tableName] = [
      { id: `${prefix}-${eIdx + 1}01`, title: `${ent.labelVi} mẫu A (Demo)`, owner: 'Điều phối chính', amount: 1250000 + eIdx * 450000, status: 'active', updatedAt: '2027-01-02' },
      { id: `${prefix}-${eIdx + 1}02`, title: `${ent.labelVi} mẫu B (Demo)`, owner: 'Chuyên viên', amount: 890000 + eIdx * 320000, status: 'pending', updatedAt: '2027-01-02' },
      { id: `${prefix}-${eIdx + 1}03`, title: `${ent.labelVi} mẫu C (Demo)`, owner: 'Kiểm soát', amount: 2150000 + eIdx * 600000, status: 'completed', updatedAt: '2027-01-01' },
    ];
  });
  return {
    isDemo: true,
    productName: spec.productName,
    industryNameVi: spec.industryNameVi,
    industryNameEn: spec.industryNameEn,
    entities: entities.map((e) => ({ id: e.id, tableName: e.tableName, labelVi: e.labelVi, labelEn: e.labelEn })),
    roles: spec.roles,
    workflowsVi: spec.workflowsVi,
    collections,
    records: collections[entities[0].tableName],
  };
}
