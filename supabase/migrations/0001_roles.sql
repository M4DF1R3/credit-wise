-- Roles for Credit Wise.
-- Run once in the Supabase SQL editor (or with `supabase db push`).
--
-- Every new user gets the 'user' role automatically. Roles can only be changed
-- from the SQL editor / service role: there are no insert, update or delete
-- policies, so the app's users (admins included) can't change anyone's role.
--
-- Admins do NOT get access to other users' financial data. Financial tables
-- (added in a later step) keep "auth.uid() = user_id" policies for everyone.

create type public.app_role as enum ('user', 'admin');

create table public.user_roles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       public.app_role not null default 'user',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_roles enable row level security;

-- Helper for policies. SECURITY DEFINER so it can read user_roles without
-- recursing through the policies below. Empty search_path prevents hijacking.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create policy "users read own role"
  on public.user_roles for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "admins read all roles"
  on public.user_roles for select
  to authenticated
  using ((select public.is_admin()));

-- Give every new sign-up the 'user' role.
create or replace function public.handle_new_user_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_roles (user_id, role) values (new.id, 'user')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user_role() from public, anon, authenticated;

create trigger on_auth_user_created_role
  after insert on auth.users
  for each row execute function public.handle_new_user_role();

-- Backfill anyone who signed up before this migration ran.
insert into public.user_roles (user_id)
select id from auth.users
on conflict (user_id) do nothing;

-- To make someone an admin, run in the SQL editor (after they've signed in once):
--   update public.user_roles set role = 'admin', updated_at = now()
--   where user_id = (select id from auth.users where email = 'you@example.com');
