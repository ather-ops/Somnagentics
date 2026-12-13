-- Persist public catalogue discovery outcomes separately from Shopify platform verification.
ALTER TABLE public.alerti_competitors
  ADD COLUMN IF NOT EXISTS catalogue_status text NOT NULL DEFAULT 'not_checked',
  ADD COLUMN IF NOT EXISTS catalogue_error text,
  ADD COLUMN IF NOT EXISTS catalogue_checked_at timestamptz;

ALTER TABLE public.alerti_competitors
  DROP CONSTRAINT IF EXISTS alerti_competitors_catalogue_status_check;

ALTER TABLE public.alerti_competitors
  ADD CONSTRAINT alerti_competitors_catalogue_status_check
  CHECK (catalogue_status IN ('not_checked', 'accessible', 'blocked', 'unavailable', 'error'));

COMMENT ON COLUMN public.alerti_competitors.catalogue_status IS
  'Latest outcome of a public product catalogue discovery attempt, separate from platform verification.';
