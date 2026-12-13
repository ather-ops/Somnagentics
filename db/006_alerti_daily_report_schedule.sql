-- Store one daily report delivery time per Alerti workspace.
-- Beta defaults to India Standard Time; n8n will consume these settings in the scheduler phase.

ALTER TABLE public.alerti_anonymous_workspaces
  ADD COLUMN IF NOT EXISTS daily_report_time time NOT NULL DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS report_timezone text NOT NULL DEFAULT 'Asia/Kolkata';

ALTER TABLE public.alerti_anonymous_workspaces
  DROP CONSTRAINT IF EXISTS alerti_anonymous_workspaces_report_timezone_check;

ALTER TABLE public.alerti_anonymous_workspaces
  ADD CONSTRAINT alerti_anonymous_workspaces_report_timezone_check
  CHECK (report_timezone = 'Asia/Kolkata');

COMMENT ON COLUMN public.alerti_anonymous_workspaces.daily_report_time IS
  'Customer-selected local time for daily Alerti intelligence email delivery.';
COMMENT ON COLUMN public.alerti_anonymous_workspaces.report_timezone IS
  'IANA timezone used to interpret daily_report_time. Beta currently supports Asia/Kolkata.';
