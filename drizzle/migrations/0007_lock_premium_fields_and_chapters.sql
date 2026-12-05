CREATE OR REPLACE FUNCTION public.guard_profile_premium()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF current_user IN ('postgres','service_role','supabase_admin')
     OR (auth.uid() IS NOT NULL AND private.has_role(auth.uid(), 'admin'::app_role)) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.is_premium := false;
    NEW.premium_until := NULL;
  ELSE
    NEW.is_premium := OLD.is_premium;
    NEW.premium_until := OLD.premium_until;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.guard_profile_premium() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS guard_profile_premium ON public.profiles;
CREATE TRIGGER guard_profile_premium BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_profile_premium();

DROP POLICY IF EXISTS "profiles update own" ON public.profiles;
CREATE POLICY "profiles update own" ON public.profiles FOR UPDATE TO authenticated
USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Chapters column no longer directly readable by clients
REVOKE SELECT ON public.library FROM anon, authenticated;
GRANT SELECT (id,title,genre,stars,col,cover,is_new,created_at,updated_at,is_completed,is_paused,chapter_count,last_chapter_at,is_x_manhwa,update_source,last_checked_at) ON public.library TO anon, authenticated;
GRANT ALL ON public.library TO service_role;

CREATE OR REPLACE FUNCTION public.get_library_chapters(_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r record;
  premium boolean := false;
  ch jsonb;
  n int;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    premium := private.has_role(auth.uid(), 'admin'::app_role) OR EXISTS (
      SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_premium
        AND (p.premium_until IS NULL OR p.premium_until > now()));
  END IF;
  SELECT chapters, chapter_count, last_chapter_at, is_x_manhwa INTO r FROM library WHERE id = _id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF r.is_x_manhwa AND NOT premium THEN RETURN NULL; END IF;
  ch := COALESCE(r.chapters, '[]'::jsonb);
  n := jsonb_array_length(ch);
  IF NOT premium AND n > 0 AND r.chapter_count > 0
     AND r.last_chapter_at + interval '2 days' > now() THEN
    ch := jsonb_set(ch, ARRAY[(n-1)::text], (ch->(n-1)) || jsonb_build_object('urls', '[]'::jsonb));
  END IF;
  RETURN ch;
END $$;
REVOKE EXECUTE ON FUNCTION public.get_library_chapters(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.get_library_chapters(uuid) TO anon, authenticated, service_role;