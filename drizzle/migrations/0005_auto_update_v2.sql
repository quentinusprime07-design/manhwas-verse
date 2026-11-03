ALTER TABLE public.update_schedule ADD COLUMN IF NOT EXISTS interval_hours integer NOT NULL DEFAULT 24;
ALTER TABLE public.update_runs ADD COLUMN IF NOT EXISTS new_chapters integer NOT NULL DEFAULT 0;
ALTER TABLE public.library ADD COLUMN IF NOT EXISTS update_source text;
ALTER TABLE public.library ADD COLUMN IF NOT EXISTS last_checked_at timestamptz;