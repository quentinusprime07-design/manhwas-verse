-- 1. Public read policy on reviews (column grants keep user_id private)
CREATE POLICY "reviews public read" ON public.reviews
  FOR SELECT TO anon, authenticated USING (true);

REVOKE SELECT ON public.reviews FROM anon, authenticated;
GRANT SELECT (id, manga_id, rating, comment, username, created_at, updated_at)
  ON public.reviews TO anon;
GRANT SELECT (id, manga_id, rating, comment, username, created_at, updated_at, user_id)
  ON public.reviews TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;

-- 2. Safe public view without user_id (SECURITY INVOKER)
CREATE OR REPLACE VIEW public.reviews_public
  WITH (security_invoker = on) AS
  SELECT id, manga_id, rating, comment, username, created_at, updated_at
  FROM public.reviews;

GRANT SELECT ON public.reviews_public TO anon, authenticated;

-- 3. Drop the SECURITY DEFINER accessor callable by anon/authenticated
DROP FUNCTION IF EXISTS public.get_reviews(uuid);

-- 4. Trigger functions never need direct EXECUTE from API roles
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_review() FROM PUBLIC, anon, authenticated;