-- Keep the customer-facing copy of successfully delivered daily reports.
-- Apply after db/009_alerti_daily_report_runs.sql.

ALTER TABLE public.alerti_daily_report_runs
  ADD COLUMN IF NOT EXISTS subject text,
  ADD COLUMN IF NOT EXISTS report_text text;

COMMENT ON COLUMN public.alerti_daily_report_runs.report_text IS
  'Plain-text copy of the successfully delivered customer intelligence report.';
