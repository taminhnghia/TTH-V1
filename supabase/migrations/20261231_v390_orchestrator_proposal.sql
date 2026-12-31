-- ============================================================================
-- TIM TECH HUB V3.9.0 — DURABLE ORCHESTRATOR MIGRATION PROPOSAL
-- STATUS: PROPOSAL ONLY (DO NOT AUTO-EXECUTE ON PRODUCTION)
-- Primary DB: Supabase PostgreSQL
-- LAB DB: Neon PostgreSQL (keep isolated; do NOT run production migrations on Neon)
-- Requires Owner Approval GATE before applying.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.orchestrator_runs (
  id TEXT PRIMARY KEY,
  schema_version TEXT NOT NULL DEFAULT '3.9.0',
  project_id TEXT NOT NULL,
  idea TEXT NOT NULL,
  mode TEXT NOT NULL,
  status TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  concurrency_limit INTEGER NOT NULL DEFAULT 2 CHECK (concurrency_limit BETWEEN 1 AND 8),
  progress_pct INTEGER NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  blueprint_json JSONB NOT NULL,
  cost_json JSONB NOT NULL,
  blockers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  preview_artifact_json JSONB,
  dna_score_status TEXT NOT NULL DEFAULT 'NOT_EVALUATED_NO_EVIDENCE',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT uq_orchestrator_runs_idempotency UNIQUE (idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_orchestrator_runs_project ON public.orchestrator_runs(project_id);
CREATE INDEX IF NOT EXISTS idx_orchestrator_runs_status ON public.orchestrator_runs(status);

CREATE TABLE IF NOT EXISTS public.orchestrator_tasks (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES public.orchestrator_runs(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  agent_code TEXT NOT NULL,
  title_vi TEXT NOT NULL,
  phase TEXT NOT NULL,
  execution_kind TEXT NOT NULL,
  dependencies_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  input_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_json JSONB,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  timeout_ms INTEGER NOT NULL DEFAULT 30000,
  backoff_ms INTEGER NOT NULL DEFAULT 1500,
  next_eligible_at TIMESTAMPTZ,
  worker_id TEXT,
  lease_expires_at TIMESTAMPTZ,
  heartbeat_at TIMESTAMPTZ,
  idempotency_key TEXT NOT NULL,
  error_text TEXT,
  remediation_proposal_vi TEXT,
  requires_owner_approval BOOLEAN NOT NULL DEFAULT FALSE,
  owner_approved_by TEXT,
  owner_approved_at TIMESTAMPTZ,
  tool_used TEXT,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_orchestrator_tasks_idempotency UNIQUE (idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_orchestrator_tasks_claim
  ON public.orchestrator_tasks(status, next_eligible_at, lease_expires_at);
CREATE INDEX IF NOT EXISTS idx_orchestrator_tasks_run ON public.orchestrator_tasks(run_id);

CREATE TABLE IF NOT EXISTS public.orchestrator_checkpoints (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES public.orchestrator_runs(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  completed_task_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  active_task_id TEXT,
  note_vi TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.orchestrator_dead_letters (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES public.orchestrator_runs(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  attempts INTEGER NOT NULL,
  last_error TEXT NOT NULL,
  remediation_proposal_vi TEXT NOT NULL,
  moved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.orchestrator_events (
  seq BIGSERIAL PRIMARY KEY,
  id TEXT NOT NULL,
  run_id TEXT NOT NULL REFERENCES public.orchestrator_runs(id) ON DELETE CASCADE,
  task_id TEXT,
  level TEXT NOT NULL,
  source TEXT NOT NULL,
  message_vi TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orchestrator_events_run_seq ON public.orchestrator_events(run_id, seq);

-- Atomic single-worker lease claim using row-level locking (FOR UPDATE SKIP LOCKED).
-- Safe for multiple concurrent workers (e.g., GitHub Actions runners / container workers).
CREATE OR REPLACE FUNCTION public.claim_next_orchestrator_task(
  p_run_id TEXT,
  p_worker_id TEXT,
  p_lease_seconds INTEGER DEFAULT 30
)
RETURNS SETOF public.orchestrator_tasks
LANGUAGE plpgsql
AS $$
DECLARE
  v_task_id TEXT;
BEGIN
  SELECT t.id INTO v_task_id
  FROM public.orchestrator_tasks t
  WHERE t.run_id = p_run_id
    AND t.status IN ('queued', 'retrying')
    AND (t.next_eligible_at IS NULL OR t.next_eligible_at <= NOW())
    AND (t.requires_owner_approval = FALSE OR t.owner_approved_at IS NOT NULL)
    AND NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements_text(t.dependencies_json) AS dep(dep_id)
      LEFT JOIN public.orchestrator_tasks d ON d.id = dep.dep_id
      WHERE d.id IS NULL OR d.status <> 'completed'
    )
  ORDER BY t.created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF v_task_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  UPDATE public.orchestrator_tasks
  SET status = 'claimed',
      worker_id = p_worker_id,
      attempts = attempts + 1,
      heartbeat_at = NOW(),
      lease_expires_at = NOW() + make_interval(secs => GREATEST(5, p_lease_seconds)),
      started_at = COALESCE(started_at, NOW()),
      updated_at = NOW()
  WHERE id = v_task_id
  RETURNING *;
END;
$$;

-- RLS Proposal: Enable row-level security before exposing tables via Supabase PostgREST.
ALTER TABLE public.orchestrator_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orchestrator_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orchestrator_checkpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orchestrator_dead_letters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orchestrator_events ENABLE ROW LEVEL SECURITY;

-- Rollback Proposal (manual, owner-approved only):
-- DROP FUNCTION IF EXISTS public.claim_next_orchestrator_task(TEXT, TEXT, INTEGER);
-- DROP TABLE IF EXISTS public.orchestrator_events;
-- DROP TABLE IF EXISTS public.orchestrator_dead_letters;
-- DROP TABLE IF EXISTS public.orchestrator_checkpoints;
-- DROP TABLE IF EXISTS public.orchestrator_tasks;
-- DROP TABLE IF EXISTS public.orchestrator_runs;
