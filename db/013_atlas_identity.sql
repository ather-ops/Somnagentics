-- Atlas identity, consent, profile and schedule foundation.
-- Apply after db/012_alerti_groq_daily_reports.sql.
-- Raw tokens are never stored. The Vercel server role uses parameterized SQL;
-- browser-facing Supabase roles receive no direct table access.

CREATE TABLE IF NOT EXISTS public.atlas_users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE
    CHECK (email = lower(email) AND char_length(email) BETWEEN 3 AND 254),
  email_verified_at timestamptz,
  name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 120),
  timezone text NOT NULL DEFAULT 'Asia/Kolkata' CHECK (timezone <> ''),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'unsubscribed', 'deleted')),
  consent_at timestamptz,
  consent_text_version text NOT NULL DEFAULT 'atlas-consent-v1'
    CHECK (char_length(consent_text_version) BETWEEN 1 AND 80),
  unsubscribed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS atlas_users_verified_active_idx
  ON public.atlas_users (created_at)
  WHERE email_verified_at IS NOT NULL AND status = 'active' AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.atlas_profiles (
  user_id uuid PRIMARY KEY
    REFERENCES public.atlas_users(id) ON DELETE CASCADE,
  skills text[] NOT NULL DEFAULT '{}',
  education jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(education) = 'array'),
  projects jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(projects) = 'array'),
  certifications text[] NOT NULL DEFAULT '{}',
  experience_years numeric(5,2) NOT NULL DEFAULT 0
    CHECK (experience_years >= 0 AND experience_years <= 40),
  target_roles text[] NOT NULL DEFAULT '{}',
  locations text[] NOT NULL DEFAULT '{}',
  employment_type text NOT NULL DEFAULT 'any'
    CHECK (employment_type IN ('any', 'internship', 'full-time', 'part-time', 'contract')),
  remote_ok boolean NOT NULL DEFAULT false,
  experience_level text NOT NULL DEFAULT 'entry'
    CHECK (experience_level IN ('entry', 'mid', 'senior')),
  min_stipend integer NOT NULL DEFAULT 0 CHECK (min_stipend >= 0),
  threshold integer NOT NULL DEFAULT 80 CHECK (threshold BETWEEN 0 AND 100),
  profile_version integer NOT NULL DEFAULT 1 CHECK (profile_version >= 1),
  resume_filename text
    CHECK (resume_filename IS NULL OR char_length(resume_filename) <= 255),
  confirmed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.atlas_send_slots (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL
    REFERENCES public.atlas_users(id) ON DELETE CASCADE,
  slot_key text NOT NULL CHECK (char_length(slot_key) BETWEEN 1 AND 100),
  local_time time,
  interval_hours integer CHECK (interval_hours IN (6, 12, 24)),
  enabled boolean NOT NULL DEFAULT true,
  next_send_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  last_run_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, slot_key),
  CHECK (local_time IS NOT NULL OR interval_hours IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS atlas_send_slots_due_idx
  ON public.atlas_send_slots (enabled, next_send_at, lease_until);

CREATE TABLE IF NOT EXISTS public.atlas_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL
    REFERENCES public.atlas_users(id) ON DELETE CASCADE,
  token_hash char(64) NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS atlas_sessions_user_idx
  ON public.atlas_sessions (user_id);
CREATE INDEX IF NOT EXISTS atlas_sessions_expiry_idx
  ON public.atlas_sessions (expires_at)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS public.atlas_email_tokens (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL
    REFERENCES public.atlas_users(id) ON DELETE CASCADE,
  token_hash char(64) NOT NULL UNIQUE,
  purpose text NOT NULL
    CHECK (purpose IN ('sign_in', 'verify_email', 'unsubscribe')),
  expires_at timestamptz,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at IS NOT NULL OR purpose = 'unsubscribe')
);

CREATE INDEX IF NOT EXISTS atlas_email_tokens_user_purpose_idx
  ON public.atlas_email_tokens (user_id, purpose, expires_at);

CREATE TABLE IF NOT EXISTS public.atlas_rate_limits (
  bucket text NOT NULL CHECK (char_length(bucket) BETWEEN 1 AND 80),
  subject_hash char(64) NOT NULL,
  window_start timestamptz NOT NULL DEFAULT now(),
  count integer NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (bucket, subject_hash)
);

ALTER TABLE public.atlas_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_send_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_email_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_rate_limits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.atlas_users FROM anon, authenticated;
REVOKE ALL ON public.atlas_profiles FROM anon, authenticated;
REVOKE ALL ON public.atlas_send_slots FROM anon, authenticated;
REVOKE ALL ON public.atlas_sessions FROM anon, authenticated;
REVOKE ALL ON public.atlas_email_tokens FROM anon, authenticated;
REVOKE ALL ON public.atlas_rate_limits FROM anon, authenticated;

COMMENT ON TABLE public.atlas_users IS
  'Atlas account with lowercased email, verification, consent and subscription state.';
COMMENT ON COLUMN public.atlas_users.email_verified_at IS
  'Set only after a single-use emailed link proves address ownership. Digests require this value.';
COMMENT ON TABLE public.atlas_profiles IS
  'User-reviewed structured profile. Resume text and the original PDF are not stored here.';
COMMENT ON TABLE public.atlas_send_slots IS
  'Per-user digest slots with UTC next-send time and a lease for safe concurrent claiming.';
COMMENT ON TABLE public.atlas_sessions IS
  'SHA-256 hashes of opaque Atlas session tokens. Raw tokens exist only in HttpOnly cookies.';
COMMENT ON TABLE public.atlas_email_tokens IS
  'Hashed single-use sign-in, verification and unsubscribe tokens.';
COMMENT ON TABLE public.atlas_rate_limits IS
  'HMAC subject hashes and count-only windows for sign-in, resume and test-digest limits.';
