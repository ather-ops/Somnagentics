-- Alerti competitor verification and workspace-scoped catalogue foundation.
-- Existing competitor rows are intentionally marked unknown until actively verified.

ALTER TABLE public.alerti_competitors
  ALTER COLUMN platform SET DEFAULT 'unknown';

ALTER TABLE public.alerti_competitors
  DROP CONSTRAINT IF EXISTS alerti_competitors_platform_check;

ALTER TABLE public.alerti_competitors
  ADD CONSTRAINT alerti_competitors_platform_check
  CHECK (platform IN ('unknown', 'shopify'));

ALTER TABLE public.alerti_competitors
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_verification_at timestamptz,
  ADD COLUMN IF NOT EXISTS verification_error text;

UPDATE public.alerti_competitors
   SET platform = 'unknown',
       status = CASE WHEN status = 'active' THEN 'pending' ELSE status END,
       verified_at = NULL,
       verification_error = NULL;

CREATE UNIQUE INDEX IF NOT EXISTS alerti_competitors_workspace_id_id_idx
  ON public.alerti_competitors (workspace_id, id);

CREATE TABLE IF NOT EXISTS public.alerti_catalog_products (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL
    REFERENCES public.alerti_anonymous_workspaces(id) ON DELETE CASCADE,
  competitor_id uuid NOT NULL,
  source_product_id text NOT NULL,
  title text NOT NULL,
  handle text,
  product_url text NOT NULL,
  price numeric(12,2),
  currency char(3),
  in_stock boolean,
  image_url text,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (competitor_id, source_product_id),
  UNIQUE (workspace_id, id),
  FOREIGN KEY (workspace_id, competitor_id)
    REFERENCES public.alerti_competitors(workspace_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS alerti_catalog_products_workspace_competitor_idx
  ON public.alerti_catalog_products (workspace_id, competitor_id);

CREATE TABLE IF NOT EXISTS public.alerti_catalog_product_history (
  id bigserial PRIMARY KEY,
  workspace_id uuid NOT NULL,
  competitor_id uuid NOT NULL,
  product_id uuid NOT NULL,
  title text NOT NULL,
  price numeric(12,2),
  currency char(3),
  in_stock boolean,
  observed_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, product_id)
    REFERENCES public.alerti_catalog_products(workspace_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, competitor_id)
    REFERENCES public.alerti_competitors(workspace_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS alerti_catalog_product_history_product_time_idx
  ON public.alerti_catalog_product_history (product_id, observed_at DESC);

ALTER TABLE public.alerti_catalog_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerti_catalog_product_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.alerti_catalog_products FROM anon, authenticated;
REVOKE ALL ON public.alerti_catalog_product_history FROM anon, authenticated;

COMMENT ON TABLE public.alerti_catalog_products IS
  'Workspace-scoped catalogue products discovered from verified competitor storefronts.';
COMMENT ON TABLE public.alerti_catalog_product_history IS
  'Workspace-scoped observations for Alerti catalogue products; separate from legacy automation history.';
