ALTER TABLE public.update_runs
  ADD COLUMN IF NOT EXISTS cursor integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS target_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS notified boolean NOT NULL DEFAULT false;

UPDATE public.update_runs
SET status = 'interrupted', finished_at = COALESCE(finished_at, started_at)
WHERE status = 'running' AND started_at < now() - interval '2 hours';