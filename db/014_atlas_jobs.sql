-- Atlas job sources and shared job index.
-- Apply after db/013_atlas_identity.sql.
-- Source tokens are configuration, not secrets. No board tokens are invented here;
-- an operator adds approved Greenhouse and Lever boards after reviewing their terms.

CREATE TABLE IF NOT EXISTS public.atlas_sources (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('greenhouse', 'lever')),
  token text NOT NULL
    CHECK (token ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$'),
  company text NOT NULL DEFAULT '' CHECK (char_length(company) <= 200),
  active boolean NOT NULL DEFAULT true,
  last_refreshed_at timestamptz,
  last_status text NOT NULL DEFAULT 'never_run'
    CHECK (char_length(last_status) BETWEEN 1 AND 80),
  failure_count integer NOT NULL DEFAULT 0 CHECK (failure_count >= 0),
  cursor text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, token)
);

CREATE INDEX IF NOT EXISTS atlas_sources_due_idx
  ON public.atlas_sources (active, last_refreshed_at, created_at);

CREATE TABLE IF NOT EXISTS public.atlas_jobs (
  job_id text PRIMARY KEY CHECK (char_length(job_id) = 32),
  source text NOT NULL CHECK (source IN ('greenhouse', 'lever')),
  source_job_id text NOT NULL CHECK (char_length(source_job_id) BETWEEN 1 AND 200),
  company text NOT NULL CHECK (char_length(company) BETWEEN 1 AND 200),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  location text NOT NULL DEFAULT '' CHECK (char_length(location) <= 200),
  url text NOT NULL CHECK (url LIKE 'https://%'),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2500),
  employment_type text NOT NULL
    CHECK (employment_type IN ('internship', 'full-time', 'part-time', 'contract')),
  seniority text NOT NULL CHECK (seniority IN ('entry', 'mid', 'senior')),
  is_remote boolean NOT NULL DEFAULT false,
  verification text NOT NULL DEFAULT 'needs_review'
    CHECK (verification IN ('source_confirmed', 'needs_review')),
  posted_at timestamptz,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  content_hash char(64) NOT NULL,
  dedupe_key text NOT NULL CHECK (char_length(dedupe_key) BETWEEN 1 AND 700),
  missed_refreshes integer NOT NULL DEFAULT 0 CHECK (missed_refreshes >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, source_job_id)
);

CREATE INDEX IF NOT EXISTS atlas_jobs_open_idx
  ON public.atlas_jobs (status, first_seen_at DESC);
CREATE INDEX IF NOT EXISTS atlas_jobs_dedupe_idx
  ON public.atlas_jobs (dedupe_key);
CREATE INDEX IF NOT EXISTS atlas_jobs_source_last_seen_idx
  ON public.atlas_jobs (source, last_seen_at);
CREATE INDEX IF NOT EXISTS atlas_jobs_verification_idx
  ON public.atlas_jobs (verification, status);

ALTER TABLE public.atlas_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_jobs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.atlas_sources FROM anon, authenticated;
REVOKE ALL ON public.atlas_jobs FROM anon, authenticated;

COMMENT ON TABLE public.atlas_sources IS
  'Allowlisted Greenhouse and Lever boards with bounded refresh status and failure counts.';
COMMENT ON COLUMN public.atlas_sources.cursor IS
  'Opaque source pagination or watermark. Never a secret or a personal identifier.';
COMMENT ON TABLE public.atlas_jobs IS
  'Shared, deduplicated job index. Descriptions are capped plain text and treated as untrusted.';
COMMENT ON COLUMN public.atlas_jobs.content_hash IS
  'Hash of normalized job content, used to detect changes without storing raw board responses.';
COMMENT ON COLUMN public.atlas_jobs.missed_refreshes IS
  'Consecutive refreshes where an open job was absent; the refresh worker closes after a configured limit.';
