import dns from 'dns/promises';
import net from 'net';

const SECRET_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'openai_sk', regex: /\bsk-[A-Za-z0-9_-]{16,}\b/g },
  { label: 'google_aiza', regex: /\bAIza[0-9A-Za-z\-_]{20,}\b/g },
  { label: 'github_ghp', regex: /\bghp_[A-Za-z0-9]{20,}\b/g },
  { label: 'github_pat', regex: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g },
  { label: 'anthropic_sk', regex: /\bsk-ant-[A-Za-z0-9_-]{16,}\b/g },
  { label: 'postgres_uri', regex: /postgres(?:ql)?:\/\/[^/\s]+:[^@\s]+@[^\s]+/gi },
  { label: 'private_key', regex: /-----BEGIN [A-Z ]+PRIVATE KEY-----/g },
  { label: 'jwt_token', regex: /\beyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{10,}\b/g },
  { label: 'bearer_header', regex: /Bearer\s+[A-Za-z0-9._\-]{20,}/gi },
];

export function containsPlaintextSecret(text: string): boolean {
  return SECRET_PATTERNS.some(({ regex }) => {
    regex.lastIndex = 0;
    return regex.test(text);
  });
}

export function redactSecrets(text: string): string {
  let out = String(text || '');
  for (const { label, regex } of SECRET_PATTERNS) {
    regex.lastIndex = 0;
    out = out.replace(regex, `[REDACTED_${label.toUpperCase()}]`);
  }
  return out;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b, c] = parts;
    if (a === 0) return true; // "this" network
    if (a === 10) return true; // RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT RFC6598
    if (a === 127) return true; // Loopback
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
    if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
    if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }
  if (version === 6) {
    if (ip === '::' || ip === '::1') return true;
    // IPv4-mapped IPv6 addresses: ::ffff:127.0.0.1 or ::ffff:7f00:1
    const v4MappedDotted = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
    if (v4MappedDotted) {
      return isPrivateOrReservedIp(v4MappedDotted[1]);
    }
    if (ip.startsWith('::ffff:')) {
      const hexPart = ip.slice('::ffff:'.length);
      const hexMatch = hexPart.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
      if (hexMatch) {
        const hi = parseInt(hexMatch[1], 16);
        const lo = parseInt(hexMatch[2], 16);
        const reconstructed = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isPrivateOrReservedIp(reconstructed);
      }
      return true;
    }
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // ULA fc00::/7
    if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) return true; // Link-local fe80::/10
    if (ip.startsWith('ff')) return true; // Multicast
    if (ip.startsWith('2001:db8:')) return true; // Documentation
    return false;
  }
  return true;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  '0.0.0.0',
  '::1',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

export type UrlValidationResult =
  | { ok: true; url: URL }
  | { ok: false; reason: string };

/**
 * Synchronous structural HTTPS URL guard (no DNS lookup).
 * Blocks non-HTTPS schemes, embedded credentials, internal hostnames, and private/reserved IPs.
 */
export function validatePublicHttpsTarget(raw: string): UrlValidationResult {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, reason: 'URL không hợp lệ.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return { ok: false, reason: 'URL không hợp lệ.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Chỉ chấp nhận giao thức HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Không cho phép nhúng thông tin xác thực trong URL.' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host.endsWith('.home.arpa')
  ) {
    return { ok: false, reason: 'Bị chặn bởi SSRF Guard: host nội bộ hoặc metadata endpoint.' };
  }
  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    return { ok: false, reason: 'Bị chặn bởi SSRF Guard: địa chỉ IP riêng tư/loopback/metadata.' };
  }
  return { ok: true, url: parsed };
}

/**
 * Asynchronous DNS-resolved SSRF guard:
 * Resolves all A/AAAA records for the target hostname and blocks if ANY resolved
 * address falls in loopback, RFC1918, CGNAT, link-local, metadata, or reserved space.
 */
export async function validatePublicHttpsTargetWithDns(raw: string): Promise<UrlValidationResult> {
  const base = validatePublicHttpsTarget(raw);
  if (!base.ok) return base;

  const host = base.url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      return { ok: false, reason: 'Bị chặn bởi SSRF Guard: địa chỉ IP riêng tư/loopback/metadata.' };
    }
    return base;
  }

  try {
    const records = await dns.lookup(host, { all: true, verbatim: true });
    if (!Array.isArray(records) || records.length === 0) {
      return { ok: false, reason: 'Không thể phân giải DNS cho tên miền đích.' };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return {
          ok: false,
          reason: `Bị chặn bởi SSRF Guard: tên miền phân giải về địa chỉ IP nội bộ/riêng tư.`,
        };
      }
    }
    return base;
  } catch {
    return { ok: false, reason: 'Không thể phân giải DNS cho tên miền đích.' };
  }
}

/**
 * Performs a safe outbound HTTPS GET with DNS-resolved SSRF validation on the
 * initial URL AND every redirect hop (max 3 hops).
 */
export async function safePublicHttpsFetch(
  rawUrl: string,
  options: { timeoutMs?: number; userAgent?: string; maxRedirects?: number } = {}
): Promise<{ response: Response; finalUrl: string; redirectsFollowed: number }> {
  const timeoutMs = Math.min(10_000, Math.max(1_000, options.timeoutMs ?? 6_000));
  const maxRedirects = Math.min(5, Math.max(0, options.maxRedirects ?? 3));
  let currentUrl = rawUrl;
  let redirectsFollowed = 0;

  while (true) {
    const check = await validatePublicHttpsTargetWithDns(currentUrl);
    if (!check.ok) {
      throw new Error(`SSRF_BLOCKED: ${check.reason}`);
    }
    const response = await fetch(check.url.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': options.userAgent || 'TIM-TECH-HUB-Probe/3.2',
      },
    });
    const isRedirect = [301, 302, 303, 307, 308].includes(response.status);
    const location = response.headers.get('location');
    if (isRedirect && location && redirectsFollowed < maxRedirects) {
      redirectsFollowed += 1;
      currentUrl = new URL(location, check.url).toString();
      continue;
    }
    return {
      response,
      finalUrl: check.url.toString(),
      redirectsFollowed,
    };
  }
}

export function sanitizeEmailForFixture(email: string): string {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean.includes('@')) return clean;
  if (clean.endsWith('@tim.example') || clean.endsWith('@tim.demo')) return clean;
  const local = clean.split('@')[0].replace(/[^a-z0-9._-]/g, '') || 'operator';
  return `${local}@tim.example`;
}
