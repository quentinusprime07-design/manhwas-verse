create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = _user_id
      and role = _role
  )
$$;

revoke all on function private.has_role(uuid, public.app_role) from public;
grant execute on function private.has_role(uuid, public.app_role) to authenticated;

revoke execute on function public.has_role(uuid, public.app_role) from authenticated, anon, public;

drop policy if exists "admins manage roles" on public.user_roles;
create policy "admins manage roles"
  on public.user_roles
  for all
  to authenticated
  using (private.has_role(auth.uid(), 'admin'))
  with check (private.has_role(auth.uid(), 'admin'));

drop policy if exists "library admin insert" on public.library;
drop policy if exists "library admin update" on public.library;
drop policy if exists "library admin delete" on public.library;

create policy "library admin insert"
  on public.library
  for insert
  to authenticated
  with check (private.has_role(auth.uid(), 'admin'));

create policy "library admin update"
  on public.library
  for update
  to authenticated
  using (private.has_role(auth.uid(), 'admin'));

create policy "library admin delete"
  on public.library
  for delete
  to authenticated
  using (private.has_role(auth.uid(), 'admin'));