ALTER TABLE public.library
ADD COLUMN IF NOT EXISTS is_x_manhwa boolean NOT NULL DEFAULT false;

CREATE OR REPLACE VIEW public.library_list
WITH (security_invoker = on)
AS
SELECT
  id,
  title,
  genre,
  stars,
  col,
  cover,
  is_new,
  is_completed,
  is_paused,
  updated_at,
  chapter_count,
  last_chapter_at,
  is_x_manhwa
FROM public.library;

GRANT SELECT ON public.library_list TO anon, authenticated;
GRANT ALL ON public.library_list TO service_role;