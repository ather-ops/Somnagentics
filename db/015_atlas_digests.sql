-- Atlas digest ledger, per-user sent-job history, application tracker and run log.
-- Apply after db/014_atlas_jobs.sql.
-- The digest ledger is created before provider delivery. The partial unique index
-- prevents a retry from sending the same job to the same user twice.

CREATE TABLE IF NOT EXISTS public.atlas_digests (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL
    REFERENCES public.atlas_users(id) ON DELETE CASCADE,
  slot_key text NOT NULL CHECK (char_length(slot_key) BETWEEN 1 AND 100),
  status text NOT NULL DEFAULT 'claimed'
    CHECK (status IN ('claimed', 'sent', 'failed')),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  failed_at timestamptz,
  provider_message_id text,
  counts jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(counts) = 'object'),
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, slot_key)
);

CREATE INDEX IF NOT EXISTS atlas_digests_user_sent_idx
  ON public.atlas_digests (user_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS atlas_digests_status_claimed_idx
  ON public.atlas_digests (status, claimed_at);

CREATE TABLE IF NOT EXISTS public.atlas_digest_items (
  id uuid PRIMARY KEY,
  digest_id uuid NOT NULL
    REFERENCES public.atlas_digests(id) ON DELETE CASCADE,
  user_id uuid NOT NULL
    REFERENCES public.atlas_users(id) ON DELETE CASCADE,
  job_id text NOT NULL
    REFERENCES public.atlas_jobs(job_id) ON DELETE RESTRICT,
  score integer NOT NULL CHECK (score BETWEEN 0 AND 100),
  status_label text NOT NULL
    CHECK (status_label IN ('Strong match', 'Potential match', 'Low match')),
  matching_skills text[] NOT NULL DEFAULT '{}',
  missing_skills text[] NOT NULL DEFAULT '{}',
  explanation text NOT NULL DEFAULT '' CHECK (char_length(explanation) <= 1000),
  send_status text NOT NULL DEFAULT 'pending'
    CHECK (send_status IN ('pending', 'sent', 'failed')),
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (digest_id, job_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS atlas_digest_items_sent_user_job_idx
  ON public.atlas_digest_items (user_id, job_id)
  WHERE sent_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS atlas_digest_items_user_pending_idx
  ON public.atlas_digest_items (user_id, send_status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.atlas_applications (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL
    REFERENCES public.atlas_users(id) ON DELETE CASCADE,
  job_id text NOT NULL
    REFERENCES public.atlas_jobs(job_id) ON DELETE RESTRICT,
  stage text NOT NULL DEFAULT 'saved'
    CHECK (stage IN ('saved', 'applied', 'interview', 'offer', 'rejected', 'withdrawn')),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 5000),
  history jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(history) = 'array'),
  applied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, job_id)
);

CREATE INDEX IF NOT EXISTS atlas_applications_user_stage_idx
  ON public.atlas_applications (user_id, stage, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.atlas_runs (
  id uuid PRIMARY KEY,
  type text NOT NULL CHECK (type IN ('refresh', 'digest')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  counts jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(counts) = 'object'),
  error_summary text
    CHECK (error_summary IS NULL OR char_length(error_summary) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS atlas_runs_type_started_idx
  ON public.atlas_runs (type, started_at DESC);

ALTER TABLE public.atlas_digests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_digest_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_runs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.atlas_digests FROM anon, authenticated;
REVOKE ALL ON public.atlas_digest_items FROM anon, authenticated;
REVOKE ALL ON public.atlas_applications FROM anon, authenticated;
REVOKE ALL ON public.atlas_runs FROM anon, authenticated;

COMMENT ON TABLE public.atlas_digests IS
  'One idempotency row per user and local slot. A row exists before Resend is called.';
COMMENT ON TABLE public.atlas_digest_items IS
  'Digest job decisions and explanations. A sent row permanently blocks a repeat job for that user.';
COMMENT ON TABLE public.atlas_applications IS
  'User-owned application tracker. Atlas never applies to jobs on a user behalf.';
COMMENT ON TABLE public.atlas_runs IS
  'Count-only refresh and digest run records for the Automations page and safe debugging.';
