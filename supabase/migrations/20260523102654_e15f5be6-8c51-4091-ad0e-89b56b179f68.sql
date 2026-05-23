
-- Enum for roles
create type public.app_role as enum ('admin', 'user');

-- User roles table
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
alter table public.user_roles enable row level security;

-- has_role security-definer function
create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create policy "user_roles readable by owner"
  on public.user_roles for select to authenticated
  using (auth.uid() = user_id);

create policy "admins manage roles"
  on public.user_roles for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create policy "profiles select own" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "profiles update own" on public.profiles for update to authenticated using (auth.uid() = id);
create policy "profiles insert own" on public.profiles for insert to authenticated with check (auth.uid() = id);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, username)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)));
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Library (catalog)
create table public.library (
  id uuid primary key default gen_random_uuid(),
  title text not null unique,
  genre text not null,
  stars numeric(3,1) not null default 0,
  col int not null default 1,
  cover text default '',
  is_new boolean not null default false,
  chapters jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.library enable row level security;

create policy "library public read" on public.library for select to anon, authenticated using (true);
create policy "library admin insert" on public.library for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "library admin update" on public.library for update to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy "library admin delete" on public.library for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- Favorites
create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  manga_id uuid not null references public.library(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, manga_id)
);
alter table public.favorites enable row level security;
create policy "favorites own select" on public.favorites for select to authenticated using (auth.uid() = user_id);
create policy "favorites own insert" on public.favorites for insert to authenticated with check (auth.uid() = user_id);
create policy "favorites own delete" on public.favorites for delete to authenticated using (auth.uid() = user_id);

-- Reading history
create table public.reading_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  manga_id uuid not null references public.library(id) on delete cascade,
  chapter_index int not null default 0,
  page_index int not null default 0,
  updated_at timestamptz not null default now(),
  unique (user_id, manga_id)
);
alter table public.reading_history enable row level security;
create policy "history own select" on public.reading_history for select to authenticated using (auth.uid() = user_id);
create policy "history own insert" on public.reading_history for insert to authenticated with check (auth.uid() = user_id);
create policy "history own update" on public.reading_history for update to authenticated using (auth.uid() = user_id);
create policy "history own delete" on public.reading_history for delete to authenticated using (auth.uid() = user_id);

-- updated_at trigger helper
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
create trigger library_touch before update on public.library for each row execute function public.touch_updated_at();
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger history_touch before update on public.reading_history for each row execute function public.touch_updated_at();
