-- Idempotent daily report delivery ledger.
-- One report per workspace and local calendar date; stale claims can be safely retried.

CREATE TABLE IF NOT EXISTS public.alerti_daily_report_runs (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL
    REFERENCES public.alerti_anonymous_workspaces(id) ON DELETE CASCADE,
  report_date date NOT NULL,
  status text NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing', 'sent', 'failed')),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  provider_message_id text,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, report_date)
);

CREATE INDEX IF NOT EXISTS alerti_daily_report_runs_workspace_date_idx
  ON public.alerti_daily_report_runs (workspace_id, report_date DESC);

ALTER TABLE public.alerti_daily_report_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.alerti_daily_report_runs FROM anon, authenticated;

COMMENT ON TABLE public.alerti_daily_report_runs IS
  'Idempotency ledger for one daily Alerti intelligence email per workspace-local date.';
