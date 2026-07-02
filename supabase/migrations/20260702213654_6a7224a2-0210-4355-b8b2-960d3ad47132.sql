DROP VIEW IF EXISTS public.reviews_public;

CREATE OR REPLACE FUNCTION public.get_reviews(_manga_id uuid)
RETURNS TABLE (
  id uuid,
  manga_id uuid,
  rating integer,
  comment text,
  username text,
  created_at timestamptz,
  updated_at timestamptz,
  is_owner boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    r.id,
    r.manga_id,
    r.rating,
    r.comment,
    r.username,
    r.created_at,
    r.updated_at,
    (auth.uid() = r.user_id) AS is_owner
  FROM public.reviews r
  WHERE r.manga_id = _manga_id
  ORDER BY r.updated_at DESC
$$;

GRANT EXECUTE ON FUNCTION public.get_reviews(uuid) TO anon, authenticated;