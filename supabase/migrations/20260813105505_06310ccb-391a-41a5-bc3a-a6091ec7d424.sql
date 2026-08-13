create table if not exists public.cron_auth (
  id boolean primary key default true,
  token text not null,
  created_at timestamptz not null default now()
);
grant all on public.cron_auth to service_role;
alter table public.cron_auth enable row level security;

insert into public.cron_auth (id, token)
select true, token from private.cron_auth where id = true
on conflict (id) do update set token = excluded.token;