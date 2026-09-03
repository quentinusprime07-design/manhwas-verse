CREATE OR REPLACE VIEW public.library_list WITH (security_invoker = on) AS
SELECT id, title, genre, stars, col, cover, is_new, is_completed, is_paused, updated_at,
  CASE WHEN jsonb_typeof(to_jsonb(chapters)) = 'array' THEN jsonb_array_length(to_jsonb(chapters)) ELSE 0 END AS chapter_count
FROM public.library;

GRANT SELECT ON public.library_list TO anon, authenticated;
GRANT ALL ON public.library_list TO service_role;