-- Atlas Phase 2 consent metadata and exact consent text.
-- Apply after db/016_atlas_config.sql. Raw tokens, resume text and provider
-- payloads are never stored here. This migration is additive and idempotent.

ALTER TABLE public.atlas_email_tokens
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb
  CHECK (jsonb_typeof(metadata) = 'object');

CREATE TABLE IF NOT EXISTS public.atlas_consent_texts (
  version text PRIMARY KEY CHECK (char_length(version) BETWEEN 1 AND 80),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.atlas_consent_texts (version, body)
VALUES ('atlas-consent-v1', 'Atlas may use the profile details I review and confirm to find job matches and email me job digests at my chosen schedule. I can unsubscribe or delete my data at any time. Atlas does not apply to jobs for me.')
ON CONFLICT (version) DO NOTHING;

ALTER TABLE public.atlas_consent_texts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.atlas_consent_texts FROM anon, authenticated;

COMMENT ON COLUMN public.atlas_email_tokens.metadata IS
  'Count-only link metadata such as consent version and source. Never contains raw email addresses, tokens, or resume text.';
COMMENT ON TABLE public.atlas_consent_texts IS
  'Exact user-facing consent text recorded with its version and timestamp.';
COMMENT ON COLUMN public.atlas_consent_texts.body IS
  'Consent wording shown for explicit opt-in. Update by adding a new version, never by rewriting history.';
