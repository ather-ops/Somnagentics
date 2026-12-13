-- Record when a competitor's public Shopify storefront endpoint was verified.
-- Existing rows remain unverified until they are explicitly checked again.

ALTER TABLE public.alerti_competitors
  ADD COLUMN IF NOT EXISTS verified_at timestamptz;

COMMENT ON COLUMN public.alerti_competitors.verified_at IS
  'Timestamp of the most recent successful public Shopify products endpoint verification. NULL means not verified.';
