-- ============================================================================
-- TIM TECH HUB V4.1.0 — PERSISTENT AUTONOMOUS FACTORY QUEUE (PROPOSAL)
-- STATUS: ADDITIVE MIGRATION PROPOSAL (DO NOT AUTO-EXECUTE ON PRODUCTION)
-- Primary DB: Supabase PostgreSQL (apply via Owner Approval GATE)
-- LAB DB: Neon PostgreSQL (keep isolated)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.v410_factory_jobs (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL,
  run_id TEXT,
  idempotency_key TEXT NOT NULL,
  idea_text TEXT NOT NULL,
  product_name_override TEXT,
  industry_id TEXT,
  customer_zero_slot TEXT,
  use_ai BOOLEAN NOT NULL DEFAULT FALSE,
  confirm_fallback BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'claimed', 'running', 'paused', 'completed', 'failed', 'dead_letter', 'cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 10),
  max_runtime_ms INTEGER NOT NULL DEFAULT 300000,
  max_token_budget INTEGER NOT NULL DEFAULT 150000,
  max_cost_usd NUMERIC(8,4) NOT NULL DEFAULT 0.0000,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  worker_id TEXT,
  lease_expires_at TIMESTAMPTZ,
  heartbeat_at TIMESTAMPTZ,
  last_checkpoint_id TEXT,
  artifact_digest TEXT CHECK (artifact_digest IS NULL OR artifact_digest ~ '^[0-9a-f]{64}$'),
  execution_evidence_json JSONB,
  last_error TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT uq_v410_factory_jobs_idempotency UNIQUE (tenant_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_v410_factory_jobs_claim
  ON public.v410_factory_jobs (status, lease_expires_at, created_at);

CREATE TABLE IF NOT EXISTS public.v410_factory_artifacts (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL,
  job_id TEXT REFERENCES public.v410_factory_jobs(id) ON DELETE CASCADE,
  run_id TEXT NOT NULL,
  relative_path TEXT NOT NULL,
  category TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  storage_uri TEXT,
  content_preview TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_v410_artifact_path UNIQUE (run_id, relative_path)
);

CREATE TABLE IF NOT EXISTS public.v410_factory_dead_letters (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL,
  job_id TEXT NOT NULL,
  run_id TEXT,
  attempts INTEGER NOT NULL,
  last_error TEXT NOT NULL,
  remediation_vi TEXT NOT NULL,
  moved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.v410_worker_events (
  seq BIGSERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL,
  job_id TEXT,
  worker_id TEXT,
  event_type TEXT NOT NULL,
  detail_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_v410_worker_events_job ON public.v410_worker_events(job_id, seq);

-- Atomic lease claim & expired-lease recovery for concurrent workers.
CREATE OR REPLACE FUNCTION public.claim_next_v410_factory_job(
  p_worker_id TEXT,
  p_lease_seconds INTEGER DEFAULT 120
)
RETURNS SETOF public.v410_factory_jobs
LANGUAGE plpgsql
AS $$
DECLARE
  v_job_id TEXT;
BEGIN
  SELECT j.id INTO v_job_id
  FROM public.v410_factory_jobs j
  WHERE (
      j.status = 'queued'
      OR (j.status IN ('claimed', 'running') AND j.lease_expires_at IS NOT NULL AND j.lease_expires_at <= NOW())
    )
    AND j.attempts < j.max_attempts
    AND j.status <> 'cancelled'
    AND j.status <> 'paused'
  ORDER BY j.created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF v_job_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  UPDATE public.v410_factory_jobs
  SET status = 'claimed',
      worker_id = p_worker_id,
      attempts = attempts + 1,
      heartbeat_at = NOW(),
      lease_expires_at = NOW() + make_interval(secs => GREATEST(15, p_lease_seconds)),
      updated_at = NOW()
  WHERE id = v_job_id
  RETURNING *;
END;
$$;

-- Enforce tenant isolation on all tables.
ALTER TABLE public.v410_factory_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.v410_factory_artifacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.v410_factory_dead_letters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.v410_worker_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS v410_factory_jobs_tenant ON public.v410_factory_jobs;
CREATE POLICY v410_factory_jobs_tenant ON public.v410_factory_jobs
  USING (tenant_id = auth.uid())
  WITH CHECK (tenant_id = auth.uid());

DROP POLICY IF EXISTS v410_factory_artifacts_tenant ON public.v410_factory_artifacts;
CREATE POLICY v410_factory_artifacts_tenant ON public.v410_factory_artifacts
  USING (tenant_id = auth.uid())
  WITH CHECK (tenant_id = auth.uid());

DROP POLICY IF EXISTS v410_factory_dead_letters_tenant ON public.v410_factory_dead_letters;
CREATE POLICY v410_factory_dead_letters_tenant ON public.v410_factory_dead_letters
  USING (tenant_id = auth.uid())
  WITH CHECK (tenant_id = auth.uid());

DROP POLICY IF EXISTS v410_worker_events_tenant ON public.v410_worker_events;
CREATE POLICY v410_worker_events_tenant ON public.v410_worker_events
  USING (tenant_id = auth.uid())
  WITH CHECK (tenant_id = auth.uid());

-- Manual rollback (owner-approved only):
-- DROP FUNCTION IF EXISTS public.claim_next_v410_factory_job(TEXT, INTEGER);
-- DROP TABLE IF EXISTS public.v410_worker_events;
-- DROP TABLE IF EXISTS public.v410_factory_dead_letters;
-- DROP TABLE IF EXISTS public.v410_factory_artifacts;
-- DROP TABLE IF EXISTS public.v410_factory_jobs;
