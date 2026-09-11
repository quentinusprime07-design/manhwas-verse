ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_premium boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS premium_until timestamptz;

ALTER TABLE public.library ADD COLUMN IF NOT EXISTS last_chapter_at timestamptz NOT NULL DEFAULT now();
UPDATE public.library SET last_chapter_at = updated_at;

CREATE OR REPLACE FUNCTION public.sync_chapter_count()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  new_count integer;
BEGIN
  new_count := CASE
    WHEN jsonb_typeof(to_jsonb(NEW.chapters)) = 'array' THEN jsonb_array_length(to_jsonb(NEW.chapters))
    ELSE 0 END;
  IF TG_OP = 'INSERT' THEN
    NEW.last_chapter_at := now();
  ELSIF new_count > COALESCE(OLD.chapter_count, 0) THEN
    NEW.last_chapter_at := now();
  END IF;
  NEW.chapter_count := new_count;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE VIEW public.library_list AS
SELECT id, title, genre, stars, col, cover, is_new, is_completed, is_paused, updated_at, chapter_count, last_chapter_at
FROM public.library;

ALTER VIEW public.library_list SET (security_invoker = on);
GRANT SELECT ON public.library_list TO anon, authenticated;
GRANT ALL ON public.library_list TO service_role;