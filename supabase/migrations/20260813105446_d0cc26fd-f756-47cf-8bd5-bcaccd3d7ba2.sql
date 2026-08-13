create table if not exists private.cron_auth (
  id boolean primary key default true,
  token text not null default encode(gen_random_bytes(32), 'hex'),
  created_at timestamptz not null default now()
);
revoke all on private.cron_auth from anon, authenticated;
grant all on private.cron_auth to service_role;
insert into private.cron_auth (id) values (true) on conflict (id) do nothing;

do $$
declare t text;
begin
  select token into t from private.cron_auth where id = true;
  perform cron.unschedule(jobid) from cron.job where jobname = 'scheduled-manhwa-update' or jobid = 1;
  perform cron.schedule(
    'scheduled-manhwa-update',
    '5 * * * *',
    format($f$select net.http_post(
      url:='https://project--6ca5e46e-737a-49d0-b484-9cafbfad7e16.lovable.app/api/public/hooks/scheduled-update',
      headers:=%L::jsonb,
      body:='{}'::jsonb
    );$f$, json_build_object('Content-Type','application/json','x-cron-key', t)::text)
  );
end $$;