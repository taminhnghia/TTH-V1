# DATABASE SCHEMA — TIM TECH HUB V3.2.2

## Migrations

- `supabase/migrations/0001_tim_tech_hub_schema.sql` — Core normalized tables, `tim_hub_snapshots` (with integer `version` column for optimistic locking), and RLS policies.
- `supabase/migrations/0002_smp05_persistent_operations.sql` — Persistent Drive Registry, SOCIVI packages, automated fix runs, and factory execution logs.

## Optimistic Concurrency Control

Every store commit against `tim_hub_snapshots` executes:

```sql
PATCH /rest/v1/tim_hub_snapshots?id=eq.primary&version=eq.{expectedVersion}
```

- First-time insert only runs when remote store is confirmed empty (`version === 0`).
- Returning 0 updated rows throws `OptimisticLockError` → HTTP `409 VERSION_CONFLICT` + reload of latest committed state.
- Network/5xx/429 errors use bounded jittered retries before failing closed with HTTP `503 PERSISTENCE_UNAVAILABLE`.

## RLS & Separation of Operational Data

- Production requires `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
- Service role key is strictly server-side only.
- Development fixture (`data/tim-tech-hub.fixture.json`) contains sanitized `@tim.example` identities with zero real sessions, login history, or secret values.
