import crypto from 'node:crypto';
import { redactSecrets } from './security.ts';
import type { PersistedAdapterVerification } from './src/types.ts';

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

export type GatewayErrorCode =
  | 'NOT_CONFIGURED'
  | 'AUTH_401'
  | 'FORBIDDEN_403'
  | 'MODEL_NOT_FOUND_404'
  | 'QUOTA_429'
  | 'UPSTREAM_5XX'
  | 'TIMEOUT'
  | 'EMPTY_RESPONSE'
  | 'INVALID_RESPONSE'
  | 'BAD_REQUEST_400'
  | 'NETWORK_ERROR'
  | 'BUDGET_EXCEEDED'
  | 'UNKNOWN';

export interface AiProviderStatus {
  id: AiProviderId;
  name: string;
  state: AdapterStatus;
  defaultModel: string;
  modelSource?: 'env_override' | 'auto_discovery' | 'default';
  endpointConfigured: boolean;
  lastVerifiedAt: string | null;
  lastError: string | null;
  errorCode?: string | null;
  httpStatus?: number | null;
  remediation?: string | null;
  availableFlashModels?: string[];
  latencyMs?: number | null;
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
  errorCode?: string | null;
  httpStatus?: number | null;
  remediation?: string | null;
  model?: string | null;
  availableFlashModels?: string[];
  latencyMs?: number | null;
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
  responseJsonSchema?: Record<string, unknown>;
  timeoutMs?: number;
  maxRetries?: number;
  budgetCapUsd?: number;
  currentSpentUsd?: number;
  /** Internal/test base URL override for Gemini REST API. Never accept from untrusted HTTP input. */
  geminiBaseUrl?: string;
}

export interface AiCompletionResult {
  provider: AiProviderId;
  model: string;
  text: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  latencyMs: number;
  availableFlashModels?: string[];
}

export interface GeminiModelDiscoveryResult {
  models: string[];
  flashModels: string[];
  selectedModel: string;
  selectionSource: 'env_override' | 'auto_discovery';
  cacheHit?: boolean;
}

export class GatewayError extends Error {
  readonly code: GatewayErrorCode;
  readonly httpStatus: number | null;
  readonly remediation: string;
  readonly availableFlashModels?: string[];
  readonly retryable: boolean;

  constructor(params: {
    code: GatewayErrorCode;
    message: string;
    httpStatus?: number | null;
    remediation: string;
    availableFlashModels?: string[];
    retryable?: boolean;
  }) {
    super(redactSecrets(params.message));
    this.name = 'GatewayError';
    this.code = params.code;
    this.httpStatus = params.httpStatus ?? null;
    this.remediation = redactSecrets(params.remediation);
    this.availableFlashModels = params.availableFlashModels;
    this.retryable = Boolean(params.retryable);
  }
}

export const GEMINI_PROBE_TIMEOUT_MS = 12_000;
const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com';

// Deprecated or retiring models MUST NEVER be auto-selected.
const DEPRECATED_MODEL_PATTERNS = [
  /^gemini-1\.0/i,
  /^gemini-1\.5/i,
  /^gemini-2\.0/i,
  /^gemini-pro$/i,
  /^gemini-pro-vision$/i,
  /^lyria-realtime/i,
];

// Non-text or specialized modalities ineligible for general text/JSON Factory operations.
const NON_TEXT_MODEL_PATTERNS = [
  /image/i,
  /tts/i,
  /audio/i,
  /live/i,
  /omni/i,
  /embed/i,
  /transcribe/i,
  /translate/i,
  /lyria/i,
  /genie/i,
  /veo/i,
  /imagen/i,
  /aqa/i,
  /robotics/i,
  /computer-use/i,
  /decision/i,
  /deep-research/i,
  /antigravity/i,
  /thinking/i,
];

// Known paid-only models skipped during automatic free-tier Flash selection.
const PAID_ONLY_MODEL_PATTERNS = [
  /^gemini-4-carbon/i,
  /^gemini-4-neon/i,
  /^gemini-4-argon/i,
  /nano-banana/i,
];

// Priority order among live-returned free-tier-compatible Flash models.
// Verified live: gemini-3.5-flash-lite & gemini-flash-lite-latest respond HTTP 200 (~1s),
// whereas gemini-2.5-flash* may return 404 despite appearing in models.list and gemini-helium may return 503.
const PREFERRED_FREE_FLASH_ORDER = [
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.5-flash',
  'gemini-3.6-flash',
  'gemini-3.7-flash',
  'gemini-3.8-flash',
  'gemini-flash-latest',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-helium',
  'gemini-4-helium',
];

const DEFAULT_OTHER_MODELS: Record<Exclude<AiProviderId, 'gemini'>, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-sonnet-latest',
  openai_compatible: process.env.OPENAI_COMPAT_MODEL || 'default-model',
};

export function normalizeModelName(raw: string): string {
  return String(raw || '').trim().replace(/^models\//i, '');
}

export function getConfiguredGeminiModel(): string | null {
  const raw = process.env.GEMINI_MODEL?.trim();
  return raw ? normalizeModelName(raw) : null;
}

export function getActiveGeminiModelLabel(): string {
  return getConfiguredGeminiModel() || 'Auto Flash (live discovery)';
}

export function isEligibleFreeFlashModel(rawName: string): boolean {
  const name = normalizeModelName(rawName);
  if (!name) return false;
  if (DEPRECATED_MODEL_PATTERNS.some((re) => re.test(name))) return false;
  if (NON_TEXT_MODEL_PATTERNS.some((re) => re.test(name))) return false;
  if (PAID_ONLY_MODEL_PATTERNS.some((re) => re.test(name))) return false;
  return /flash|helium/i.test(name);
}

export function rankCompatibleFlashModels(rawModels: string[]): string[] {
  const unique = Array.from(
    new Set(rawModels.map(normalizeModelName).filter(isEligibleFreeFlashModel))
  );
  return unique.sort((a, b) => {
    const idxA = PREFERRED_FREE_FLASH_ORDER.indexOf(a.toLowerCase());
    const idxB = PREFERRED_FREE_FLASH_ORDER.indexOf(b.toLowerCase());
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    // Prefer non-preview stable models over preview models if not explicitly ranked
    const prevA = /preview|exp/i.test(a) ? 1 : 0;
    const prevB = /preview|exp/i.test(b) ? 1 : 0;
    if (prevA !== prevB) return prevA - prevB;
    return a.localeCompare(b);
  });
}

// Secondary in-memory mirror ONLY for fast non-persistent callers.
// Production and server routes MUST pass store.adapterVerifications as the source of truth.
const MEMORY_PROBE_CACHE = new Map<string, PersistedAdapterVerification>();

export function recordAdapterProbeResult(
  id: string,
  ok: boolean,
  error?: string,
  explicitState?: 'CONNECTED' | 'ERROR' | 'DISCONNECTED',
  extra?: Partial<Omit<PersistedAdapterVerification, 'id' | 'state' | 'lastVerifiedAt' | 'lastError'>>
): PersistedAdapterVerification {
  const record: PersistedAdapterVerification = {
    id,
    state: explicitState || (ok ? 'CONNECTED' : 'ERROR'),
    lastVerifiedAt: new Date().toISOString(),
    lastError: error ? redactSecrets(error).slice(0, 400) : null,
    latencyMs: extra?.latencyMs ?? null,
    model: extra?.model ?? null,
    availableFlashModels: extra?.availableFlashModels,
    errorCode: extra?.errorCode ?? null,
    httpStatus: extra?.httpStatus ?? null,
    remediation: extra?.remediation ? redactSecrets(extra.remediation).slice(0, 400) : null,
    source: extra?.source || 'live_probe',
  };
  MEMORY_PROBE_CACHE.set(id, record);
  return record;
}

export function clearMemoryProbeCache(): void {
  MEMORY_PROBE_CACHE.clear();
  MODEL_DISCOVERY_CACHE.clear();
}

const MODEL_DISCOVERY_CACHE_TTL_MS = 5 * 60_000;
const MODEL_DISCOVERY_CACHE = new Map<string, { expiresAt: number; result: GeminiModelDiscoveryResult }>();

export function clearModelDiscoveryCache(): void {
  MODEL_DISCOVERY_CACHE.clear();
}

function makeDiscoveryCacheKey(baseUrl: string, apiKey: string, requestedModel: string | null): string {
  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 12);
  return `${baseUrl}::${keyHash}::${requestedModel || '__auto__'}`;
}

function getPersistedVerification(
  id: string,
  persistedMap?: Record<string, PersistedAdapterVerification>
): PersistedAdapterVerification | undefined {
  if (persistedMap && Object.prototype.hasOwnProperty.call(persistedMap, id)) {
    return persistedMap[id];
  }
  // When a persisted DB map is supplied (production / hydrated store), NEVER fall back
  // to ephemeral process memory — avoids lying about unpersisted state across instances.
  if (persistedMap) return undefined;
  return MEMORY_PROBE_CACHE.get(id);
}

function resolveKeyedState(
  id: string,
  configured: boolean,
  persistedMap?: Record<string, PersistedAdapterVerification>
): {
  state: AdapterStatus;
  permissionStatus: ExternalAdapterStatus['permissionStatus'];
  at: string | null;
  err: string | null;
  errorCode: string | null;
  httpStatus: number | null;
  remediation: string | null;
  model: string | null;
  availableFlashModels?: string[];
  latencyMs: number | null;
} {
  if (!configured) {
    return {
      state: 'NOT_CONFIGURED',
      permissionStatus: 'missing',
      at: null,
      err: null,
      errorCode: null,
      httpStatus: null,
      remediation: null,
      model: null,
      latencyMs: null,
    };
  }
  const probe = getPersistedVerification(id, persistedMap);
  if (probe) {
    return {
      state: probe.state,
      permissionStatus: probe.state === 'CONNECTED' ? 'verified' : 'unverified',
      at: probe.lastVerifiedAt,
      err: probe.lastError || null,
      errorCode: probe.errorCode || null,
      httpStatus: typeof probe.httpStatus === 'number' ? probe.httpStatus : null,
      remediation: probe.remediation || null,
      model: probe.model || null,
      availableFlashModels: probe.availableFlashModels,
      latencyMs: typeof probe.latencyMs === 'number' ? probe.latencyMs : null,
    };
  }
  return {
    state: 'CONFIGURED',
    permissionStatus: 'unverified',
    at: null,
    err: null,
    errorCode: null,
    httpStatus: null,
    remediation: null,
    model: null,
    latencyMs: null,
  };
}

function envPresent(...keys: string[]): boolean {
  return keys.every((k) => Boolean(process.env[k]?.trim()));
}

function redactWithKey(text: string, secret?: string): string {
  let out = redactSecrets(text);
  if (secret && secret.length >= 6) {
    out = out.split(secret).join('[REDACTED_KEY]');
  }
  return out;
}

export function classifyHttpProviderError(params: {
  provider: string;
  httpStatus: number;
  bodyText: string;
  model?: string;
  availableFlashModels?: string[];
  secret?: string;
}): GatewayError {
  const { provider, httpStatus, model, availableFlashModels, secret } = params;
  const safeBody = redactWithKey(params.bodyText || '', secret).slice(0, 300);
  const lower = safeBody.toLowerCase();

  // Gemini often returns HTTP 400 with API_KEY_INVALID
  if (
    httpStatus === 401 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key')
  ) {
    return new GatewayError({
      code: 'AUTH_401',
      httpStatus,
      message: `${provider} từ chối xác thực (HTTP ${httpStatus}): API Key không hợp lệ hoặc đã hết hạn.`,
      remediation:
        'Kiểm tra lại giá trị GEMINI_API_KEY trong Vercel Environment Variables (hoặc Settings > Secrets) rồi redeploy. Không dán API Key vào giao diện hoặc chat.',
      retryable: false,
    });
  }

  if (httpStatus === 403 || lower.includes('permission_denied')) {
    return new GatewayError({
      code: 'FORBIDDEN_403',
      httpStatus,
      message: `${provider} từ chối quyền truy cập (HTTP 403)${model ? ` cho model "${model}"` : ''}.`,
      remediation:
        'API Key có thể bị giới hạn referrer/IP, chưa bật Generative Language API, hoặc model yêu cầu gói trả phí. Kiểm tra cấu hình key trên Google AI Studio.',
      retryable: false,
    });
  }

  if (httpStatus === 404 || lower.includes('not_found') || lower.includes('is not found')) {
    const hint = availableFlashModels?.length
      ? ` Gợi ý model Flash khả dụng: ${availableFlashModels.slice(0, 4).join(', ')}.`
      : '';
    return new GatewayError({
      code: 'MODEL_NOT_FOUND_404',
      httpStatus,
      message: `${provider} không tìm thấy model${model ? ` "${model}"` : ''} (HTTP 404).${hint}`,
      remediation:
        'Xóa biến GEMINI_MODEL để hệ thống tự chọn model Flash khả dụng từ API chính thức, hoặc đặt GEMINI_MODEL đúng tên model được tài khoản hỗ trợ.',
      availableFlashModels,
      retryable: false,
    });
  }

  if (httpStatus === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return new GatewayError({
      code: 'QUOTA_429',
      httpStatus,
      message: `${provider} vượt hạn mức quota / rate limit (HTTP 429).`,
      remediation:
        'Hạn mức miễn phí (RPM/RPD) đã tạm chạm trần hoặc model đang gọi yêu cầu quota cao hơn. Đợi 1 phút rồi thử lại, hoặc đặt GEMINI_MODEL sang model Flash Lite miễn phí.',
      retryable: true,
    });
  }

  if (httpStatus >= 500) {
    return new GatewayError({
      code: 'UPSTREAM_5XX',
      httpStatus,
      message: `Máy chủ ${provider} gặp sự cố tạm thời (HTTP ${httpStatus}).`,
      remediation: 'Đây là lỗi phía nhà cung cấp AI. Vui lòng thử lại sau ít phút.',
      retryable: true,
    });
  }

  if (httpStatus === 400) {
    return new GatewayError({
      code: 'BAD_REQUEST_400',
      httpStatus,
      message: `${provider} từ chối yêu cầu không hợp lệ (HTTP 400): ${safeBody || 'Bad Request'}.`,
      remediation: 'Kiểm tra tham số GEMINI_MODEL hoặc định dạng dữ liệu đầu vào rồi thử lại.',
      retryable: false,
    });
  }

  return new GatewayError({
    code: 'UNKNOWN',
    httpStatus,
    message: `${provider} trả lỗi HTTP ${httpStatus}${safeBody ? `: ${safeBody}` : ''}.`,
    remediation: 'Kiểm tra trạng thái dịch vụ và cấu hình biến môi trường máy chủ rồi thử lại.',
    retryable: false,
  });
}

export function normalizeGatewayError(err: unknown, provider: string, secret?: string): GatewayError {
  if (err instanceof GatewayError) return err;

  const name = err instanceof Error ? err.name : '';
  const rawMsg = redactWithKey(err instanceof Error ? err.message : String(err || ''), secret);
  const lower = rawMsg.toLowerCase();

  if (name === 'AbortError' || name === 'TimeoutError' || lower.includes('timed out') || lower.includes('aborted')) {
    return new GatewayError({
      code: 'TIMEOUT',
      httpStatus: 504,
      message: `${provider} quá thời gian chờ và đã hủy request (TIMEOUT).`,
      remediation:
        'Kết nối tới nhà cung cấp AI phản hồi chậm hơn giới hạn cho phép. Kiểm tra mạng/vùng deploy Vercel hoặc thử lại sau vài giây.',
      retryable: false,
    });
  }

  if (lower.startsWith('not_configured:')) {
    return new GatewayError({
      code: 'NOT_CONFIGURED',
      httpStatus: null,
      message: rawMsg.replace(/^not_configured:\s*/i, ''),
      remediation: 'Cấu hình biến môi trường API Key phía server (không dùng tiền tố VITE_) rồi redeploy.',
      retryable: false,
    });
  }

  return new GatewayError({
    code: 'NETWORK_ERROR',
    httpStatus: null,
    message: `${provider} gặp lỗi mạng hoặc kết nối không ổn định: ${rawMsg || 'Network error'}.`,
    remediation: 'Kiểm tra kết nối outbound HTTPS và thử lại.',
    retryable: true,
  });
}

function getSafeBaseUrl(override?: string): string {
  const raw = (override || '').trim();
  if (!raw) return DEFAULT_GEMINI_BASE_URL;
  return raw.replace(/\/+$/, '');
}

async function fetchWithDeadline(
  url: string,
  init: RequestInit,
  deadlineMs: number,
  providerLabel: string,
  secret?: string
): Promise<Response> {
  const remainingMs = Math.max(1, deadlineMs - Date.now());
  if (remainingMs <= 1) {
    throw new GatewayError({
      code: 'TIMEOUT',
      httpStatus: 504,
      message: `${providerLabel} quá thời gian chờ trước khi gửi request (TIMEOUT).`,
      remediation: 'Thử lại hoặc kiểm tra độ trễ mạng tới máy chủ AI.',
      retryable: false,
    });
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, remainingMs);

  try {
    return await fetch(url, {
      ...init,
      redirect: 'error',
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new GatewayError({
        code: 'TIMEOUT',
        httpStatus: 504,
        message: `${providerLabel} quá thời gian chờ (${Math.round(remainingMs)}ms) và đã hủy request (TIMEOUT).`,
        remediation:
          'Yêu cầu đã được hủy an toàn để tránh treo serverless. Kiểm tra độ trễ mạng hoặc thử lại.',
        retryable: false,
      });
    }
    throw normalizeGatewayError(err, providerLabel, secret);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Discovers real available Gemini models using the official models.list REST endpoint.
 * API key is sent strictly via the `x-goog-api-key` HTTP header (never in the URL query string).
 */
export async function discoverGeminiModels(options: {
  apiKey: string;
  baseUrl?: string;
  deadlineMs: number;
  requestedModel?: string | null;
  skipCache?: boolean;
}): Promise<GeminiModelDiscoveryResult> {
  const { apiKey, deadlineMs, skipCache } = options;
  const baseUrl = getSafeBaseUrl(options.baseUrl);
  const envModel = options.requestedModel ? normalizeModelName(options.requestedModel) : getConfiguredGeminiModel();
  const cacheKey = makeDiscoveryCacheKey(baseUrl, apiKey, envModel);
  if (!skipCache) {
    const cached = MODEL_DISCOVERY_CACHE.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { ...cached.result, cacheHit: true };
    }
  }

  const res = await fetchWithDeadline(
    `${baseUrl}/v1beta/models?pageSize=100`,
    {
      method: 'GET',
      headers: {
        'x-goog-api-key': apiKey,
        'User-Agent': 'aistudio-build',
        Accept: 'application/json',
      },
    },
    deadlineMs,
    'Google Gemini',
    apiKey
  );

  const bodyText = await res.text();
  if (!res.ok) {
    throw classifyHttpProviderError({
      provider: 'Google Gemini',
      httpStatus: res.status,
      bodyText,
      model: envModel || undefined,
      secret: apiKey,
    });
  }

  let parsed: { models?: Array<{ name?: string; supportedGenerationMethods?: string[] }> };
  try {
    parsed = JSON.parse(bodyText) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
  } catch {
    throw new GatewayError({
      code: 'INVALID_RESPONSE',
      httpStatus: res.status,
      message: 'Danh sách model trả về từ Gemini API không đúng định dạng JSON.',
      remediation: 'Kiểm tra kết nối hoặc thử lại sau.',
      retryable: false,
    });
  }

  if (!Array.isArray(parsed.models)) {
    throw new GatewayError({
      code: 'INVALID_RESPONSE',
      httpStatus: res.status,
      message: 'Phản hồi models.list từ Gemini API thiếu mảng models hợp lệ.',
      remediation: 'Kiểm tra quyền truy cập của GEMINI_API_KEY trên Google AI Studio.',
      retryable: false,
    });
  }

  const textCapableModels = parsed.models
    .filter(
      (m) =>
        typeof m?.name === 'string' &&
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent')
    )
    .map((m) => normalizeModelName(m.name as string));

  const flashModels = rankCompatibleFlashModels(textCapableModels);

  if (envModel) {
    if (!textCapableModels.includes(envModel)) {
      throw new GatewayError({
        code: 'MODEL_NOT_FOUND_404',
        httpStatus: 404,
        message: `Model cấu hình "${envModel}" không khả dụng hoặc không hỗ trợ generateContent trên API Key hiện tại.${
          flashModels.length ? ` Model Flash khả dụng: ${flashModels.slice(0, 4).join(', ')}.` : ''
        }`,
        remediation:
          'Xóa biến GEMINI_MODEL để tự động chọn model Flash khả dụng, hoặc đổi GEMINI_MODEL sang một model trong danh sách khả dụng.',
        availableFlashModels: flashModels.slice(0, 8),
        retryable: false,
      });
    }
    const resObj: GeminiModelDiscoveryResult = {
      models: textCapableModels,
      flashModels: flashModels.slice(0, 8),
      selectedModel: envModel,
      selectionSource: 'env_override',
      cacheHit: false,
    };
    MODEL_DISCOVERY_CACHE.set(cacheKey, { expiresAt: Date.now() + MODEL_DISCOVERY_CACHE_TTL_MS, result: resObj });
    return resObj;
  }

  const selectedModel = flashModels[0];
  if (!selectedModel) {
    throw new GatewayError({
      code: 'MODEL_NOT_FOUND_404',
      httpStatus: 404,
      message: 'Không tìm thấy model Flash văn bản tương thích miễn phí nào từ danh sách Gemini API.',
      remediation:
        'Kiểm tra quyền truy cập của GEMINI_API_KEY trên Google AI Studio hoặc chỉ định rõ GEMINI_MODEL hợp lệ.',
      availableFlashModels: [],
      retryable: false,
    });
  }

  const resObj: GeminiModelDiscoveryResult = {
    models: textCapableModels,
    flashModels: flashModels.slice(0, 8),
    selectedModel,
    selectionSource: 'auto_discovery',
    cacheHit: false,
  };
  MODEL_DISCOVERY_CACHE.set(cacheKey, { expiresAt: Date.now() + MODEL_DISCOVERY_CACHE_TTL_MS, result: resObj });
  return resObj;
}

export interface GeminiGenerateOptions {
  prompt: string;
  system?: string;
  model?: string | null;
  responseJsonSchema?: Record<string, unknown>;
  timeoutMs?: number;
  baseUrl?: string;
  maxOutputTokens?: number;
  temperature?: number;
  /** Optional pre-discovered model list to avoid repeating models.list during non-probe flows. */
  skipModelDiscovery?: boolean;
  /** Always bypass model discovery cache (used by live probes). */
  skipDiscoveryCache?: boolean;
  /** Enforce non-empty text (always true for probes and Factory outputs). */
  requireText?: boolean;
}

export async function runGeminiGenerateContent(
  options: GeminiGenerateOptions
): Promise<AiCompletionResult & { availableFlashModels: string[]; selectionSource: 'env_override' | 'auto_discovery' | 'explicit'; cacheHitDiscovery: boolean }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GatewayError({
      code: 'NOT_CONFIGURED',
      httpStatus: null,
      message: 'GEMINI_API_KEY chưa được cấu hình phía máy chủ.',
      remediation: 'Thêm GEMINI_API_KEY vào Vercel Environment Variables (hoặc Settings > Secrets) rồi redeploy.',
      retryable: false,
    });
  }

  const startedAt = Date.now();
  const timeoutMs = Math.min(45_000, Math.max(500, options.timeoutMs ?? 25_000));
  const deadlineMs = startedAt + timeoutMs;
  const baseUrl = getSafeBaseUrl(options.baseUrl);
  const explicitModel = options.model ? normalizeModelName(options.model) : null;

  let selectedModel: string;
  let availableFlashModels: string[] = [];
  let selectionSource: 'env_override' | 'auto_discovery' | 'explicit' = 'explicit';
  let cacheHitDiscovery = false;

  if (options.skipModelDiscovery && explicitModel) {
    selectedModel = explicitModel;
  } else {
    const discovered = await discoverGeminiModels({
      apiKey,
      baseUrl,
      deadlineMs,
      requestedModel: explicitModel,
      skipCache: options.skipDiscoveryCache,
    });
    selectedModel = discovered.selectedModel;
    availableFlashModels = discovered.flashModels;
    selectionSource = explicitModel ? 'explicit' : discovered.selectionSource;
    cacheHitDiscovery = Boolean(discovered.cacheHit);
  }

  const generationConfig: Record<string, unknown> = {};
  if (options.responseJsonSchema) {
    generationConfig.responseMimeType = 'application/json';
    generationConfig.responseSchema = options.responseJsonSchema;
  }
  if (typeof options.maxOutputTokens === 'number' && options.maxOutputTokens > 0) {
    generationConfig.maxOutputTokens = Math.min(8192, Math.floor(options.maxOutputTokens));
  }
  if (typeof options.temperature === 'number' && Number.isFinite(options.temperature)) {
    generationConfig.temperature = Math.min(2, Math.max(0, options.temperature));
  }

  const payload: Record<string, unknown> = {
    contents: [
      {
        role: 'user',
        parts: [{ text: options.prompt }],
      },
    ],
    ...(options.system
      ? {
          systemInstruction: {
            parts: [{ text: options.system }],
          },
        }
      : {}),
    ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {}),
  };

  const res = await fetchWithDeadline(
    `${baseUrl}/v1beta/models/${encodeURIComponent(selectedModel)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
        'User-Agent': 'aistudio-build',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    },
    deadlineMs,
    'Google Gemini',
    apiKey
  );

  const bodyText = await res.text();
  if (!res.ok) {
    if (res.status === 404) {
      MODEL_DISCOVERY_CACHE.delete(makeDiscoveryCacheKey(baseUrl, apiKey, explicitModel || getConfiguredGeminiModel()));
    }
    throw classifyHttpProviderError({
      provider: 'Google Gemini',
      httpStatus: res.status,
      bodyText,
      model: selectedModel,
      availableFlashModels,
      secret: apiKey,
    });
  }

  let json: {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
    promptFeedback?: { blockReason?: string };
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  };
  try {
    json = JSON.parse(bodyText);
  } catch {
    throw new GatewayError({
      code: 'INVALID_RESPONSE',
      httpStatus: res.status,
      message: `Phản hồi generateContent từ "${selectedModel}" không phải JSON hợp lệ.`,
      remediation: 'Thử lại sau hoặc kiểm tra proxy/gateway upstream.',
      availableFlashModels,
      retryable: false,
    });
  }

  if (!Array.isArray(json.candidates) || json.candidates.length === 0) {
    const blockReason = json.promptFeedback?.blockReason;
    throw new GatewayError({
      code: 'EMPTY_RESPONSE',
      httpStatus: res.status,
      message: blockReason
        ? `Gemini chặn phản hồi (${blockReason}) và không trả về nội dung hợp lệ.`
        : `Gemini (${selectedModel}) trả về phản hồi rỗng (không có candidates).`,
      remediation: 'Không ghi nhận CONNECTED khi phản hồi rỗng. Thử lại hoặc chọn GEMINI_MODEL Flash khác.',
      availableFlashModels,
      retryable: false,
    });
  }

  const text = (json.candidates[0]?.content?.parts || [])
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('')
    .trim();

  if (options.requireText !== false && !text) {
    const finishReason = json.candidates[0]?.finishReason;
    throw new GatewayError({
      code: 'EMPTY_RESPONSE',
      httpStatus: res.status,
      message: `Gemini (${selectedModel}) trả về nội dung văn bản rỗng${finishReason ? ` (finishReason: ${finishReason})` : ''}.`,
      remediation: 'Không ghi nhận CONNECTED khi nội dung phản hồi rỗng. Vui lòng thử lại hoặc đổi model.',
      availableFlashModels,
      retryable: false,
    });
  }

  const inputTokens =
    typeof json.usageMetadata?.promptTokenCount === 'number'
      ? json.usageMetadata.promptTokenCount
      : Math.ceil((options.prompt.length + (options.system?.length || 0)) / 4);
  const outputTokens =
    typeof json.usageMetadata?.candidatesTokenCount === 'number'
      ? json.usageMetadata.candidatesTokenCount
      : Math.ceil(text.length / 4);

  return {
    provider: 'gemini',
    model: selectedModel,
    text,
    inputTokens,
    outputTokens,
    estimatedCostUsd: estimateCostUsd('gemini', inputTokens, outputTokens),
    latencyMs: Date.now() - startedAt,
    availableFlashModels,
    selectionSource,
    cacheHitDiscovery,
  };
}

/**
 * Live Gemini probe: hard-capped at <= 12 seconds total, ZERO retries,
 * official models.list + generateContent, strict response validation.
 */
export async function probeGeminiLive(options?: {
  timeoutMs?: number;
  baseUrl?: string;
}): Promise<{
  ok: boolean;
  model: string;
  latencyMs: number;
  availableFlashModels: string[];
  selectionSource: 'env_override' | 'auto_discovery' | 'explicit';
  responsePreview: string;
}> {
  const effectiveTimeout = Math.min(GEMINI_PROBE_TIMEOUT_MS, Math.max(200, options?.timeoutMs ?? GEMINI_PROBE_TIMEOUT_MS));
  const result = await runGeminiGenerateContent({
    prompt: 'Reply strictly with OK',
    timeoutMs: effectiveTimeout,
    baseUrl: options?.baseUrl,
    skipDiscoveryCache: true,
    requireText: true,
  });
  const preview = result.text.trim().slice(0, 60);
  if (!preview) {
    throw new GatewayError({
      code: 'EMPTY_RESPONSE',
      httpStatus: 200,
      message: 'Phản hồi probe Gemini rỗng — không xác nhận CONNECTED.',
      remediation: 'Thử lại sau hoặc kiểm tra GEMINI_MODEL.',
      availableFlashModels: result.availableFlashModels,
    });
  }
  return {
    ok: true,
    model: result.model,
    latencyMs: result.latencyMs,
    availableFlashModels: result.availableFlashModels,
    selectionSource: result.selectionSource,
    responsePreview: preview,
  };
}

export function listAiProviderStatuses(
  persistedVerifications?: Record<string, PersistedAdapterVerification>
): AiProviderStatus[] {
  const compatUrl = envPresent('OPENAI_COMPAT_BASE_URL');
  const compatKey = envPresent('OPENAI_COMPAT_API_KEY');
  const configuredGeminiModel = getConfiguredGeminiModel();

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
      configuredNote: configuredGeminiModel
        ? `Đã phát hiện GEMINI_API_KEY (model cấu hình: ${configuredGeminiModel}, chưa chạy probe xác minh).`
        : 'Đã phát hiện GEMINI_API_KEY (chế độ tự chọn model Flash miễn phí qua API chính thức, chưa chạy probe xác minh).',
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
    const resolved = resolveKeyedState(e.id, e.configured, persistedVerifications);
    const defaultModel =
      e.id === 'gemini'
        ? resolved.model || configuredGeminiModel || 'auto-flash'
        : DEFAULT_OTHER_MODELS[e.id];
    const modelSource: AiProviderStatus['modelSource'] =
      e.id === 'gemini'
        ? configuredGeminiModel
          ? 'env_override'
          : 'auto_discovery'
        : 'default';

    return {
      id: e.id,
      name: e.name,
      state: resolved.state,
      defaultModel,
      modelSource,
      endpointConfigured: e.endpointConfigured,
      lastVerifiedAt: resolved.at,
      lastError: resolved.err,
      errorCode: resolved.errorCode,
      httpStatus: resolved.httpStatus,
      remediation: resolved.remediation,
      availableFlashModels: resolved.availableFlashModels,
      latencyMs: resolved.latencyMs,
      note:
        resolved.state === 'CONNECTED'
          ? `Đã xác minh kết nối trực tiếp${resolved.model ? ` (${resolved.model})` : ''} lúc ${resolved.at}.`
          : resolved.state === 'ERROR'
          ? `Kiểm tra thất bại: ${resolved.err || 'Lỗi kết nối.'}`
          : resolved.state === 'CONFIGURED'
          ? e.configuredNote
          : e.missingNote,
    };
  });
}

/**
 * Full 15-service Unified Connection Center.
 * Honest states only: API key presence alone reports CONFIGURED, never CONNECTED.
 */
export function listAllAdapterStatuses(
  persistedVerifications?: Record<string, PersistedAdapterVerification>
): ExternalAdapterStatus[] {
  const gh = resolveKeyedState('github', envPresent('GITHUB_TOKEN'), persistedVerifications);
  const vc = resolveKeyedState('vercel', envPresent('VERCEL_TOKEN'), persistedVerifications);
  const sb = resolveKeyedState('supabase', envPresent('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'), persistedVerifications);
  const neonKeyPresent = envPresent('NEON_API_KEY', 'NEON_PROJECT_ID') || envPresent('NEON_DATABASE_URL');
  const neon = resolveKeyedState('neon', neonKeyPresent, persistedVerifications);
  const gm = resolveKeyedState('gemini', envPresent('GEMINI_API_KEY'), persistedVerifications);
  const oa = resolveKeyedState('openai', envPresent('OPENAI_API_KEY'), persistedVerifications);
  const an = resolveKeyedState('anthropic', envPresent('ANTHROPIC_API_KEY'), persistedVerifications);
  const gdrive = resolveKeyedState('google_drive', envPresent('GOOGLE_DRIVE_OAUTH_CLIENT_ID'), persistedVerifications);
  const gsheets = resolveKeyedState('google_sheets', envPresent('GOOGLE_SHEETS_OAUTH_CLIENT_ID'), persistedVerifications);
  const socivi = resolveKeyedState('socivi', envPresent('SOCIVI_API_BASE_URL', 'SOCIVI_API_KEY'), persistedVerifications);
  const n8n = resolveKeyedState('n8n', envPresent('N8N_WEBHOOK_BASE_URL'), persistedVerifications);
  const postiz = resolveKeyedState('postiz', envPresent('POSTIZ_API_URL', 'POSTIZ_API_KEY'), persistedVerifications);
  const payos = resolveKeyedState('payos', envPresent('PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'), persistedVerifications);
  const configuredGeminiModel = getConfiguredGeminiModel();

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
      errorCode: gh.errorCode,
      httpStatus: gh.httpStatus,
      remediation: gh.remediation,
      latencyMs: gh.latencyMs,
      capabilities: ['Repo discovery', 'Branch/PR inspection', 'Actions CI status', 'Commit SHA audit'],
      costConstraint: 'Free tier (5,000 req/h authenticated, 60 req/h public)',
      setupInstructions: 'Tạo fine-grained PAT (read-only repo + actions), lưu vào GITHUB_TOKEN phía server.',
      envKeys: ['GITHUB_TOKEN'],
      supportsLiveProbe: envPresent('GITHUB_TOKEN'),
      note:
        gh.state === 'CONNECTED'
          ? 'Đã xác minh truy cập GitHub API.'
          : gh.state === 'ERROR'
          ? `Xác minh GitHub thất bại: ${gh.err || 'Lỗi kết nối.'}`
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
      errorCode: vc.errorCode,
      httpStatus: vc.httpStatus,
      remediation: vc.remediation,
      latencyMs: vc.latencyMs,
      capabilities: ['Deployment discovery', 'Preview URL check', 'Domain inventory', 'Build status'],
      costConstraint: 'Free Hobby tier (giới hạn bandwidth & serverless execution)',
      setupInstructions: 'Tạo Vercel Access Token, lưu vào VERCEL_TOKEN (và tùy chọn VERCEL_TEAM_ID hoặc VERCEL_TEAM_SLUG).',
      envKeys: ['VERCEL_TOKEN', 'VERCEL_TEAM_ID', 'VERCEL_TEAM_SLUG'],
      supportsLiveProbe: envPresent('VERCEL_TOKEN'),
      note:
        vc.state === 'CONNECTED'
          ? 'Đã xác minh truy cập Vercel API.'
          : vc.state === 'ERROR'
          ? `Xác minh Vercel thất bại: ${vc.err || 'Lỗi kết nối.'}`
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
      errorCode: sb.errorCode,
      httpStatus: sb.httpStatus,
      remediation: sb.remediation,
      latencyMs: sb.latencyMs,
      capabilities: ['PostgreSQL persistence', 'Optimistic locking', 'JWT Auth', 'RLS isolation'],
      costConstraint: 'Free tier (500MB DB, 50K MAU, pause khi không hoạt động 7 ngày)',
      setupInstructions: 'Chạy unified SQL migration, cấu hình SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.',
      envKeys: ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
      supportsLiveProbe: envPresent('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'),
      note:
        sb.state === 'CONNECTED'
          ? 'Đã xác minh kết nối Supabase PostgreSQL.'
          : sb.state === 'ERROR'
          ? `Xác minh Supabase thất bại: ${sb.err || 'Lỗi kết nối.'}`
          : sb.state === 'CONFIGURED'
          ? 'Đã cấu hình biến Supabase phía server (chưa xác minh migration).'
          : 'Bắt buộc khi APP_MODE=production (fail-closed nếu thiếu).',
    },
    {
      id: 'neon',
      name: 'Neon PostgreSQL (LAB)',
      kind: 'database',
      state: neon.state,
      keyPresent: neonKeyPresent,
      permissionStatus: neon.permissionStatus,
      lastVerifiedAt: neon.at,
      lastError: neon.err,
      errorCode: neon.errorCode,
      httpStatus: neon.httpStatus,
      remediation: neon.remediation,
      latencyMs: neon.latencyMs,
      capabilities: ['Project-scoped API check', 'Branch/DB/Compute read', 'SELECT 1 SQL probe', 'Isolated secondary LAB DB'],
      costConstraint: 'Free tier (AWS Singapore, read-only verify, không tự nâng cấp gói)',
      setupInstructions: 'Giữ Supabase làm DB chính. Cấu hình NEON_API_KEY (project-scoped), NEON_DATABASE_URL, NEON_ORG_ID, NEON_PROJECT_ID phía server.',
      envKeys: ['NEON_API_KEY', 'NEON_DATABASE_URL', 'NEON_ORG_ID', 'NEON_PROJECT_ID'],
      supportsLiveProbe: neonKeyPresent,
      note:
        neon.state === 'CONNECTED'
          ? 'Đã xác minh Neon API project-scoped và/hoặc PostgreSQL SELECT 1.'
          : neon.state === 'ERROR'
          ? `Xác minh Neon thất bại: ${neon.err || 'Lỗi kết nối hoặc thiếu quyền.'}`
          : neon.state === 'CONFIGURED'
          ? 'Đã có biến môi trường Neon phía server (chưa xác minh sống — chỉ báo CONFIGURED).'
          : 'Chưa cấu hình biến môi trường Neon (database phụ trợ/sandbox độc lập).',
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
      errorCode: gm.errorCode,
      httpStatus: gm.httpStatus,
      remediation: gm.remediation,
      model: gm.model || configuredGeminiModel || null,
      availableFlashModels: gm.availableFlashModels,
      latencyMs: gm.latencyMs,
      capabilities: ['Dynamic model discovery', 'Consolidated prompt generation', 'Blueprint synthesis', 'One Command'],
      costConstraint: 'Free tier giới hạn RPM/RPD; ưu tiên model Flash miễn phí tương thích',
      setupInstructions: 'Thêm GEMINI_API_KEY vào biến môi trường server (tùy chọn GEMINI_MODEL để ghim model cụ thể).',
      envKeys: ['GEMINI_API_KEY', 'GEMINI_MODEL'],
      supportsLiveProbe: envPresent('GEMINI_API_KEY'),
      note:
        gm.state === 'CONNECTED'
          ? `Đã xác minh gọi Gemini API trực tiếp${gm.model ? ` (model: ${gm.model})` : ''}.`
          : gm.state === 'ERROR'
          ? `Xác minh Gemini thất bại: ${gm.err || 'Lỗi kết nối.'}`
          : gm.state === 'CONFIGURED'
          ? configuredGeminiModel
            ? `Đã có GEMINI_API_KEY (model ghim: ${configuredGeminiModel}, chưa probe xác minh).`
            : 'Đã có GEMINI_API_KEY (tự động chọn model Flash khả dụng khi probe).'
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
      errorCode: oa.errorCode,
      httpStatus: oa.httpStatus,
      remediation: oa.remediation,
      model: oa.model,
      latencyMs: oa.latencyMs,
      capabilities: ['Code review', 'Prompt synthesis', 'Secondary AI fallback'],
      costConstraint: 'Pay-per-token — chỉ bật khi được Owner duyệt ngân sách',
      setupInstructions: 'Thêm OPENAI_API_KEY phía server và đặt budget cap.',
      envKeys: ['OPENAI_API_KEY'],
      supportsLiveProbe: envPresent('OPENAI_API_KEY'),
      note:
        oa.state === 'CONNECTED'
          ? 'Đã xác minh gọi OpenAI API trực tiếp.'
          : oa.state === 'ERROR'
          ? `Xác minh OpenAI thất bại: ${oa.err || 'Lỗi kết nối.'}`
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
      errorCode: an.errorCode,
      httpStatus: an.httpStatus,
      remediation: an.remediation,
      model: an.model,
      latencyMs: an.latencyMs,
      capabilities: ['Architecture audit', 'Security review', 'Long-context analysis'],
      costConstraint: 'Pay-per-token — chỉ bật khi được Owner duyệt ngân sách',
      setupInstructions: 'Thêm ANTHROPIC_API_KEY phía server và đặt budget cap.',
      envKeys: ['ANTHROPIC_API_KEY'],
      supportsLiveProbe: envPresent('ANTHROPIC_API_KEY'),
      note:
        an.state === 'CONNECTED'
          ? 'Đã xác minh gọi Anthropic API trực tiếp.'
          : an.state === 'ERROR'
          ? `Xác minh Anthropic thất bại: ${an.err || 'Lỗi kết nối.'}`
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
      errorCode: socivi.errorCode,
      httpStatus: socivi.httpStatus,
      remediation: socivi.remediation,
      latencyMs: socivi.latencyMs,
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
      errorCode: n8n.errorCode,
      httpStatus: n8n.httpStatus,
      remediation: n8n.remediation,
      latencyMs: n8n.latencyMs,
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
      errorCode: postiz.errorCode,
      httpStatus: postiz.httpStatus,
      remediation: postiz.remediation,
      latencyMs: postiz.latencyMs,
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
    throw new GatewayError({
      code: 'BUDGET_EXCEEDED',
      httpStatus: 429,
      message: 'Đã chạm trần ngân sách AI (budget cap). Dừng thực thi để kiểm soát chi phí.',
      remediation: 'Tăng hạn mức budget cap sau khi Owner phê duyệt hoặc chuyển sang model miễn phí.',
      retryable: false,
    });
  }

  const timeoutMs = Math.min(45_000, Math.max(200, req.timeoutMs || 25_000));
  const maxRetries = Math.min(2, Math.max(0, req.maxRetries ?? 0));
  const startedAt = Date.now();

  let lastErr: GatewayError | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      if (req.provider === 'gemini') {
        const result = await runGeminiGenerateContent({
          prompt: req.prompt,
          system: req.system,
          model: req.model || undefined,
          responseJsonSchema: req.responseJsonSchema,
          timeoutMs,
          baseUrl: req.geminiBaseUrl,
          requireText: true,
        });
        recordAdapterProbeResult('gemini', true, undefined, 'CONNECTED', {
          latencyMs: result.latencyMs,
          model: result.model,
          availableFlashModels: result.availableFlashModels,
          source: 'runtime_call',
        });
        return {
          provider: result.provider,
          model: result.model,
          text: result.text,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          estimatedCostUsd: result.estimatedCostUsd,
          latencyMs: result.latencyMs,
          availableFlashModels: result.availableFlashModels,
        };
      }

      if (req.provider === 'openai' || req.provider === 'openai_compatible') {
        const isCompat = req.provider === 'openai_compatible';
        const apiKey = (isCompat ? process.env.OPENAI_COMPAT_API_KEY : process.env.OPENAI_API_KEY)?.trim();
        const baseUrl = isCompat
          ? (process.env.OPENAI_COMPAT_BASE_URL || '').replace(/\/+$/, '')
          : 'https://api.openai.com/v1';
        const model = req.model || DEFAULT_OTHER_MODELS[req.provider];
        if (!apiKey || !baseUrl) {
          throw new GatewayError({
            code: 'NOT_CONFIGURED',
            message: `Chưa cấu hình khóa/endpoint cho ${req.provider}.`,
            remediation: `Cấu hình API key phía server cho ${req.provider}.`,
          });
        }
        const res = await fetchWithDeadline(
          `${baseUrl}/chat/completions`,
          {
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
          },
          startedAt + timeoutMs,
          req.provider,
          apiKey
        );
        const bodyText = await res.text();
        if (!res.ok) {
          throw classifyHttpProviderError({
            provider: req.provider,
            httpStatus: res.status,
            bodyText,
            model,
            secret: apiKey,
          });
        }
        const json = JSON.parse(bodyText) as {
          choices?: Array<{ message?: { content?: string } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        const text = (json.choices?.[0]?.message?.content || '').trim();
        if (!text) {
          throw new GatewayError({
            code: 'EMPTY_RESPONSE',
            httpStatus: res.status,
            message: `${req.provider} trả về nội dung phản hồi rỗng.`,
            remediation: 'Không ghi nhận CONNECTED khi phản hồi rỗng. Thử lại sau.',
          });
        }
        const inputTokens = json.usage?.prompt_tokens || Math.ceil(req.prompt.length / 4);
        const outputTokens = json.usage?.completion_tokens || Math.ceil(text.length / 4);
        const latencyMs = Date.now() - startedAt;
        recordAdapterProbeResult(req.provider, true, undefined, 'CONNECTED', {
          latencyMs,
          model,
          source: 'runtime_call',
        });
        return {
          provider: req.provider,
          model,
          text,
          inputTokens,
          outputTokens,
          estimatedCostUsd: estimateCostUsd(req.provider, inputTokens, outputTokens),
          latencyMs,
        };
      }

      if (req.provider === 'anthropic') {
        const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
        const model = req.model || DEFAULT_OTHER_MODELS.anthropic;
        if (!apiKey) {
          throw new GatewayError({
            code: 'NOT_CONFIGURED',
            message: 'ANTHROPIC_API_KEY chưa được cấu hình phía máy chủ.',
            remediation: 'Cấu hình ANTHROPIC_API_KEY phía server rồi redeploy.',
          });
        }
        const res = await fetchWithDeadline(
          'https://api.anthropic.com/v1/messages',
          {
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
          },
          startedAt + timeoutMs,
          'Anthropic',
          apiKey
        );
        const bodyText = await res.text();
        if (!res.ok) {
          throw classifyHttpProviderError({
            provider: 'Anthropic',
            httpStatus: res.status,
            bodyText,
            model,
            secret: apiKey,
          });
        }
        const json = JSON.parse(bodyText) as {
          content?: Array<{ text?: string }>;
          usage?: { input_tokens?: number; output_tokens?: number };
        };
        const text = (json.content?.map((c) => c.text || '').join('') || '').trim();
        if (!text) {
          throw new GatewayError({
            code: 'EMPTY_RESPONSE',
            httpStatus: res.status,
            message: 'Anthropic trả về nội dung phản hồi rỗng.',
            remediation: 'Không ghi nhận CONNECTED khi phản hồi rỗng. Thử lại sau.',
          });
        }
        const inputTokens = json.usage?.input_tokens || Math.ceil(req.prompt.length / 4);
        const outputTokens = json.usage?.output_tokens || Math.ceil(text.length / 4);
        const latencyMs = Date.now() - startedAt;
        recordAdapterProbeResult('anthropic', true, undefined, 'CONNECTED', {
          latencyMs,
          model,
          source: 'runtime_call',
        });
        return {
          provider: 'anthropic',
          model,
          text,
          inputTokens,
          outputTokens,
          estimatedCostUsd: estimateCostUsd('anthropic', inputTokens, outputTokens),
          latencyMs,
        };
      }
    } catch (err) {
      const gwErr = normalizeGatewayError(err, req.provider);
      lastErr = gwErr;
      recordAdapterProbeResult(req.provider, false, gwErr.message, 'ERROR', {
        latencyMs: Date.now() - startedAt,
        errorCode: gwErr.code,
        httpStatus: gwErr.httpStatus,
        remediation: gwErr.remediation,
        availableFlashModels: gwErr.availableFlashModels,
        source: 'runtime_call',
      });
      if (!gwErr.retryable || attempt >= maxRetries) {
        throw gwErr;
      }
    }
  }
  throw lastErr || new GatewayError({ code: 'UNKNOWN', message: 'AI Gateway request failed.', remediation: 'Vui lòng thử lại sau.' });
}
