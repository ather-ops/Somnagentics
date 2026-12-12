-- Competitor stores belong to exactly one anonymous Alerti workspace.
-- This table stores submitted public storefront URLs only; it does not fetch them.

CREATE TABLE IF NOT EXISTS public.alerti_competitors (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL
    REFERENCES public.alerti_anonymous_workspaces(id) ON DELETE CASCADE,
  store_url text NOT NULL,
  store_domain text NOT NULL,
  platform text NOT NULL DEFAULT 'shopify'
    CHECK (platform IN ('shopify')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'paused', 'error')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, store_domain)
);

CREATE INDEX IF NOT EXISTS alerti_competitors_workspace_created_idx
  ON public.alerti_competitors (workspace_id, created_at DESC);

ALTER TABLE public.alerti_competitors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.alerti_competitors FROM anon, authenticated;

COMMENT ON TABLE public.alerti_competitors IS
  'Public competitor storefronts submitted by a specific Alerti workspace. Access is server-side only.';
