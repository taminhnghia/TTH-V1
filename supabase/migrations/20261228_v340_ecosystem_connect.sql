-- ============================================================================
-- TIM TECH HUB (TTH-V1) — V3.4.0 ADDITIVE MIGRATION (TH61–TH75)
-- Target Supabase Project: wgtlknioxjpnbbtehaoq
--
-- SAFETY GUARANTEES:
--   * ZERO DROP / TRUNCATE / DELETE statements.
--   * 100% idempotent & backwards-compatible with V3.3.1.
--   * Strict RLS (service_role only on operational tables).
--   * Zero plaintext secrets stored in any table.
-- ============================================================================

create table if not exists public.provider_accounts (
  id text primary key,
  provider text not null,
  display_name text not null,
  workspace text default '',
  team text,
  scopes jsonb not null default '[]'::jsonb,
  secret_ref text not null,
  auth_status text not null default 'not_configured',
  expires_at timestamptz,
  allowed_project_ids jsonb not null default '["*"]'::jsonb,
  reusable boolean not null default true,
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.provider_accounts enable row level security;
drop policy if exists "provider_accounts_service_role_only" on public.provider_accounts;
create policy "provider_accounts_service_role_only"
  on public.provider_accounts
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

create table if not exists public.automation_jobs (
  id text primary key,
  type text not null,
  project_id text references public.projects(id) on delete set null,
  project_code text,
  status text not null default 'queued',
  stage text not null default 'DISCOVER',
  progress_pct integer not null default 0 check (progress_pct >= 0 and progress_pct <= 100),
  dry_run boolean not null default false,
  idempotency_key text,
  steps jsonb not null default '[]'::jsonb,
  summary text default '',
  error text,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_automation_jobs_project_id on public.automation_jobs(project_id);
create index if not exists idx_automation_jobs_status on public.automation_jobs(status);

alter table public.automation_jobs enable row level security;
drop policy if exists "automation_jobs_service_role_only" on public.automation_jobs;
create policy "automation_jobs_service_role_only"
  on public.automation_jobs
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

create table if not exists public.human_checkpoints (
  id text primary key,
  job_id text references public.automation_jobs(id) on delete set null,
  project_id text references public.projects(id) on delete set null,
  provider text not null,
  reason text not null,
  title text not null,
  instructions text not null,
  action_url text,
  cost_estimate_usd numeric(12,2),
  status text not null default 'waiting_owner',
  resolved_by text,
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_human_checkpoints_status on public.human_checkpoints(status);

alter table public.human_checkpoints enable row level security;
drop policy if exists "human_checkpoints_service_role_only" on public.human_checkpoints;
create policy "human_checkpoints_service_role_only"
  on public.human_checkpoints
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

create table if not exists public.verification_evidence (
  id text primary key,
  project_id text references public.projects(id) on delete cascade,
  provider text not null,
  resource_id text not null,
  operation text not null,
  ok boolean not null default false,
  level text not null,
  evidence text not null,
  latency_ms integer,
  error_category text,
  scope text not null,
  recorded_at timestamptz not null default now()
);

create index if not exists idx_verification_evidence_project on public.verification_evidence(project_id, recorded_at desc);

alter table public.verification_evidence enable row level security;
drop policy if exists "verification_evidence_service_role_only" on public.verification_evidence;
create policy "verification_evidence_service_role_only"
  on public.verification_evidence
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

create table if not exists public.connect_events (
  id text primary key,
  event_type text not null,
  source_app text not null,
  tenant_id text not null,
  correlation_id text,
  idempotency_key text unique,
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now()
);

create index if not exists idx_connect_events_tenant on public.connect_events(tenant_id, received_at desc);

alter table public.connect_events enable row level security;
drop policy if exists "connect_events_service_role_only" on public.connect_events;
create policy "connect_events_service_role_only"
  on public.connect_events
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

-- Additive metadata columns on existing projects table (safe if already present)
alter table public.projects add column if not exists source_version text;
alter table public.projects add column if not exists deployment_version text;
alter table public.projects add column if not exists verified_stack jsonb not null default '[]'::jsonb;
alter table public.projects add column if not exists last_verified_at timestamptz;
alter table public.projects add column if not exists last_synced_at timestamptz;
