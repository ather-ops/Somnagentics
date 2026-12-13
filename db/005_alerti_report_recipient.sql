-- Store one customer-owned report recipient per anonymous Alerti workspace.
-- Email addresses are only used for customer-authorized Alerti reports.

ALTER TABLE public.alerti_anonymous_workspaces
  ADD COLUMN IF NOT EXISTS report_email text,
  ADD COLUMN IF NOT EXISTS report_email_updated_at timestamptz;

COMMENT ON COLUMN public.alerti_anonymous_workspaces.report_email IS
  'Customer-provided destination for Alerti monitoring reports. Not a competitor contact.';
