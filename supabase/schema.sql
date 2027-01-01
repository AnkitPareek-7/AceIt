-- AceIt cloud storage: one row per user per localStorage key.
create table if not exists public.user_data (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  key        text        not null check (key in (
               'evolve.v1', 'evolve.todos', 'evolve.trackStart',
               'aceit.accent', 'aceit.savedColors', 'aceit.prefs', 'aceit.schedule')),
  value      text        check (value is null or length(value) <= 2000000),
  revision   bigint      not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- Existing projects: widen the allowed keys (safe to run again).
alter table public.user_data drop constraint if exists user_data_key_check;
alter table public.user_data add constraint user_data_key_check check (key in (
  'evolve.v1', 'evolve.todos', 'evolve.trackStart',
  'aceit.accent', 'aceit.savedColors', 'aceit.prefs', 'aceit.schedule'));

-- Row Level Security: each signed-in user can only touch their own rows.
alter table public.user_data enable row level security;

drop policy if exists "read own data"   on public.user_data;
drop policy if exists "insert own data" on public.user_data;
drop policy if exists "update own data" on public.user_data;

create policy "read own data" on public.user_data
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "insert own data" on public.user_data
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "update own data" on public.user_data
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Let the API reach the table (new Supabase tables are not exposed automatically).
revoke all on public.user_data from anon, authenticated;
grant select, insert, update on public.user_data to authenticated;

-- Keep updated_at honest.
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists user_data_touch on public.user_data;
create trigger user_data_touch before update on public.user_data
  for each row execute function public.touch_updated_at();
