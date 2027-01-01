-- Enrollments and the welcome email.
-- One row per confirmed enrollment. Only the server (the "enroll" Edge
-- Function, using the service role) writes here. A student can read only
-- their own row; an admin can read all rows. Nobody can change the money
-- terms of a saved enrollment, so each row stays a true record of what
-- the student accepted.

create table public.enrollments (
  id text primary key default ('enr_' || replace(gen_random_uuid()::text, '-', '')),
  student_id uuid not null references auth.users (id) on delete restrict,
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),

  -- The package, with the canonical names: standard, introductory, annual.
  package_key text not null check (package_key in ('standard', 'introductory', 'annual')),
  amount_cents integer not null,
  currency text not null default 'USD' check (currency = 'USD'),

  -- Who the welcome email goes to. Copied from the signed-in account, never
  -- from what the browser sends.
  student_name text not null check (char_length(student_name) between 1 and 120),
  student_email text not null check (char_length(student_email) between 3 and 254),
  accepted_name text not null check (char_length(accepted_name) between 1 and 120),

  -- Annual package only: one year of access and the renewal wording.
  access_starts_on date,
  access_ends_on date,
  renewal_terms text check (renewal_terms is null or char_length(renewal_terms) between 1 and 1000),

  -- Introductory package only: two $250 installments one week apart.
  first_due_on date,
  second_due_on date,

  -- Welcome email bookkeeping.
  welcome_message_id text,          -- the email provider's message ID once sent
  welcome_claimed_at timestamptz,   -- a sender is working on it (stops double sends)
  welcome_last_error text,          -- short reason if the last try failed (no personal data)

  confirmed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),

  -- The price must match the package, and each package carries only its own dates.
  constraint enrollment_package_terms check (
    (package_key = 'standard' and amount_cents = 350000
      and access_starts_on is null and access_ends_on is null and renewal_terms is null
      and first_due_on is null and second_due_on is null)
    or
    (package_key = 'introductory' and amount_cents = 50000
      and first_due_on is not null and second_due_on = first_due_on + 7
      and access_starts_on is null and access_ends_on is null and renewal_terms is null)
    or
    (package_key = 'annual' and amount_cents = 4900
      and access_starts_on is not null and access_ends_on is not null and renewal_terms is not null
      and access_ends_on - access_starts_on between 364 and 366
      and first_due_on is null and second_due_on is null)
  )
);

-- A student has at most one confirmed enrollment at a time (stops double submits).
create unique index enrollments_one_confirmed_per_student
  on public.enrollments (student_id) where status = 'confirmed';

-- ---------------------------------------------------------------
-- The money terms can't change after the row is saved
-- ---------------------------------------------------------------
create function private.protect_enrollment_terms()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.student_id, new.package_key, new.amount_cents, new.currency,
      new.student_name, new.student_email, new.accepted_name,
      new.access_starts_on, new.access_ends_on, new.renewal_terms,
      new.first_due_on, new.second_due_on, new.confirmed_at, new.created_at)
     is distinct from
     (old.student_id, old.package_key, old.amount_cents, old.currency,
      old.student_name, old.student_email, old.accepted_name,
      old.access_starts_on, old.access_ends_on, old.renewal_terms,
      old.first_due_on, old.second_due_on, old.confirmed_at, old.created_at) then
    raise exception 'The terms of a saved enrollment cannot be changed.';
  end if;
  -- Once a welcome email is recorded, it stays recorded.
  if old.welcome_message_id is not null and new.welcome_message_id is distinct from old.welcome_message_id then
    raise exception 'The welcome email receipt cannot be changed.';
  end if;
  return new;
end;
$$;

create trigger enrollments_protect_terms
  before update on public.enrollments
  for each row execute function private.protect_enrollment_terms();

-- Saved enrollments are never deleted (they are the record of the agreement).
create function private.keep_enrollments()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Enrollments are kept as records and cannot be deleted.';
end;
$$;

create trigger enrollments_no_delete
  before delete on public.enrollments
  for each row execute function private.keep_enrollments();

-- ---------------------------------------------------------------
-- Who can see what (Row Level Security)
-- ---------------------------------------------------------------
alter table public.enrollments enable row level security;

-- The browser roles can only read. All writes come from the server.
revoke all on public.enrollments from anon, authenticated;
grant select on public.enrollments to authenticated;

create policy "Students read their own enrollment"
  on public.enrollments for select to authenticated
  using (student_id = (select auth.uid()));

create policy "Admins read all enrollments"
  on public.enrollments for select to authenticated
  using ((select private.is_admin()));
