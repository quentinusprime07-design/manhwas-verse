CREATE TABLE public.custom_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  base_url text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.custom_sources TO authenticated;
GRANT ALL ON public.custom_sources TO service_role;
ALTER TABLE public.custom_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "custom sources admin all" ON public.custom_sources FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::app_role));