-- 1. Remove redundant, potentially probeable public role-check function.
--    RLS policies use private.has_role; the public copy is unused.
DROP FUNCTION IF EXISTS public.has_role(uuid, app_role);

-- 2. Stop exposing reviews.user_id to the public.
--    Restrict base-table reads to the owner only.
DROP POLICY IF EXISTS "reviews public read" ON public.reviews;

CREATE POLICY "reviews owner read"
ON public.reviews
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- Anon no longer reads the base table directly.
REVOKE SELECT ON public.reviews FROM anon;

-- 3. Public-safe view: no user_id, exposes an is_owner flag instead.
CREATE OR REPLACE VIEW public.reviews_public
WITH (security_invoker = false) AS
SELECT
  id,
  manga_id,
  rating,
  comment,
  username,
  created_at,
  updated_at,
  (auth.uid() = user_id) AS is_owner
FROM public.reviews;

GRANT SELECT ON public.reviews_public TO anon, authenticated;