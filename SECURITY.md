# SECURITY — TIM TECH HUB V3.2.0

## Verified Safeguards

- **Authentication & Authorization (`auth.ts`)**:
  - In `APP_MODE=production` / `supabase_jwt`, all `/api/*` endpoints except minimal `/api/health`, `/api/health/live`, and `/api/health/ready` require a verified Supabase Bearer JWT or secure `__Host-tim-session` cookie (`HttpOnly; Secure; SameSite=Strict`).
  - Client-supplied `x-tim-role` and `x-tim-actor` headers are ignored in production.
  - Default-deny project scoping (`filterStoreByProjectScope`) restricts non-privileged actors across all project-scoped collections.
  - AI Agents (`ai_agent`) cannot self-approve owner gates, prompt approvals, or SOCIVI releases.
- **CSRF Protection**: Cookie-authenticated mutations require both `x-tim-session: 1` and a matching `Origin` header against `X-Forwarded-Host` / `Host`.
- **DNS-Resolved SSRF Guard (`security.ts`)**:
  - `validatePublicHttpsTargetWithDns()` resolves all A/AAAA DNS records before outbound probe requests.
  - Blocks non-HTTPS schemes, embedded credentials, loopback, RFC1918 private ranges, CGNAT (`100.64.0.0/10`), link-local/cloud metadata (`169.254.169.254`), IPv6 ULA/link-local, and IPv4-mapped IPv6 (`::ffff:127.0.0.1`).
  - `safePublicHttpsFetch()` re-validates every redirect hop (max 3 hops).
- **Secrets Redaction & Operational Data Separation**:
  - API keys and tokens remain server-side only (never prefixed with `VITE_`).
  - `redactSecrets()` and `redactErrorMessage()` strip bearer tokens, API keys, JWTs, and database connection credentials before returning errors or storing log excerpts.
  - `data/tim-tech-hub.json` is gitignored; `data/tim-tech-hub.fixture.json` and `src/seedData.ts` were sanitized to replace personal `@gmail.com` addresses with `@tim.example` fixtures and remove session/login history records.
- **Rate Limiting**: Per-IP bounded sliding windows on login (`10/min`), AI routes (`25/min`), mutations (`120/min`), and reads (`300/min`).

## Remediation Recommendation for Previously Exposed Git Data

- In earlier repository history, `data/tim-tech-hub.json` and `src/seedData.ts` contained personal `@gmail.com` addresses, demo sessions, and login history entries (no plaintext API keys, `sk-*`, `ghp_*`, `AIza*`, or JWTs were detected).
- Recommended actions on the upstream GitHub repo (`taminhnghia/TTH-V1`):
  1. Ensure `data/tim-tech-hub.json` is untracked (`git rm --cached data/tim-tech-hub.json`) and kept ignored.
  2. If personal email privacy in git history is required, coordinate a repository history scrub (`git filter-repo`) and verify collaborators re-clone.
  3. Rotate any tokens if they were ever pasted into external logs or issues.
