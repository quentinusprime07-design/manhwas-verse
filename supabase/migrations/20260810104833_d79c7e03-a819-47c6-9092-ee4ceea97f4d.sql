CREATE TABLE public.update_schedule (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  enabled boolean NOT NULL DEFAULT false,
  hour_utc integer NOT NULL DEFAULT 3 CHECK (hour_utc >= 0 AND hour_utc <= 23),
  include_completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.update_schedule TO authenticated;
GRANT ALL ON public.update_schedule TO service_role;
ALTER TABLE public.update_schedule ENABLE ROW LEVEL SECURITY;
CREATE POLICY "schedule admin read" ON public.update_schedule FOR SELECT TO authenticated USING (private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "schedule admin insert" ON public.update_schedule FOR INSERT TO authenticated WITH CHECK (private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "schedule admin update" ON public.update_schedule FOR UPDATE TO authenticated USING (private.has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (private.has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_schedule_touch BEFORE UPDATE ON public.update_schedule FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.update_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trigger text NOT NULL DEFAULT 'manual',
  status text NOT NULL DEFAULT 'running',
  total integer NOT NULL DEFAULT 0,
  succeeded integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  include_completed boolean NOT NULL DEFAULT false,
  details jsonb NOT NULL DEFAULT '[]'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.update_runs TO authenticated;
GRANT ALL ON public.update_runs TO service_role;
ALTER TABLE public.update_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "runs admin read" ON public.update_runs FOR SELECT TO authenticated USING (private.has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_runs_touch BEFORE UPDATE ON public.update_runs FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE INDEX update_runs_started_idx ON public.update_runs (started_at DESC);

INSERT INTO public.update_schedule (id) VALUES (true);