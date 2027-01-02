# TIM MASTER OWNER STANDARD v1.0

Approved by TIM, 2027-01-02. Tracking: #3.

Canonical owner: TIM, `taminhnghia.com@gmail.com`. Highest application role: SUPER_OWNER (or equivalent existing role). This document specifies requirements, not proof of activation.

## Security
- Verify identity and bind the owner to immutable provider subject server-side through an authorized bootstrap. Never grant privileges from unverified email or client metadata.
- Require MFA for sensitive owner operations; deny self-escalation and subordinate owner removal/demotion. Maintain audit and secure recovery.
- Preserve existing roles, users and data; additive migrations only. Respect tenant and sensitive-data boundaries. Never expose secrets or activate payments automatically.
- Verify infrastructure ownership separately for GitHub, Vercel, database and other services. Record evidence or UNKNOWN; do not infer ownership from repository names.

## MIT / KEI / AIS synchronization
GitHub main is canonical. Before work, fetch latest main and inspect open PRs, existing instructions and issue #3. Work on a separate branch, preserve concurrent changes, test and submit PR. Never overwrite main with a stale AIS snapshot. Record commit, tests, blockers and handover in PR/issue. AIS must independently confirm it has synced the correct revision; no automatic sync is asserted.

## Rollout
Inventory active canonical repositories, exclude obsolete versions, audit existing Auth/RBAC, implement Owner Center and per-project evidence. Test verified owner access, non-owner denial, self-escalation, cross-tenant denial and recovery. Keep rollback revision. Deploy production only after required checks; free services only. Request TIM intervention only for necessary identity verification or missing access. No secrets in GitHub.

## Status
Policy proposed in PR; runtime implementation, infrastructure ownership and AIS synchronization remain unverified.
