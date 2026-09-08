ALTER TABLE public.library ADD COLUMN IF NOT EXISTS chapter_count integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.sync_chapter_count()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.chapter_count := CASE
    WHEN jsonb_typeof(to_jsonb(NEW.chapters)) = 'array' THEN jsonb_array_length(to_jsonb(NEW.chapters))
    ELSE 0 END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS library_chapter_count ON public.library;
CREATE TRIGGER library_chapter_count
BEFORE INSERT OR UPDATE OF chapters ON public.library
FOR EACH ROW EXECUTE FUNCTION public.sync_chapter_count();

UPDATE public.library SET chapter_count = CASE
  WHEN jsonb_typeof(to_jsonb(chapters)) = 'array' THEN jsonb_array_length(to_jsonb(chapters))
  ELSE 0 END;

CREATE INDEX IF NOT EXISTS library_updated_at_idx ON public.library (updated_at DESC);

CREATE OR REPLACE VIEW public.library_list AS
SELECT id, title, genre, stars, col, cover, is_new, is_completed, is_paused, updated_at, chapter_count
FROM public.library;