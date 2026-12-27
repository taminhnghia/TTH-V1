import { GoogleGenAI } from '@google/genai';

export type AiProviderId = 'gemini' | 'openai' | 'anthropic' | 'openai_compatible';
export type AdapterStatus =
  | 'NOT_CONFIGURED'
  | 'CONFIGURED'
  | 'CONNECTED'
  | 'DISCONNECTED'
  | 'ERROR'
  | 'MANUAL_HANDOFF';

export type AdapterKind =
  | 'ai_api'
  | 'studio_handoff'
  | 'git_platform'
  | 'deploy_platform'
  | 'database'
  | 'storage_docs'
  | 'automation'
  | 'social_ops'
  | 'payment'
  | 'app_builder';

export interface AiProviderStatus {
  id: AiProviderId;
  name: string;
  state: AdapterStatus;
  defaultModel: string;
  endpointConfigured: boolean;
  lastVerifiedAt: string | null;
  lastError: string | null;
  note: string;
}

export interface ExternalAdapterStatus {
  id: string;
  name: string;
  kind: AdapterKind;
  state: AdapterStatus;
  keyPresent: boolean;
  permissionStatus: 'verified' | 'unverified' | 'missing' | 'manual_only';
  lastVerifiedAt: string | null;
  lastError: string | null;
  capabilities: string[];
  costConstraint: string;
  setupInstructions: string;
  envKeys: string[];
  supportsLiveProbe: boolean;
  note: string;
}

export interface AiCompletionRequest {
  provider: AiProviderId;
  model?: string;
  prompt: string;
  system?: string;
  timeoutMs?: number;
  maxRetries?: number;
  budgetCapUsd?: number;
  currentSpentUsd?: number;
}

export interface AiCompletionResult {
  provider: AiProviderId;
  model: string;
  text: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  latencyMs: number;
}

const DEFAULT_MODELS: Record<AiProviderId, string> = {
  gemini: 'gemini-helium',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-sonnet-latest',
  openai_compatible: process.env.OPENAI_COMPAT_MODEL || 'default-model',
};

// Tracks live-verified probe results in memory.
// Presence of an API key alone ONLY yields CONFIGURED, never CONNECTED.
const PROBE_VERIFICATIONS = new Map<string, { state: 'CONNECTED' | 'ERROR' | 'DISCONNECTED'; at: string; error?: string }>();

export function recordAdapterProbeResult(
  id: string,
  ok: boolean,
  error?: string,
  explicitState?: 'CONNECTED' | 'ERROR' | 'DISCONNECTED'
): void {
  PROBE_VERIFICATIONS.set(id, {
    state: explicitState || (ok ? 'CONNECTED' : 'ERROR'),
    at: new Date().toISOString(),
    error,
  });
}

function resolveKeyedState(id: string, configured: boolean): {
  state: AdapterStatus;
  permissionStatus: ExternalAdapterStatus['permissionStatus'];
  at: string | null;
  err: string | null;
} {
  if (!configured) {
    return { state: 'NOT_CONFIGURED', permissionStatus: 'missing', at: null, err: null };
  }
  const probe = PROBE_VERIFICATIONS.get(id);
  if (probe) {
    return {
      state: probe.state,
      permissionStatus: probe.state === 'CONNECTED' ? 'verified' : 'unverified',
      at: probe.at,
      err: probe.error || null,
    };
  }
  return { state: 'CONFIGURED', permissionStatus: 'unverified', at: null, err: null };
}

function envPresent(...keys: string[]): boolean {
  return keys.every((k) => Boolean(process.env[k]?.trim()));
}

export function listAiProviderStatuses(): AiProviderStatus[] {
  const compatUrl = envPresent('OPENAI_COMPAT_BASE_URL');
  const compatKey = envPresent('OPENAI_COMPAT_API_KEY');

  const entries: Array<{
    id: AiProviderId;
    name: string;
    configured: boolean;
    endpointConfigured: boolean;
    missingNote: string;
    configuredNote: string;
  }> = [
    {
      id: 'gemini',
      name: 'Google Gemini API',
      configured: envPresent('GEMINI_API_KEY'),
      endpointConfigured: true,
      missingNote: 'Chưa cấu hình GEMINI_API_KEY phía máy chủ.',
      configuredNote: 'Đã phát hiện GEMINI_API_KEY phía máy chủ (chưa chạy probe xác minh trực tiếp).',
    },
    {
      id: 'openai',
      name: 'ChatGPT / OpenAI API',
      configured: envPresent('OPENAI_API_KEY'),
      endpointConfigured: true,
      missingNote: 'Chưa cấu hình OPENAI_API_KEY phía máy chủ.',
      configuredNote: 'Đã phát hiện OPENAI_API_KEY phía máy chủ (chưa chạy probe xác minh trực tiếp).',
    },
    {
      id: 'anthropic',
      name: 'Anthropic Claude API',
      configured: envPresent('ANTHROPIC_API_KEY'),
      endpointConfigured: true,
      missingNote: 'Chưa cấu hình ANTHROPIC_API_KEY phía máy chủ.',
      configuredNote: 'Đã phát hiện ANTHROPIC_API_KEY phía máy chủ (chưa chạy probe xác minh trực tiếp).',
    },
    {
      id: 'openai_compatible',
      name: 'OpenAI-Compatible Provider',
      configured: compatUrl && compatKey,
      endpointConfigured: compatUrl,
      missingNote: 'Chưa cấu hình OPENAI_COMPAT_BASE_URL / OPENAI_COMPAT_API_KEY.',
      configuredNote: 'Đã cấu hình endpoint & khóa OpenAI-Compatible (chưa chạy probe xác minh trực tiếp).',
    },
  ];

  return entries.map((e) => {
    const resolved = resolveKeyedState(e.id, e.configured);
    return {
      id: e.id,
      name: e.name,
      state: resolved.state,
      defaultModel: DEFAULT_MODELS[e.id],
      endpointConfigured: e.endpointConfigured,
      lastVerifiedAt: resolved.at,
      lastError: resolved.err,
      note:
        resolved.state === 'CONNECTED'
          ? `Đã xác minh kết nối trực tiếp lúc ${resolved.at}.`
          : resolved.state === 'ERROR'
          ? `Kiểm tra thất bại: ${resolved.err || 'Lỗi kết nối.'}`
          : resolved.state === 'CONFIGURED'
          ? e.configuredNote
          : e.missingNote,
    };
  });
}

/**
 * Full 15-service Unified Connection Center (V3.2.0).
 * Honest states only: API key presence alone reports CONFIGURED, never CONNECTED.
 */
export function listAllAdapterStatuses(): ExternalAdapterStatus[] {
  const gh = resolveKeyedState('github', envPresent('GITHUB_TOKEN'));
  const vc = resolveKeyedState('vercel', envPresent('VERCEL_TOKEN'));
  const sb = resolveKeyedState('supabase', envPresent('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'));
  const gm = resolveKeyedState('gemini', envPresent('GEMINI_API_KEY'));
  const oa = resolveKeyedState('openai', envPresent('OPENAI_API_KEY'));
  const an = resolveKeyedState('anthropic', envPresent('ANTHROPIC_API_KEY'));
  const gdrive = resolveKeyedState('google_drive', envPresent('GOOGLE_DRIVE_OAUTH_CLIENT_ID'));
  const gsheets = resolveKeyedState('google_sheets', envPresent('GOOGLE_SHEETS_OAUTH_CLIENT_ID'));
  const socivi = resolveKeyedState('socivi', envPresent('SOCIVI_API_BASE_URL', 'SOCIVI_API_KEY'));
  const n8n = resolveKeyedState('n8n', envPresent('N8N_WEBHOOK_BASE_URL'));
  const postiz = resolveKeyedState('postiz', envPresent('POSTIZ_API_URL', 'POSTIZ_API_KEY'));
  const payos = resolveKeyedState('payos', envPresent('PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'));

  return [
    {
      id: 'github',
      name: 'GitHub',
      kind: 'git_platform',
      state: gh.state,
      keyPresent: envPresent('GITHUB_TOKEN'),
      permissionStatus: gh.permissionStatus,
      lastVerifiedAt: gh.at,
      lastError: gh.err,
      capabilities: ['Repo discovery', 'Branch/PR inspection', 'Actions CI status', 'Commit SHA audit'],
      costConstraint: 'Free tier (5,000 req/h authenticated, 60 req/h public)',
      setupInstructions: 'Tạo fine-grained PAT (read-only repo + actions), lưu vào GITHUB_TOKEN phía server.',
      envKeys: ['GITHUB_TOKEN'],
      supportsLiveProbe: envPresent('GITHUB_TOKEN'),
      note:
        gh.state === 'CONNECTED'
          ? 'Đã xác minh truy cập GitHub API.'
          : gh.state === 'CONFIGURED'
          ? 'Đã có GITHUB_TOKEN phía server (chưa probe xác minh).'
          : 'Chưa cấu hình GITHUB_TOKEN (chỉ đọc repository công khai khi Discovery).',
    },
    {
      id: 'vercel',
      name: 'Vercel',
      kind: 'deploy_platform',
      state: vc.state,
      keyPresent: envPresent('VERCEL_TOKEN'),
      permissionStatus: vc.permissionStatus,
      lastVerifiedAt: vc.at,
      lastError: vc.err,
      capabilities: ['Deployment discovery', 'Preview URL check', 'Domain inventory', 'Build status'],
      costConstraint: 'Free Hobby tier (giới hạn bandwidth & serverless execution)',
      setupInstructions: 'Tạo Vercel Access Token, lưu vào VERCEL_TOKEN (và tùy chọn VERCEL_TEAM_ID).',
      envKeys: ['VERCEL_TOKEN', 'VERCEL_TEAM_ID'],
      supportsLiveProbe: envPresent('VERCEL_TOKEN'),
      note:
        vc.state === 'CONNECTED'
          ? 'Đã xác minh truy cập Vercel API.'
          : vc.state === 'CONFIGURED'
          ? 'Đã có VERCEL_TOKEN phía server (chưa probe xác minh).'
          : 'Chưa cấu hình VERCEL_TOKEN.',
    },
    {
      id: 'supabase',
      name: 'Supabase',
      kind: 'database',
      state: sb.state,
      keyPresent: envPresent('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'),
      permissionStatus: sb.permissionStatus,
      lastVerifiedAt: sb.at,
      lastError: sb.err,
      capabilities: ['PostgreSQL persistence', 'Optimistic locking', 'JWT Auth', 'RLS isolation'],
      costConstraint: 'Free tier (500MB DB, 50K MAU, pause khi không hoạt động 7 ngày)',
      setupInstructions: 'Chạy migrations 0001 & 0002, cấu hình SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.',
      envKeys: ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
      supportsLiveProbe: envPresent('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'),
      note:
        sb.state === 'CONNECTED'
          ? 'Đã xác minh kết nối Supabase PostgreSQL.'
          : sb.state === 'CONFIGURED'
          ? 'Đã cấu hình biến Supabase phía server (chưa xác minh migration).'
          : 'Bắt buộc khi APP_MODE=production (fail-closed nếu thiếu).',
    },
    {
      id: 'google_ai_studio',
      name: 'Google AI Studio',
      kind: 'studio_handoff',
      state: 'MANUAL_HANDOFF',
      keyPresent: false,
      permissionStatus: 'manual_only',
      lastVerifiedAt: null,
      lastError: null,
      capabilities: ['Prompt handoff SMP', 'Review UI preview', 'Manual build trigger'],
      costConstraint: 'Theo hạn mức tài khoản Google AI Studio',
      setupInstructions: 'Không có API công khai điều khiển Build UI: sao chép SMP đã đánh phiên bản để dán thủ công.',
      envKeys: [],
      supportsLiveProbe: false,
      note: 'Chuyển giao thủ công minh bạch: sao chép SMP đã phiên bản hóa để dán vào Google AI Studio.',
    },
    {
      id: 'gemini',
      name: 'Gemini',
      kind: 'ai_api',
      state: gm.state,
      keyPresent: envPresent('GEMINI_API_KEY'),
      permissionStatus: gm.permissionStatus,
      lastVerifiedAt: gm.at,
      lastError: gm.err,
      capabilities: ['Consolidated prompt generation', 'Blueprint synthesis', 'Log triage', 'One Command'],
      costConstraint: 'Free tier giới hạn RPM/RPD; cần theo dõi budget cap',
      setupInstructions: 'Thêm GEMINI_API_KEY vào biến môi trường server (không dùng tiền tố VITE_).',
      envKeys: ['GEMINI_API_KEY'],
      supportsLiveProbe: envPresent('GEMINI_API_KEY'),
      note:
        gm.state === 'CONNECTED'
          ? 'Đã xác minh gọi Gemini API trực tiếp.'
          : gm.state === 'CONFIGURED'
          ? 'Đã có GEMINI_API_KEY phía server (chưa probe xác minh).'
          : 'Chưa cấu hình GEMINI_API_KEY.',
    },
    {
      id: 'openai',
      name: 'ChatGPT / OpenAI',
      kind: 'ai_api',
      state: oa.state,
      keyPresent: envPresent('OPENAI_API_KEY'),
      permissionStatus: oa.permissionStatus,
      lastVerifiedAt: oa.at,
      lastError: oa.err,
      capabilities: ['Code review', 'Prompt synthesis', 'Secondary AI fallback'],
      costConstraint: 'Pay-per-token — chỉ bật khi được Owner duyệt ngân sách',
      setupInstructions: 'Thêm OPENAI_API_KEY phía server và đặt budget cap.',
      envKeys: ['OPENAI_API_KEY'],
      supportsLiveProbe: envPresent('OPENAI_API_KEY'),
      note:
        oa.state === 'CONNECTED'
          ? 'Đã xác minh gọi OpenAI API trực tiếp.'
          : oa.state === 'CONFIGURED'
          ? 'Đã có OPENAI_API_KEY phía server (chưa probe xác minh).'
          : 'Chưa cấu hình OPENAI_API_KEY.',
    },
    {
      id: 'anthropic',
      name: 'Anthropic',
      kind: 'ai_api',
      state: an.state,
      keyPresent: envPresent('ANTHROPIC_API_KEY'),
      permissionStatus: an.permissionStatus,
      lastVerifiedAt: an.at,
      lastError: an.err,
      capabilities: ['Architecture audit', 'Security review', 'Long-context analysis'],
      costConstraint: 'Pay-per-token — chỉ bật khi được Owner duyệt ngân sách',
      setupInstructions: 'Thêm ANTHROPIC_API_KEY phía server và đặt budget cap.',
      envKeys: ['ANTHROPIC_API_KEY'],
      supportsLiveProbe: envPresent('ANTHROPIC_API_KEY'),
      note:
        an.state === 'CONNECTED'
          ? 'Đã xác minh gọi Anthropic API trực tiếp.'
          : an.state === 'CONFIGURED'
          ? 'Đã có ANTHROPIC_API_KEY phía server (chưa probe xác minh).'
          : 'Chưa cấu hình ANTHROPIC_API_KEY.',
    },
    {
      id: 'google_drive',
      name: 'Google Drive',
      kind: 'storage_docs',
      state: envPresent('GOOGLE_DRIVE_OAUTH_CLIENT_ID') ? gdrive.state : 'MANUAL_HANDOFF',
      keyPresent: envPresent('GOOGLE_DRIVE_OAUTH_CLIENT_ID'),
      permissionStatus: envPresent('GOOGLE_DRIVE_OAUTH_CLIENT_ID') ? gdrive.permissionStatus : 'manual_only',
      lastVerifiedAt: gdrive.at,
      lastError: gdrive.err,
      capabilities: ['Folder ID mapping', 'Metadata checksum tracking', 'Read-only registry'],
      costConstraint: 'Google Drive Free tier (15GB dùng chung)',
      setupInstructions: 'Cấu hình Google OAuth (drive.readonly) hoặc dùng Drive Registry ánh xạ ID thủ công.',
      envKeys: ['GOOGLE_DRIVE_OAUTH_CLIENT_ID'],
      supportsLiveProbe: false,
      note: envPresent('GOOGLE_DRIVE_OAUTH_CLIENT_ID')
        ? 'Đã khai báo GOOGLE_DRIVE_OAUTH_CLIENT_ID (chưa xác minh OAuth readback).'
        : 'Chưa cấu hình OAuth Drive — đang chạy chế độ ánh xạ ID thủ công an toàn.',
    },
    {
      id: 'google_sheets',
      name: 'Google Sheets',
      kind: 'storage_docs',
      state: envPresent('GOOGLE_SHEETS_OAUTH_CLIENT_ID') ? gsheets.state : 'MANUAL_HANDOFF',
      keyPresent: envPresent('GOOGLE_SHEETS_OAUTH_CLIENT_ID'),
      permissionStatus: envPresent('GOOGLE_SHEETS_OAUTH_CLIENT_ID') ? gsheets.permissionStatus : 'manual_only',
      lastVerifiedAt: gsheets.at,
      lastError: gsheets.err,
      capabilities: ['Portfolio export CSV/JSON', 'KPI sheet sync (planned)'],
      costConstraint: 'Free theo tài khoản Google Workspace/Cá nhân',
      setupInstructions: 'Cấu hình Google OAuth (spreadsheets.readonly) hoặc xuất file CSV/JSON từ hệ thống.',
      envKeys: ['GOOGLE_SHEETS_OAUTH_CLIENT_ID'],
      supportsLiveProbe: false,
      note: 'Không đưa secret/token vào Google Sheets. Chế độ hiện tại: xuất dữ liệu thủ công.',
    },
    {
      id: 'vinaoffice',
      name: 'VinaOffice / VinaSheet',
      kind: 'storage_docs',
      state: 'MANUAL_HANDOFF',
      keyPresent: false,
      permissionStatus: 'manual_only',
      lastVerifiedAt: null,
      lastError: null,
      capabilities: ['Document registry mapping', 'Manual spreadsheet handoff'],
      costConstraint: 'Theo gói dịch vụ nội bộ VinaOffice',
      setupInstructions: 'Chưa có API công khai chính thức — dùng quy trình chuyển giao file thủ công minh bạch.',
      envKeys: [],
      supportsLiveProbe: false,
      note: 'MANUAL_HANDOFF: Không giả lập kết nối API khi nhà cung cấp chưa mở endpoint chính thức.',
    },
    {
      id: 'socivi',
      name: 'SOCIVI',
      kind: 'social_ops',
      state: envPresent('SOCIVI_API_BASE_URL', 'SOCIVI_API_KEY') ? socivi.state : 'MANUAL_HANDOFF',
      keyPresent: envPresent('SOCIVI_API_BASE_URL', 'SOCIVI_API_KEY'),
      permissionStatus: envPresent('SOCIVI_API_BASE_URL', 'SOCIVI_API_KEY') ? socivi.permissionStatus : 'manual_only',
      lastVerifiedAt: socivi.at,
      lastError: socivi.err,
      capabilities: ['Dry-run contract export', 'HOLD approval gate', 'Idempotency key enforcement'],
      costConstraint: 'Theo hạn mức gói SOCIVI (mặc định Dry-run $0)',
      setupInstructions: 'Khi SOCIVI mở API, cấu hình SOCIVI_API_BASE_URL và SOCIVI_API_KEY phía server.',
      envKeys: ['SOCIVI_API_BASE_URL', 'SOCIVI_API_KEY'],
      supportsLiveProbe: envPresent('SOCIVI_API_BASE_URL', 'SOCIVI_API_KEY'),
      note: 'TIM TECH HUB chỉ đóng vai trò Orchestrator — gói chưa có postId + permalink thật luôn giữ HOLD/DRY_RUN.',
    },
    {
      id: 'n8n',
      name: 'n8n',
      kind: 'automation',
      state: n8n.state,
      keyPresent: envPresent('N8N_WEBHOOK_BASE_URL'),
      permissionStatus: n8n.permissionStatus,
      lastVerifiedAt: n8n.at,
      lastError: n8n.err,
      capabilities: ['Webhook trigger orchestration', 'Async workflow bridge'],
      costConstraint: 'Self-hosted free tier hoặc Cloud plan',
      setupInstructions: 'Thêm N8N_WEBHOOK_BASE_URL (HTTPS công khai) và N8N_API_KEY nếu dùng webhook.',
      envKeys: ['N8N_WEBHOOK_BASE_URL', 'N8N_API_KEY'],
      supportsLiveProbe: envPresent('N8N_WEBHOOK_BASE_URL'),
      note: envPresent('N8N_WEBHOOK_BASE_URL')
        ? 'Đã cấu hình N8N_WEBHOOK_BASE_URL (chưa xác minh webhook handshake).'
        : 'Chưa cấu hình n8n webhook.',
    },
    {
      id: 'postiz',
      name: 'Postiz',
      kind: 'social_ops',
      state: postiz.state,
      keyPresent: envPresent('POSTIZ_API_URL', 'POSTIZ_API_KEY'),
      permissionStatus: postiz.permissionStatus,
      lastVerifiedAt: postiz.at,
      lastError: postiz.err,
      capabilities: ['Social scheduling bridge', 'Channel status sync'],
      costConstraint: 'Self-hosted free tier hoặc gói Cloud',
      setupInstructions: 'Cấu hình POSTIZ_API_URL (HTTPS) và POSTIZ_API_KEY phía server.',
      envKeys: ['POSTIZ_API_URL', 'POSTIZ_API_KEY'],
      supportsLiveProbe: envPresent('POSTIZ_API_URL', 'POSTIZ_API_KEY'),
      note: envPresent('POSTIZ_API_URL', 'POSTIZ_API_KEY')
        ? 'Đã cấu hình Postiz API (chưa xác minh live probe).'
        : 'Chưa cấu hình Postiz API.',
    },
    {
      id: 'payos',
      name: 'PayOS',
      kind: 'payment',
      state: payos.state,
      keyPresent: envPresent('PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'),
      permissionStatus: payos.permissionStatus,
      lastVerifiedAt: payos.at,
      lastError: payos.err,
      capabilities: ['Payment webhook verification', 'VietQR checkout (chỉ bật sau GATE 04)'],
      costConstraint: 'Phí giao dịch ngân hàng/cổng — cần Owner phê duyệt GATE 04',
      setupInstructions: 'Chỉ cấu hình sau GATE 04: PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY.',
      envKeys: ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'],
      supportsLiveProbe: false,
      note: 'Tác vụ tài chính nhạy cảm: mặc định khóa cho đến khi Owner phê duyệt GATE 04.',
    },
    {
      id: 'base44',
      name: 'Base44',
      kind: 'app_builder',
      state: 'MANUAL_HANDOFF',
      keyPresent: false,
      permissionStatus: 'manual_only',
      lastVerifiedAt: null,
      lastError: null,
      capabilities: ['Consolidated prompt export', 'Manual builder handoff'],
      costConstraint: 'Theo hạn mức gói Base44 hiện có',
      setupInstructions: 'Chưa có API điều phối công khai — chuyển giao prompt đã kiểm duyệt thủ công.',
      envKeys: [],
      supportsLiveProbe: false,
      note: 'MANUAL_HANDOFF: sao chép gói SMP đã phê duyệt để triển khai trên Base44.',
    },
  ];
}

function estimateCostUsd(provider: AiProviderId, inTok: number, outTok: number): number {
  const rates: Record<AiProviderId, [number, number]> = {
    gemini: [0.00015, 0.0006],
    openai: [0.00015, 0.0006],
    anthropic: [0.003, 0.015],
    openai_compatible: [0, 0],
  };
  const [inRate, outRate] = rates[provider];
  return Number((((inTok / 1000) * inRate) + ((outTok / 1000) * outRate)).toFixed(6));
}

export async function runAiCompletion(req: AiCompletionRequest): Promise<AiCompletionResult> {
  if (
    typeof req.budgetCapUsd === 'number' &&
    typeof req.currentSpentUsd === 'number' &&
    req.currentSpentUsd >= req.budgetCapUsd
  ) {
    throw new Error('Đã chạm trần ngân sách AI (budget cap). Dừng thực thi để kiểm soát chi phí.');
  }

  const model = req.model || DEFAULT_MODELS[req.provider];
  const timeoutMs = Math.min(45_000, Math.max(3_000, req.timeoutMs || 25_000));
  const maxRetries = Math.min(2, Math.max(0, req.maxRetries ?? 1));
  const startedAt = Date.now();

  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      if (req.provider === 'gemini') {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) throw new Error('NOT_CONFIGURED: GEMINI_API_KEY chưa được cấu hình.');
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const interaction = await ai.interactions.create({
          model,
          input: req.system ? `${req.system}\n\n${req.prompt}` : req.prompt,
        });
        const text = interaction.output_text || '';
        const inputTokens = Math.ceil((req.prompt.length + (req.system?.length || 0)) / 4);
        const outputTokens = Math.ceil(text.length / 4);
        recordAdapterProbeResult('gemini', true);
        return {
          provider: 'gemini',
          model,
          text,
          inputTokens,
          outputTokens,
          estimatedCostUsd: estimateCostUsd('gemini', inputTokens, outputTokens),
          latencyMs: Date.now() - startedAt,
        };
      }

      if (req.provider === 'openai' || req.provider === 'openai_compatible') {
        const isCompat = req.provider === 'openai_compatible';
        const apiKey = isCompat ? process.env.OPENAI_COMPAT_API_KEY : process.env.OPENAI_API_KEY;
        const baseUrl = isCompat
          ? (process.env.OPENAI_COMPAT_BASE_URL || '').replace(/\/+$/, '')
          : 'https://api.openai.com/v1';
        if (!apiKey || !baseUrl) {
          throw new Error(`NOT_CONFIGURED: Chưa cấu hình khóa/endpoint cho ${req.provider}.`);
        }
        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [
              ...(req.system ? [{ role: 'system', content: req.system }] : []),
              { role: 'user', content: req.prompt },
            ],
          }),
          redirect: 'error',
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) throw new Error(`${req.provider} HTTP ${res.status}`);
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        const text = json.choices?.[0]?.message?.content || '';
        const inputTokens = json.usage?.prompt_tokens || Math.ceil(req.prompt.length / 4);
        const outputTokens = json.usage?.completion_tokens || Math.ceil(text.length / 4);
        recordAdapterProbeResult(req.provider, true);
        return {
          provider: req.provider,
          model,
          text,
          inputTokens,
          outputTokens,
          estimatedCostUsd: estimateCostUsd(req.provider, inputTokens, outputTokens),
          latencyMs: Date.now() - startedAt,
        };
      }

      if (req.provider === 'anthropic') {
        const apiKey = process.env.ANTHROPIC_API_KEY;
        if (!apiKey) throw new Error('NOT_CONFIGURED: ANTHROPIC_API_KEY chưa được cấu hình.');
        const res = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model,
            max_tokens: 2048,
            ...(req.system ? { system: req.system } : {}),
            messages: [{ role: 'user', content: req.prompt }],
          }),
          redirect: 'error',
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) throw new Error(`anthropic HTTP ${res.status}`);
        const json = (await res.json()) as {
          content?: Array<{ text?: string }>;
          usage?: { input_tokens?: number; output_tokens?: number };
        };
        const text = json.content?.map((c) => c.text || '').join('') || '';
        const inputTokens = json.usage?.input_tokens || Math.ceil(req.prompt.length / 4);
        const outputTokens = json.usage?.output_tokens || Math.ceil(text.length / 4);
        recordAdapterProbeResult('anthropic', true);
        return {
          provider: 'anthropic',
          model,
          text,
          inputTokens,
          outputTokens,
          estimatedCostUsd: estimateCostUsd('anthropic', inputTokens, outputTokens),
          latencyMs: Date.now() - startedAt,
        };
      }
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('NOT_CONFIGURED:')) throw err;
      recordAdapterProbeResult(req.provider, false, msg || 'Probe error');
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('AI Gateway request failed.');
}
