# TIM TECH HUB — shared agent instructions

Read `TIM_OWNER_STANDARD.md` and tracking issue #3 before ownership work. TIM is the canonical owner; actual privileges require verified server-side identity binding. Never grant owner privileges from email alone.

MIT, KEI and AIS must fetch latest GitHub main, inspect open PRs and avoid overwriting concurrent work or importing stale snapshots. Use scoped branches and PRs. Record base/head commit, files changed, tests actually run, remaining blockers and handover in PR or issue. Never claim another agent has synchronized without confirmation.

Preserve existing Auth, RBAC, persistence and production fail-closed behavior. Do not reset data, expose secrets, create duplicate services or activate real payments. Run relevant lint/build/tests and negative authorization tests for runtime security changes. Keep rollback revision. Distinguish demo from production. Report missing permissions honestly.

README version is currently stale relative to package.json; reconcile release documentation against verified implementation, not assumptions.
