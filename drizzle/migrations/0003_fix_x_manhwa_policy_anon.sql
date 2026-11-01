DROP POLICY "library public read" ON public.library;

CREATE POLICY "library public read"
ON public.library
FOR SELECT
USING (
  NOT is_x_manhwa
  OR CASE
    WHEN auth.uid() IS NULL THEN false
    ELSE
      private.has_role(auth.uid(), 'admin'::app_role)
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.is_premium
          AND (p.premium_until IS NULL OR p.premium_until > now())
      )
  END
);