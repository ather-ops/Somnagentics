-- Schedule safe public catalogue scans for verified Shopify competitors.
-- A scan is due immediately after migration; the internal scheduler claims at most
-- a small batch and moves next_catalogue_scan_at forward before making network calls.

ALTER TABLE public.alerti_competitors
  ADD COLUMN IF NOT EXISTS monitoring_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS next_catalogue_scan_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS last_catalogue_scan_at timestamptz;

CREATE INDEX IF NOT EXISTS alerti_competitors_due_catalogue_scan_idx
  ON public.alerti_competitors (next_catalogue_scan_at, created_at)
  WHERE monitoring_enabled = true AND status = 'active' AND platform = 'shopify';

COMMENT ON COLUMN public.alerti_competitors.monitoring_enabled IS
  'Whether Alerti should include this verified public competitor in scheduled catalogue monitoring.';
COMMENT ON COLUMN public.alerti_competitors.next_catalogue_scan_at IS
  'Next time the internal scheduler may claim this competitor for a public catalogue scan.';
COMMENT ON COLUMN public.alerti_competitors.last_catalogue_scan_at IS
  'Timestamp of the most recent completed scheduled catalogue scan.';
