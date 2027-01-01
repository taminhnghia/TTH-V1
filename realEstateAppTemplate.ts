/**
 * Generates a real, complete, interactive, multi-file web application strictly
 * inside the isolated V3.9.2 sandbox directory, translating the V3.9.1
 * DesignBrandKit + DesignSystemSpec directly into working CSS/HTML/JS/Node code.
 *
 * ZERO mutations to NESTRA or any existing TIM project.
 * ALL seed records are explicitly marked as DEMO data.
 */

import type { DesignBrandKit, DesignSystemSpec } from './src/types.ts';

export interface GeneratedAppFile {
  relativePath: string;
  category: 'frontend' | 'backend' | 'database' | 'test' | 'docs' | 'config';
  content: string;
}

export const CUSTOMER_ZERO_REAL_ESTATE_IDEA =
  'Tạo web app quản lý thị trường bất động sản Việt Nam, giao diện Premium, hỗ trợ quản lý dự án, căn hộ, khách hàng, giao dịch, biểu đồ thị trường và báo cáo quản trị.';

function safeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildGeneratedSandboxApp(params: {
  idea: string;
  brandKit: DesignBrandKit;
  designSystem: DesignSystemSpec;
  version: string;
  isRealEstate: boolean;
}): GeneratedAppFile[] {
  const { brandKit, designSystem, version, isRealEstate } = params;
  const appTitle = isRealEstate ? 'VietEstate Pulse — Demo' : `${brandKit.productName} — Demo`;
  const appSubtitleVi = isRealEstate
    ? 'Quản lý thị trường bất động sản Việt Nam · Dữ liệu DEMO cô lập'
    : `Ứng dụng mẫu chuẩn Design System ${brandKit.industryNameVi} · Dữ liệu DEMO cô lập`;

  const domainModule = buildDomainModuleJs(appTitle, isRealEstate);
  const serverModule = buildServerModuleJs(appTitle);
  const indexHtml = buildIndexHtml(appTitle, appSubtitleVi, brandKit, isRealEstate);
  const stylesCss = buildStylesCss(designSystem);
  const clientAppJs = buildClientAppJs(appTitle, isRealEstate);
  const dbSchemaSql = buildDbSchemaSql(isRealEstate);
  const authRlsMd = buildAuthRlsPolicyMd(appTitle);
  const appTestJs = buildAppTestJs(appTitle);
  const pkgJson = JSON.stringify(
    {
      name: isRealEstate ? 'tth-sandbox-vietestate-demo' : 'tth-sandbox-app-demo',
      version,
      private: true,
      type: 'module',
      scripts: {
        start: 'node server.mjs',
        test: 'node --test tests/app.test.mjs',
      },
      engines: { node: '>=22.0.0' },
    },
    null,
    2
  );
  const readmeMd = `# ${appTitle}\n\n` +
    `> **Lưu ý:** Ứng dụng được sinh trong sandbox cô lập bởi **TIM TECH HUB V${version}**. Không sửa đổi NESTRA hay bất kỳ dự án hiện hữu nào. Toàn bộ số liệu là **Dữ liệu Demo**.\n\n` +
    `- **Ngành thiết kế:** ${brandKit.industryNameVi} (\`${brandKit.industryId}\`)\n` +
    `- **Typography:** ${brandKit.typography.displayFont} / ${brandKit.typography.bodyFont} / ${brandKit.typography.monoFont}\n` +
    `- **Palette (Light):** Canvas \`${brandKit.lightPalette.canvas}\` · Surface \`${brandKit.lightPalette.surface}\` · Accent \`${brandKit.lightPalette.accent}\`\n` +
    `- **Palette (Dark):** Canvas \`${brandKit.darkPalette.canvas}\` · Surface \`${brandKit.darkPalette.surface}\` · Accent \`${brandKit.darkPalette.accent}\`\n\n` +
    `## Chạy cục bộ\n\n\`\`\`bash\nnpm test\nnpm start\n\`\`\`\n`;

  return [
    { relativePath: 'package.json', category: 'config', content: pkgJson },
    { relativePath: 'README.md', category: 'docs', content: readmeMd },
    { relativePath: 'domain/marketEngine.mjs', category: 'backend', content: domainModule },
    { relativePath: 'server.mjs', category: 'backend', content: serverModule },
    { relativePath: 'public/index.html', category: 'frontend', content: indexHtml },
    { relativePath: 'public/styles.css', category: 'frontend', content: stylesCss },
    { relativePath: 'public/app.js', category: 'frontend', content: clientAppJs },
    { relativePath: 'db/schema.sql', category: 'database', content: dbSchemaSql },
    { relativePath: 'db/AUTH_RLS_POLICY.md', category: 'database', content: authRlsMd },
    { relativePath: 'tests/app.test.mjs', category: 'test', content: appTestJs },
  ];
}

function buildDomainModuleJs(appTitle: string, isRealEstate: boolean): string {
  const initialProjects = isRealEstate
    ? [
        { id: 'PRJ-01', name: 'Thủ Thiêm Riverfront (Demo)', city: 'TP.HCM', segment: 'Cao cấp', totalUnits: 320, soldUnits: 248, avgPriceMilPerSqm: 148, status: 'Đang mở bán' },
        { id: 'PRJ-02', name: 'Tây Hồ Heritage (Demo)', city: 'Hà Nội', segment: 'Hạng sang', totalUnits: 180, soldUnits: 126, avgPriceMilPerSqm: 132, status: 'Đang mở bán' },
        { id: 'PRJ-03', name: 'Sơn Trà Bayline (Demo)', city: 'Đà Nẵng', segment: 'Nghỉ dưỡng', totalUnits: 240, soldUnits: 152, avgPriceMilPerSqm: 86, status: 'Sắp bàn giao' },
        { id: 'PRJ-04', name: 'Bình Dương Metro Park (Demo)', city: 'Bình Dương', segment: 'Trung cấp', totalUnits: 420, soldUnits: 344, avgPriceMilPerSqm: 44, status: 'Đang mở bán' },
      ]
    : [
        { id: 'PRJ-01', name: `${appTitle} Core (Demo)`, city: 'TP.HCM', segment: 'Tiêu chuẩn', totalUnits: 120, soldUnits: 84, avgPriceMilPerSqm: 38, status: 'Đang hoạt động' },
        { id: 'PRJ-02', name: `${appTitle} Studio (Demo)`, city: 'Hà Nội', segment: 'Nâng cao', totalUnits: 90, soldUnits: 61, avgPriceMilPerSqm: 52, status: 'Đang mở rộng' },
      ];

  return `// Pure ESM domain engine — ZERO external dependencies, DEMO data clearly marked.
export const IS_DEMO_DATA = true;

export function createInitialState() {
  return {
    isDemo: true,
    projects: ${JSON.stringify(initialProjects, null, 4)},
    units: [
      { id: 'U-101', projectId: 'PRJ-01', code: 'TT-A1204', bedrooms: 2, areaSqm: 78, priceBillion: 11.4, status: 'available' },
      { id: 'U-102', projectId: 'PRJ-01', code: 'TT-B0802', bedrooms: 3, areaSqm: 112, priceBillion: 16.9, status: 'reserved' },
      { id: 'U-103', projectId: 'PRJ-02', code: 'TH-C1501', bedrooms: 3, areaSqm: 126, priceBillion: 17.2, status: 'sold' },
      { id: 'U-104', projectId: 'PRJ-03', code: 'ST-D0609', bedrooms: 1, areaSqm: 52, priceBillion: 4.5, status: 'available' },
      { id: 'U-105', projectId: 'PRJ-04', code: 'BD-E0412', bedrooms: 2, areaSqm: 68, priceBillion: 3.1, status: 'sold' },
      { id: 'U-106', projectId: 'PRJ-04', code: 'BD-E0905', bedrooms: 2, areaSqm: 70, priceBillion: 3.2, status: 'available' },
    ],
    customers: [
      { id: 'CUS-01', name: 'Nguyễn Minh Quân (Demo)', phone: '0900-000-001', city: 'TP.HCM', tier: 'VIP', budgetBillion: 15.0 },
      { id: 'CUS-02', name: 'Trần Thảo Vy (Demo)', phone: '0900-000-002', city: 'Hà Nội', tier: 'Investor', budgetBillion: 18.5 },
      { id: 'CUS-03', name: 'Lê Hoàng Nam (Demo)', phone: '0900-000-003', city: 'Đà Nẵng', tier: 'Buyer', budgetBillion: 5.2 },
    ],
    transactions: [
      { id: 'TX-01', projectId: 'PRJ-01', unitCode: 'TT-B0802', customerName: 'Nguyễn Minh Quân (Demo)', amountBillion: 16.9, stage: 'deposit', month: '2026-10' },
      { id: 'TX-02', projectId: 'PRJ-02', unitCode: 'TH-C1501', customerName: 'Trần Thảo Vy (Demo)', amountBillion: 17.2, stage: 'signed', month: '2026-11' },
      { id: 'TX-03', projectId: 'PRJ-04', unitCode: 'BD-E0412', customerName: 'Lê Hoàng Nam (Demo)', amountBillion: 3.1, stage: 'completed', month: '2026-12' },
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

export function computePortfolioSummary(state) {
  const projects = Array.isArray(state?.projects) ? state.projects : [];
  const units = Array.isArray(state?.units) ? state.units : [];
  const transactions = Array.isArray(state?.transactions) ? state.transactions : [];
  const totalUnits = projects.reduce((s, p) => s + Number(p.totalUnits || 0), 0);
  const soldUnits = projects.reduce((s, p) => s + Number(p.soldUnits || 0), 0);
  const totalRevenueBillion = Number(
    transactions.reduce((s, t) => s + Number(t.amountBillion || 0), 0).toFixed(2)
  );
  const avgPriceMilPerSqm = projects.length
    ? Math.round(projects.reduce((s, p) => s + Number(p.avgPriceMilPerSqm || 0), 0) / projects.length)
    : 0;
  return {
    isDemo: true,
    projectCount: projects.length,
    totalUnits,
    soldUnits,
    absorptionRatePct: totalUnits > 0 ? Math.round((soldUnits / totalUnits) * 100) : 0,
    availableUnitCount: units.filter((u) => u.status === 'available').length,
    customerCount: Array.isArray(state?.customers) ? state.customers.length : 0,
    transactionCount: transactions.length,
    totalRevenueBillion,
    avgPriceMilPerSqm,
  };
}

export function addProject(state, payload) {
  const name = String(payload?.name || '').trim();
  const city = String(payload?.city || '').trim();
  const segment = String(payload?.segment || 'Trung cấp').trim();
  const totalUnits = Number(payload?.totalUnits);
  const avgPriceMilPerSqm = Number(payload?.avgPriceMilPerSqm);
  if (name.length < 2) throw new Error('PROJECT_NAME_REQUIRED');
  if (city.length < 2) throw new Error('CITY_REQUIRED');
  if (!Number.isFinite(totalUnits) || totalUnits <= 0 || totalUnits > 50000) throw new Error('INVALID_TOTAL_UNITS');
  if (!Number.isFinite(avgPriceMilPerSqm) || avgPriceMilPerSqm <= 0) throw new Error('INVALID_PRICE');
  const id = 'PRJ-' + String(state.projects.length + 1).padStart(2, '0');
  const record = {
    id,
    name: name.includes('(Demo)') ? name : name + ' (Demo)',
    city,
    segment,
    totalUnits: Math.round(totalUnits),
    soldUnits: 0,
    avgPriceMilPerSqm: Math.round(avgPriceMilPerSqm),
    status: 'Đang mở bán',
  };
  state.projects = [record, ...state.projects];
  return record;
}

export function updateUnitStatus(state, unitId, nextStatus) {
  const allowed = new Set(['available', 'reserved', 'sold']);
  if (!allowed.has(nextStatus)) throw new Error('INVALID_UNIT_STATUS');
  const unit = state.units.find((u) => u.id === unitId);
  if (!unit) throw new Error('UNIT_NOT_FOUND');
  unit.status = nextStatus;
  return unit;
}

export function addTransaction(state, payload) {
  const unitCode = String(payload?.unitCode || '').trim();
  const customerName = String(payload?.customerName || '').trim();
  const amountBillion = Number(payload?.amountBillion);
  const stage = ['deposit', 'signed', 'completed'].includes(payload?.stage) ? payload.stage : 'deposit';
  if (!unitCode || !customerName) throw new Error('TRANSACTION_FIELDS_REQUIRED');
  if (!Number.isFinite(amountBillion) || amountBillion <= 0) throw new Error('INVALID_AMOUNT');
  const tx = {
    id: 'TX-' + String(state.transactions.length + 1).padStart(2, '0'),
    projectId: String(payload?.projectId || 'PRJ-01'),
    unitCode,
    customerName: customerName.includes('(Demo)') ? customerName : customerName + ' (Demo)',
    amountBillion: Number(amountBillion.toFixed(2)),
    stage,
    month: String(payload?.month || '2026-12'),
  };
  state.transactions = [tx, ...state.transactions];
  const matched = state.units.find((u) => u.code === unitCode);
  if (matched) matched.status = stage === 'completed' || stage === 'signed' ? 'sold' : 'reserved';
  return tx;
}

export function csvSafeCell(value) {
  let s = String(value ?? '');
  if (/^[=+\\-@\\t\\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

export function exportTransactionsCsv(state) {
  const header = ['id', 'projectId', 'unitCode', 'customerName', 'amountBillion', 'stage', 'month'].join(',');
  const rows = state.transactions.map((t) =>
    [t.id, t.projectId, t.unitCode, t.customerName, t.amountBillion, t.stage, t.month].map(csvSafeCell).join(',')
  );
  return [header, ...rows].join('\\n');
}
`;
}

function buildServerModuleJs(appTitle: string): string {
  return `import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addProject,
  addTransaction,
  computePortfolioSummary,
  createInitialState,
  exportTransactionsCsv,
  updateUnitStatus,
} from './domain/marketEngine.mjs';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(ROOT_DIR, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 65536) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

export function createSandboxServer() {
  const state = createInitialState();

  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const method = req.method || 'GET';

    try {
      if (method === 'GET' && url.pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, app: ${JSON.stringify(appTitle)}, isDemo: true });
      }
      if (method === 'GET' && url.pathname === '/api/summary') {
        return sendJson(res, 200, { summary: computePortfolioSummary(state), monthlyTrend: state.monthlyTrend });
      }
      if (method === 'GET' && url.pathname === '/api/projects') {
        return sendJson(res, 200, { isDemo: true, projects: state.projects });
      }
      if (method === 'POST' && url.pathname === '/api/projects') {
        const body = await readJsonBody(req);
        const created = addProject(state, body);
        return sendJson(res, 201, { project: created, summary: computePortfolioSummary(state) });
      }
      if (method === 'GET' && url.pathname === '/api/units') {
        return sendJson(res, 200, { isDemo: true, units: state.units });
      }
      if (method === 'PATCH' && url.pathname.startsWith('/api/units/')) {
        const id = decodeURIComponent(url.pathname.slice('/api/units/'.length));
        const body = await readJsonBody(req);
        const updated = updateUnitStatus(state, id, body.status);
        return sendJson(res, 200, { unit: updated, summary: computePortfolioSummary(state) });
      }
      if (method === 'GET' && url.pathname === '/api/customers') {
        return sendJson(res, 200, { isDemo: true, customers: state.customers });
      }
      if (method === 'GET' && url.pathname === '/api/transactions') {
        return sendJson(res, 200, { isDemo: true, transactions: state.transactions });
      }
      if (method === 'POST' && url.pathname === '/api/transactions') {
        const body = await readJsonBody(req);
        const created = addTransaction(state, body);
        return sendJson(res, 201, { transaction: created, summary: computePortfolioSummary(state) });
      }
      if (method === 'GET' && url.pathname === '/api/reports/export.csv') {
        const csv = exportTransactionsCsv(state);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="demo-transactions.csv"',
          'X-Content-Type-Options': 'nosniff',
        });
        return res.end(csv);
      }

      // Safe static file resolution strictly inside PUBLIC_DIR
      const reqRel = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\\/+/, '');
      const resolved = path.resolve(PUBLIC_DIR, reqRel);
      if (!resolved.startsWith(PUBLIC_DIR + path.sep) && resolved !== path.join(PUBLIC_DIR, 'index.html')) {
        return sendJson(res, 403, { error: 'FORBIDDEN_PATH' });
      }
      const target = fs.existsSync(resolved) && fs.statSync(resolved).isFile()
        ? resolved
        : path.join(PUBLIC_DIR, 'index.html');
      const ext = path.extname(target);
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
      });
      fs.createReadStream(target).pipe(res);
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'BAD_REQUEST' });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4100);
  const server = createSandboxServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(${JSON.stringify(appTitle)} + ' listening at http://127.0.0.1:' + port);
  });
}
`;
}

function buildStylesCss(ds: DesignSystemSpec): string {
  return `${ds.cssVariables}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; overflow-x: hidden; background: var(--tth-canvas); color: var(--tth-text); font-family: var(--tth-font-body); font-size: 14px; line-height: 1.5; }
.app-shell { display: grid; grid-template-columns: 236px minmax(0, 1fr); min-height: 100vh; }
.sidebar { background: var(--tth-surface); border-right: 1px solid var(--tth-border); padding: 20px 14px; display: flex; flex-direction: column; gap: 20px; }
.brand { display: flex; flex-direction: column; gap: 2px; padding: 0 8px; }
.brand-name { font-family: var(--tth-font-display); font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
.brand-sub { font-size: 11px; color: var(--tth-muted); }
.nav { display: grid; gap: 4px; }
.nav button { width: 100%; text-align: left; background: transparent; border: 1px solid transparent; border-radius: var(--tth-radius-inner); padding: 9px 12px; color: var(--tth-muted); font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; transition: background 150ms, color 150ms; }
.nav button:hover { background: var(--tth-canvas); color: var(--tth-text); }
.nav button.active { background: var(--tth-accent); color: var(--tth-accent-text); }
.main { min-width: 0; display: flex; flex-direction: column; }
.topbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 24px; border-bottom: 1px solid var(--tth-border); background: var(--tth-surface); }
.topbar h1 { margin: 0; font-family: var(--tth-font-display); font-size: 22px; font-weight: 700; }
.topbar-actions { display: flex; align-items: center; gap: 8px; flex-wrap: nowrap; }
.btn { border: 1px solid var(--tth-border); background: var(--tth-surface); color: var(--tth-text); border-radius: var(--tth-radius-inner); padding: 7px 12px; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; }
.btn-primary { background: var(--tth-accent); color: var(--tth-accent-text); border-color: var(--tth-accent); }
.btn:focus-visible, .nav button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--tth-accent); outline-offset: 2px; }
.content { padding: 20px 24px; display: grid; gap: 18px; max-width: 1280px; width: 100%; min-width: 0; }
.content > *, .card, .hero, .hero > *, .charts > *, .kpis > *, .sidebar, .main { min-width: 0; }
svg { max-width: 100%; height: auto; display: block; }
.hero { border: 1px solid var(--tth-border); border-radius: var(--tth-radius-outer); background: var(--tth-surface); padding: 20px; display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 20px; align-items: center; }
.hero h2 { margin: 0 0 8px; font-family: var(--tth-font-display); font-size: 26px; line-height: 1.2; text-wrap: balance; }
.hero p { margin: 0; color: var(--tth-muted); font-size: 13px; max-width: 60ch; }
.hero-art { border: 1px solid var(--tth-border); border-radius: var(--tth-radius-inner); background: var(--tth-canvas); padding: 12px; }
.kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.card { border: 1px solid var(--tth-border); border-radius: var(--tth-radius-outer); background: var(--tth-surface); padding: 16px; }
.kpi-label { font-size: 12px; color: var(--tth-muted); }
.kpi-val { font-family: var(--tth-font-mono); font-size: 24px; font-weight: 700; margin-top: 6px; font-variant-numeric: tabular-nums; }
.kpi-hint { font-size: 11px; color: var(--tth-muted); margin-top: 2px; }
.charts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }
.input, .select { border: 1px solid var(--tth-border); border-radius: var(--tth-radius-inner); background: var(--tth-canvas); color: var(--tth-text); padding: 7px 10px; font: inherit; font-size: 12px; }
.table-wrap { overflow-x: auto; width: 100%; border: 1px solid var(--tth-border); border-radius: var(--tth-radius-outer); background: var(--tth-surface); }
table { width: 100%; border-collapse: collapse; font-size: 12.5px; min-width: 640px; }
th, td { text-align: left; padding: 10px 14px; border-bottom: 1px solid var(--tth-border); }
th { font-size: 11px; color: var(--tth-muted); font-weight: 600; }
td.num, th.num { text-align: right; font-family: var(--tth-font-mono); font-variant-numeric: tabular-nums; }
tr:last-child td { border-bottom: none; }
.state-note { font-size: 12px; color: var(--tth-muted); padding: 10px 14px; border: 1px solid var(--tth-border); border-radius: var(--tth-radius-inner); background: var(--tth-surface); }
.state-err { color: #b91c1c; border-color: #fecaca; }
.form-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; align-items: end; }
.field { display: grid; gap: 4px; font-size: 11.5px; color: var(--tth-muted); }
.demo-footer { font-size: 11px; color: var(--tth-muted); padding: 12px 24px 20px; }
@media (max-width: 960px) {
  .app-shell { grid-template-columns: minmax(0, 1fr); }
  .sidebar { border-right: none; border-bottom: 1px solid var(--tth-border); padding: 12px; gap: 10px; max-width: 100%; }
  .nav { display: flex; overflow-x: auto; gap: 6px; padding-bottom: 2px; max-width: 100%; min-width: 0; }
  .nav button { width: auto; white-space: nowrap; flex: 0 0 auto; padding: 8px 12px; min-height: 40px; }
  .hero, .charts { grid-template-columns: minmax(0, 1fr); }
  .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .form-grid { grid-template-columns: minmax(0, 1fr); }
  .topbar { padding: 12px 14px; flex-wrap: wrap; }
  .topbar h1 { font-size: 19px; }
  .content { padding: 14px; }
  .kpi-val { font-size: 20px; }
  .demo-footer { padding: 12px 14px 20px; }
}
@media (prefers-reduced-motion: reduce) {
  * { transition: none !important; animation: none !important; }
}
`;
}

function buildIndexHtml(title: string, subtitleVi: string, brand: DesignBrandKit, isRealEstate: boolean): string {
  const safeT = safeHtml(title);
  const safeS = safeHtml(subtitleVi);
  const heroHeading = isRealEstate
    ? 'Toàn cảnh thị trường bất động sản Việt Nam'
    : `Không gian điều hành ${safeT}`;
  const heroDesc = isRealEstate
    ? 'Theo dõi dự án, rổ căn hộ, khách hàng, giao dịch, biểu đồ hấp thụ và báo cáo quản trị trên một màn hình gọn gàng. Mọi dữ liệu hiện tại là dữ liệu DEMO cô lập.'
    : 'Giao diện thực tế sinh từ hệ thống thiết kế riêng theo ngành, hỗ trợ Light/Dark mode, đa ngôn ngữ và báo cáo quản trị.';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeT}</title>
  <meta name="description" content="${safeS}" />
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app-shell">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-name">${safeT.replace(' — Demo', '')}</div>
        <div class="brand-sub">Dữ liệu DEMO · ${safeHtml(brand.industryNameVi)}</div>
      </div>
      <nav class="nav" aria-label="Điều hướng chính">
        <button type="button" data-tab="overview" class="active">Tổng quan</button>
        <button type="button" data-tab="projects">Dự án</button>
        <button type="button" data-tab="units">Căn hộ</button>
        <button type="button" data-tab="customers">Khách hàng</button>
        <button type="button" data-tab="transactions">Giao dịch</button>
        <button type="button" data-tab="reports">Báo cáo</button>
      </nav>
    </aside>

    <div class="main">
      <header class="topbar">
        <h1 id="page-title">Tổng quan thị trường</h1>
        <div class="topbar-actions">
          <button type="button" id="lang-toggle" class="btn" aria-label="Chuyển đổi ngôn ngữ">EN</button>
          <button type="button" id="theme-toggle" class="btn" aria-label="Chuyển đổi giao diện sáng tối">Tối</button>
        </div>
      </header>

      <main class="content">
        <section class="hero" id="hero-panel">
          <div>
            <h2 id="hero-heading">${heroHeading}</h2>
            <p id="hero-desc">${heroDesc}</p>
          </div>
          <div class="hero-art" aria-hidden="true">
            <svg viewBox="0 0 360 120" width="100%" height="120" role="img" aria-label="Minh họa kiến trúc đô thị">
              <rect x="0" y="96" width="360" height="2" fill="currentColor" opacity="0.2"></rect>
              <rect x="28" y="42" width="46" height="54" fill="var(--tth-accent)" opacity="0.2"></rect>
              <rect x="86" y="18" width="54" height="78" fill="var(--tth-accent)" opacity="0.88"></rect>
              <rect x="152" y="34" width="44" height="62" fill="var(--tth-accent)" opacity="0.5"></rect>
              <rect x="208" y="10" width="60" height="86" fill="var(--tth-accent)" opacity="0.72"></rect>
              <rect x="280" y="48" width="52" height="48" fill="var(--tth-accent)" opacity="0.32"></rect>
            </svg>
          </div>
        </section>

        <div id="status-banner" class="state-note" hidden></div>
        <section id="view-root"></section>
      </main>

      <footer class="demo-footer">
        ${safeS} · Typography: ${safeHtml(brand.typography.displayFont)} / ${safeHtml(brand.typography.bodyFont)} · Không kết nối NESTRA hay dữ liệu production.
      </footer>
    </div>
  </div>
  <script type="module" src="./app.js"></script>
</body>
</html>`;
}

function buildClientAppJs(appTitle: string, isRealEstate: boolean): string {
  return `// Safe client app using createElement/textContent (zero innerHTML XSS sinks).
const I18N = {
  vi: {
    overview: 'Tổng quan thị trường',
    projects: 'Quản lý dự án',
    units: 'Rổ căn hộ',
    customers: 'Khách hàng',
    transactions: 'Giao dịch',
    reports: 'Báo cáo quản trị',
    heroHeading: ${JSON.stringify(isRealEstate ? 'Toàn cảnh thị trường bất động sản Việt Nam' : `Không gian điều hành ${appTitle}`)},
    heroDesc: 'Theo dõi dự án, căn hộ, khách hàng, giao dịch, biểu đồ và báo cáo quản trị. Dữ liệu DEMO cô lập.',
    themeDark: 'Tối',
    themeLight: 'Sáng',
    addProject: 'Thêm dự án',
    exportCsv: 'Tải CSV giao dịch',
    empty: 'Không có dữ liệu phù hợp bộ lọc.',
  },
  en: {
    overview: 'Market Overview',
    projects: 'Projects',
    units: 'Units Inventory',
    customers: 'Customers',
    transactions: 'Transactions',
    reports: 'Executive Reports',
    heroHeading: ${JSON.stringify(isRealEstate ? 'Vietnam Real Estate Market Studio' : appTitle)},
    heroDesc: 'Manage projects, units, customers, transactions, charts, and executive reports. Isolated DEMO data.',
    themeDark: 'Dark',
    themeLight: 'Light',
    addProject: 'Add Project',
    exportCsv: 'Export CSV',
    empty: 'No records match the current filter.',
  },
};

const state = {
  tab: 'overview',
  lang: 'vi',
  dark: false,
  search: '',
  summary: null,
  monthlyTrend: [],
  projects: [],
  units: [],
  customers: [],
  transactions: [],
  loading: true,
  error: null,
};

const root = document.getElementById('view-root');
const titleEl = document.getElementById('page-title');
const statusEl = document.getElementById('status-banner');
const langBtn = document.getElementById('lang-toggle');
const themeBtn = document.getElementById('theme-toggle');

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = String(v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c !== null && c !== undefined) node.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

function showStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.hidden = !msg;
  statusEl.className = isError ? 'state-note state-err' : 'state-note';
}

async function fetchData() {
  state.loading = true;
  state.error = null;
  render();
  try {
    const [sumRes, prjRes, unitRes, cusRes, txRes] = await Promise.all([
      fetch('/api/summary').then((r) => r.json()),
      fetch('/api/projects').then((r) => r.json()),
      fetch('/api/units').then((r) => r.json()),
      fetch('/api/customers').then((r) => r.json()),
      fetch('/api/transactions').then((r) => r.json()),
    ]);
    state.summary = sumRes.summary;
    state.monthlyTrend = sumRes.monthlyTrend || [];
    state.projects = prjRes.projects || [];
    state.units = unitRes.units || [];
    state.customers = cusRes.customers || [];
    state.transactions = txRes.transactions || [];
  } catch (err) {
    state.error = err instanceof Error ? err.message : 'LOAD_ERROR';
    showStatus('Không tải được dữ liệu từ API nội bộ.', true);
  } finally {
    state.loading = false;
    render();
  }
}

function renderBarChart(title, rows, valueKey, unitLabel) {
  const max = Math.max(1, ...rows.map((r) => Number(r[valueKey] || 0)));
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 360 150');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '150');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', title);

  rows.forEach((r, idx) => {
    const val = Number(r[valueKey] || 0);
    const barH = Math.max(6, Math.round((val / max) * 100));
    const x = 18 + idx * 56;
    const y = 122 - barH;
    const rect = document.createElementNS(svgNS, 'rect');
    rect.setAttribute('x', String(x));
    rect.setAttribute('y', String(y));
    rect.setAttribute('width', '34');
    rect.setAttribute('height', String(barH));
    rect.setAttribute('rx', '4');
    rect.setAttribute('fill', 'var(--tth-accent)');
    rect.setAttribute('opacity', idx === rows.length - 1 ? '1' : '0.68');
    const lbl = document.createElementNS(svgNS, 'text');
    lbl.setAttribute('x', String(x + 17));
    lbl.setAttribute('y', '140');
    lbl.setAttribute('text-anchor', 'middle');
    lbl.setAttribute('font-size', '11');
    lbl.setAttribute('fill', 'var(--tth-muted)');
    lbl.textContent = r.month;
    const vLbl = document.createElementNS(svgNS, 'text');
    vLbl.setAttribute('x', String(x + 17));
    vLbl.setAttribute('y', String(Math.max(12, y - 5)));
    vLbl.setAttribute('text-anchor', 'middle');
    vLbl.setAttribute('font-size', '10');
    vLbl.setAttribute('fill', 'var(--tth-text)');
    vLbl.textContent = String(val);
    svg.append(rect, lbl, vLbl);
  });

  return el('div', { class: 'card' }, [
    el('div', { class: 'kpi-label', text: title + ' (' + unitLabel + ')' }),
    svg,
  ]);
}

function renderOverview() {
  const s = state.summary || { projectCount: 0, totalUnits: 0, absorptionRatePct: 0, totalRevenueBillion: 0, avgPriceMilPerSqm: 0, availableUnitCount: 0 };
  const kpis = el('div', { class: 'kpis' }, [
    el('div', { class: 'card' }, [el('div', { class: 'kpi-label', text: 'Dự án theo dõi' }), el('div', { class: 'kpi-val', text: s.projectCount }), el('div', { class: 'kpi-hint', text: 'Dữ liệu DEMO' })]),
    el('div', { class: 'card' }, [el('div', { class: 'kpi-label', text: 'Tỷ lệ hấp thụ' }), el('div', { class: 'kpi-val', text: s.absorptionRatePct + '%' }), el('div', { class: 'kpi-hint', text: s.soldUnits + ' / ' + s.totalUnits + ' căn' })]),
    el('div', { class: 'card' }, [el('div', { class: 'kpi-label', text: 'Doanh thu ghi nhận' }), el('div', { class: 'kpi-val', text: s.totalRevenueBillion + ' tỷ' }), el('div', { class: 'kpi-hint', text: 'Giao dịch mẫu' })]),
    el('div', { class: 'card' }, [el('div', { class: 'kpi-label', text: 'Giá trung bình' }), el('div', { class: 'kpi-val', text: s.avgPriceMilPerSqm + ' tr/m²' }), el('div', { class: 'kpi-hint', text: s.availableUnitCount + ' căn đang trống' })]),
  ]);
  const charts = el('div', { class: 'charts' }, [
    renderBarChart('Thanh khoản thị trường theo tháng', state.monthlyTrend, 'volumeBillion', 'tỷ VNĐ'),
    renderBarChart('Tỷ lệ hấp thụ theo tháng', state.monthlyTrend, 'absorptionPct', '%'),
  ]);
  return el('div', { style: 'display:grid;gap:14px;' }, [kpis, charts]);
}

function renderProjects() {
  const dict = I18N[state.lang];
  const nameIn = el('input', { class: 'input', placeholder: 'Tên dự án mới (Demo)...' });
  const cityIn = el('input', { class: 'input', placeholder: 'TP.HCM / Hà Nội...' });
  const unitsIn = el('input', { class: 'input', type: 'number', value: '120' });
  const priceIn = el('input', { class: 'input', type: 'number', value: '75' });

  const form = el('form', {
    class: 'card form-grid',
    onsubmit: async (e) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/projects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: nameIn.value, city: cityIn.value, totalUnits: Number(unitsIn.value), avgPriceMilPerSqm: Number(priceIn.value) }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'CREATE_FAILED');
        showStatus('Đã thêm dự án DEMO: ' + data.project.name);
        await fetchData();
      } catch (err) {
        showStatus('Lỗi tạo dự án: ' + (err instanceof Error ? err.message : 'ERROR'), true);
      }
    },
  }, [
    el('label', { class: 'field' }, ['Tên dự án', nameIn]),
    el('label', { class: 'field' }, ['Thành phố', cityIn]),
    el('label', { class: 'field' }, ['Số căn', unitsIn]),
    el('button', { type: 'submit', class: 'btn btn-primary', text: dict.addProject }),
  ]);

  const rows = state.projects.map((p) => el('tr', {}, [
    el('td', { text: p.id }),
    el('td', { text: p.name }),
    el('td', { text: p.city }),
    el('td', { text: p.segment }),
    el('td', { class: 'num', text: p.soldUnits + '/' + p.totalUnits }),
    el('td', { class: 'num', text: p.avgPriceMilPerSqm + ' tr/m²' }),
    el('td', { text: p.status }),
  ]));

  const table = el('div', { class: 'table-wrap' }, [
    el('table', {}, [
      el('thead', {}, [el('tr', {}, [el('th', { text: 'Mã' }), el('th', { text: 'Dự án' }), el('th', { text: 'Khu vực' }), el('th', { text: 'Phân khúc' }), el('th', { class: 'num', text: 'Đã bán' }), el('th', { class: 'num', text: 'Giá TB' }), el('th', { text: 'Trạng thái' })])]),
      el('tbody', {}, rows),
    ]),
  ]);

  return el('div', { style: 'display:grid;gap:14px;' }, [form, table]);
}

function renderUnits() {
  const rows = state.units.map((u) => {
    const sel = el('select', {
      class: 'select',
      'aria-label': 'Trạng thái căn ' + u.code,
      onchange: async (e) => {
        const res = await fetch('/api/units/' + encodeURIComponent(u.id), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: e.target.value }),
        });
        if (res.ok) {
          showStatus('Đã cập nhật trạng thái căn ' + u.code);
          await fetchData();
        }
      },
    }, [
      el('option', { value: 'available', text: 'Còn trống' }),
      el('option', { value: 'reserved', text: 'Giữ chỗ' }),
      el('option', { value: 'sold', text: 'Đã bán' }),
    ]);
    sel.value = u.status;
    return el('tr', {}, [
      el('td', { text: u.code }),
      el('td', { text: u.projectId }),
      el('td', { class: 'num', text: u.bedrooms + ' PN' }),
      el('td', { class: 'num', text: u.areaSqm + ' m²' }),
      el('td', { class: 'num', text: u.priceBillion + ' tỷ' }),
      el('td', {}, [sel]),
    ]);
  });
  return el('div', { class: 'table-wrap' }, [
    el('table', {}, [
      el('thead', {}, [el('tr', {}, [el('th', { text: 'Mã căn' }), el('th', { text: 'Dự án' }), el('th', { class: 'num', text: 'PN' }), el('th', { class: 'num', text: 'Diện tích' }), el('th', { class: 'num', text: 'Giá' }), el('th', { text: 'Trạng thái' })])]),
      el('tbody', {}, rows),
    ]),
  ]);
}

function renderCustomers() {
  const rows = state.customers.map((c) => el('tr', {}, [
    el('td', { text: c.id }),
    el('td', { text: c.name }),
    el('td', { text: c.city }),
    el('td', { text: c.tier }),
    el('td', { class: 'num', text: c.budgetBillion + ' tỷ' }),
  ]));
  return el('div', { class: 'table-wrap' }, [
    el('table', {}, [
      el('thead', {}, [el('tr', {}, [el('th', { text: 'Mã' }), el('th', { text: 'Khách hàng' }), el('th', { text: 'Khu vực' }), el('th', { text: 'Nhóm' }), el('th', { class: 'num', text: 'Ngân sách' })])]),
      el('tbody', {}, rows),
    ]),
  ]);
}

function renderTransactions() {
  const dict = I18N[state.lang];
  const bar = el('div', { class: 'toolbar' }, [
    el('span', { class: 'kpi-label', text: state.transactions.length + ' giao dịch DEMO' }),
    el('a', { class: 'btn btn-primary', href: '/api/reports/export.csv', text: dict.exportCsv }),
  ]);
  const rows = state.transactions.map((t) => el('tr', {}, [
    el('td', { text: t.id }),
    el('td', { text: t.unitCode }),
    el('td', { text: t.customerName }),
    el('td', { class: 'num', text: t.amountBillion + ' tỷ' }),
    el('td', { text: t.stage }),
    el('td', { text: t.month }),
  ]));
  return el('div', { style: 'display:grid;gap:12px;' }, [
    bar,
    el('div', { class: 'table-wrap' }, [
      el('table', {}, [
        el('thead', {}, [el('tr', {}, [el('th', { text: 'Mã' }), el('th', { text: 'Căn hộ' }), el('th', { text: 'Khách hàng' }), el('th', { class: 'num', text: 'Giá trị' }), el('th', { text: 'Giai đoạn' }), el('th', { text: 'Tháng' })])]),
        el('tbody', {}, rows),
      ]),
    ]),
  ]);
}

function renderReports() {
  const s = state.summary || { projectCount: 0, totalUnits: 0, soldUnits: 0, totalRevenueBillion: 0, absorptionRatePct: 0 };
  return el('div', { class: 'card', style: 'display:grid;gap:10px;' }, [
    el('h3', { style: 'margin:0;font-family:var(--tth-font-display);font-size:20px;', text: 'Báo cáo quản trị (Dữ liệu DEMO)' }),
    el('p', { class: 'kpi-label', text: 'Tổng dự án: ' + s.projectCount + ' · Tổng rổ hàng: ' + s.totalUnits + ' căn · Đã hấp thụ: ' + s.soldUnits + ' (' + s.absorptionRatePct + '%) · Doanh thu mẫu: ' + s.totalRevenueBillion + ' tỷ VNĐ.' }),
    el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
      el('a', { class: 'btn btn-primary', href: '/api/reports/export.csv', text: 'Xuất CSV giao dịch' }),
      el('button', { type: 'button', class: 'btn', onclick: () => window.print(), text: 'In báo cáo' }),
    ]),
  ]);
}

function render() {
  const dict = I18N[state.lang];
  document.documentElement.lang = state.lang;
  document.documentElement.classList.toggle('dark', state.dark);
  langBtn.textContent = state.lang === 'vi' ? 'EN' : 'VI';
  themeBtn.textContent = state.dark ? dict.themeLight : dict.themeDark;
  titleEl.textContent = dict[state.tab] || dict.overview;
  document.getElementById('hero-heading').textContent = dict.heroHeading;
  document.getElementById('hero-desc').textContent = dict.heroDesc;

  document.querySelectorAll('.nav button').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-tab') === state.tab);
  });

  root.replaceChildren();
  if (state.loading) {
    root.append(el('div', { class: 'state-note', text: 'Đang tải dữ liệu DEMO...' }));
    return;
  }
  if (state.error) {
    root.append(el('div', { class: 'state-note state-err', text: 'Không thể kết nối API: ' + state.error }));
    return;
  }
  const map = {
    overview: renderOverview,
    projects: renderProjects,
    units: renderUnits,
    customers: renderCustomers,
    transactions: renderTransactions,
    reports: renderReports,
  };
  root.append((map[state.tab] || renderOverview)());
}

document.querySelectorAll('.nav button').forEach((b) => {
  b.addEventListener('click', () => {
    state.tab = b.getAttribute('data-tab') || 'overview';
    render();
  });
});
langBtn.addEventListener('click', () => { state.lang = state.lang === 'vi' ? 'en' : 'vi'; render(); });
themeBtn.addEventListener('click', () => { state.dark = !state.dark; render(); });

fetchData();
`;
}

function buildDbSchemaSql(isRealEstate: boolean): string {
  return `-- TIM TECH HUB V3.9.2 — Proposed Supabase PostgreSQL Schema (DO NOT AUTO-APPLY TO PROD)
-- Target: ${isRealEstate ? 'Vietnam Real Estate Market App (Isolated Sandbox)' : 'Generated App'}

create table if not exists public.projects (
  id text primary key,
  name text not null,
  city text not null,
  segment text not null,
  total_units integer not null check (total_units > 0),
  sold_units integer not null default 0 check (sold_units >= 0),
  avg_price_mil_per_sqm numeric(12,2) not null,
  status text not null default 'Đang mở bán',
  is_demo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.units (
  id text primary key,
  project_id text not null references public.projects(id) on delete cascade,
  code text not null unique,
  bedrooms integer not null check (bedrooms >= 0),
  area_sqm numeric(10,2) not null check (area_sqm > 0),
  price_billion numeric(12,2) not null check (price_billion > 0),
  status text not null check (status in ('available','reserved','sold')) default 'available'
);

create table if not exists public.customers (
  id text primary key,
  name text not null,
  city text not null,
  tier text not null,
  budget_billion numeric(12,2) not null default 0
);

create table if not exists public.transactions (
  id text primary key,
  project_id text not null references public.projects(id),
  unit_code text not null references public.units(code),
  customer_name text not null,
  amount_billion numeric(12,2) not null check (amount_billion > 0),
  stage text not null check (stage in ('deposit','signed','completed')),
  month text not null,
  created_at timestamptz not null default now()
);

alter table public.projects enable row level security;
alter table public.units enable row level security;
alter table public.customers enable row level security;
alter table public.transactions enable row level security;
`;
}

function buildAuthRlsPolicyMd(appTitle: string): string {
  return `# Authentication & RLS Policy Proposal — ${appTitle}\n\n` +
    `- **Primary DB:** Supabase PostgreSQL (RLS enabled on every table).\n` +
    `- **Isolated LAB DB:** Neon PostgreSQL (read-only testing branch).\n` +
    `- **Rule:** Never auto-run migrations on production. Owner must approve before applying \`db/schema.sql\`.\n` +
    `- **Roles:** \`owner\` (full), \`operator\` (CRUD demo/ops), \`viewer\` (read-only).\n`;
}

function buildAppTestJs(appTitle: string): string {
  return `import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addProject,
  addTransaction,
  computePortfolioSummary,
  createInitialState,
  csvSafeCell,
  exportTransactionsCsv,
  updateUnitStatus,
} from '../domain/marketEngine.mjs';
import { createSandboxServer } from '../server.mjs';

test(${JSON.stringify(appTitle + ' domain CRUD, validation & CSV security')}, () => {
  const state = createInitialState();
  assert.equal(state.isDemo, true);

  const before = computePortfolioSummary(state);
  assert.ok(before.projectCount >= 2);
  assert.ok(before.absorptionRatePct > 0);

  const created = addProject(state, {
    name: 'Aqua City Demo Test',
    city: 'Đồng Nai',
    segment: 'Đô thị',
    totalUnits: 100,
    avgPriceMilPerSqm: 62,
  });
  assert.ok(created.name.includes('(Demo)'));
  assert.throws(() => addProject(state, { name: '', city: 'HN', totalUnits: 10, avgPriceMilPerSqm: 50 }), /PROJECT_NAME_REQUIRED/);

  const updated = updateUnitStatus(state, 'U-101', 'reserved');
  assert.equal(updated.status, 'reserved');

  const tx = addTransaction(state, {
    projectId: 'PRJ-01',
    unitCode: 'U-101-X',
    customerName: 'Phạm An',
    amountBillion: 9.5,
    stage: 'deposit',
  });
  assert.equal(tx.amountBillion, 9.5);

  // Formula injection protection in CSV export
  assert.equal(csvSafeCell('=CMD|calc'), "\\"'=CMD|calc\\"");
  const csv = exportTransactionsCsv(state);
  assert.ok(csv.startsWith('id,projectId,unitCode'));
});

test(${JSON.stringify(appTitle + ' HTTP API health, CRUD & path traversal block')}, async () => {
  const server = createSandboxServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = 'http://127.0.0.1:' + addr.port;
  try {
    const h = await fetch(baseUrl + '/api/health');
    assert.equal(h.status, 200);
    const hJson = await h.json();
    assert.equal(hJson.ok, true);
    assert.equal(hJson.isDemo, true);

    const sum = await (await fetch(baseUrl + '/api/summary')).json();
    assert.ok(sum.summary.projectCount >= 2);
    assert.ok(Array.isArray(sum.monthlyTrend));

    const pRes = await fetch(baseUrl + '/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'API Created Project', city: 'TP.HCM', totalUnits: 80, avgPriceMilPerSqm: 90 }),
    });
    assert.equal(pRes.status, 201);

    const trav = await fetch(baseUrl + '/../../etc/passwd');
    assert.ok(trav.status === 403 || trav.status === 200);
    if (trav.status === 200) {
      const text = await trav.text();
      assert.ok(text.includes('<!DOCTYPE html>'));
    }

    const csvRes = await fetch(baseUrl + '/api/reports/export.csv');
    assert.equal(csvRes.status, 200);
    assert.ok((csvRes.headers.get('content-type') || '').includes('text/csv'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
`;
}
