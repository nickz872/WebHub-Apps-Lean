-- Milestone 2: sign-in roles (student, admin) and cohorts.
-- A cohort is a group of students who start together. It is the
-- "tenant": students only see their own cohort, admins see everything.

-- Helper functions live in a private schema, which the app's API can't reach.
create schema if not exists private;

-- ---------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------
create table public.cohorts (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 100),
  starts_on date not null,
  created_at timestamptz not null default now()
);

-- One profile per person who signs in. Made automatically at first sign-in.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text check (char_length(full_name) <= 100),
  role text not null default 'student' check (role in ('student', 'admin')),
  cohort_id bigint references public.cohorts (id) on delete set null,
  created_at timestamptz not null default now()
);
create index profiles_cohort_id_idx on public.profiles (cohort_id);

-- ---------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------
-- True when the person calling is an admin.
create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- The cohort of the person calling (or null).
create function private.my_cohort_id()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select cohort_id from public.profiles where id = (select auth.uid());
$$;

revoke all on function private.is_admin() from public;
revoke all on function private.my_cohort_id() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.my_cohort_id() to authenticated;

-- Make a profile when someone signs in for the first time.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Anyone who signed in before this change gets a profile too.
insert into public.profiles (id, email)
select id, email from auth.users
on conflict (id) do nothing;

-- Students can change their own name, but only an admin can change a
-- role, a cohort or an email. (Changes made by the project owner in the
-- Supabase dashboard have no signed-in user, so they are allowed.)
create function private.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and not private.is_admin()
     and (new.role is distinct from old.role
          or new.cohort_id is distinct from old.cohort_id
          or new.email is distinct from old.email
          or new.id is distinct from old.id) then
    raise exception 'Only an admin can change a role, cohort or email';
  end if;
  return new;
end;
$$;

create trigger protect_profile_fields
  before update on public.profiles
  for each row execute function private.protect_profile_fields();

-- ---------------------------------------------------------------
-- Who can do what (Row Level Security)
-- ---------------------------------------------------------------
alter table public.cohorts enable row level security;
alter table public.profiles enable row level security;

revoke all on public.cohorts from anon, authenticated;
revoke all on public.profiles from anon, authenticated;
grant select, insert, update, delete on public.cohorts to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, role, cohort_id) on public.profiles to authenticated;

-- Profiles
create policy "People read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "Admins read all profiles"
  on public.profiles for select to authenticated
  using ((select private.is_admin()));

create policy "People update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Admins update any profile"
  on public.profiles for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- Cohorts
create policy "Students read their own cohort"
  on public.cohorts for select to authenticated
  using (id = (select private.my_cohort_id()));

create policy "Admins read all cohorts"
  on public.cohorts for select to authenticated
  using ((select private.is_admin()));

create policy "Admins add cohorts"
  on public.cohorts for insert to authenticated
  with check ((select private.is_admin()));

create policy "Admins change cohorts"
  on public.cohorts for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins remove cohorts"
  on public.cohorts for delete to authenticated
  using ((select private.is_admin()));
