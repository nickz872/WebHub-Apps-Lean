-- Payments taken with Stripe (card, Link and the other methods Stripe shows).
-- One row per installment a student owes:
--   Introductory Partner: installment 1 and 2, $250 each
--   Independent Learner:  installment 1, $49
-- Standard Partner has nothing due at enrollment, so it never gets a row here.
--
-- Only the server writes here: the "pay" Edge Function creates the row and the
-- Stripe checkout, and the "stripe-webhook" Edge Function marks it paid after
-- Stripe confirms the money. The page can only read.

create table public.payments (
  id text primary key default ('pay_' || replace(gen_random_uuid()::text, '-', '')),
  enrollment_id text not null references public.enrollments (id) on delete restrict,
  student_id uuid not null references auth.users (id) on delete restrict,
  package_key text not null check (package_key in ('introductory', 'annual')),
  installment smallint not null,
  amount_cents integer not null,
  currency text not null default 'USD' check (currency = 'USD'),

  -- unpaid:     nothing received yet
  -- processing: the student paid with a bank method that takes a few days
  -- paid:       Stripe confirmed the money
  -- refunded:   the whole amount was refunded
  status text not null default 'unpaid' check (status in ('unpaid', 'processing', 'paid', 'refunded')),

  -- Stripe bookkeeping
  checkout_attempt integer not null default 0,   -- goes up by one each time a new checkout is needed
  checkout_session_id text,                      -- the latest Stripe checkout for this installment
  payment_intent_id text,                        -- the Stripe payment once it is paid
  livemode boolean,                              -- true = real money, false = Stripe test mode
  paid_at timestamptz,
  refunded_at timestamptz,
  needs_review text check (needs_review is null or char_length(needs_review) <= 300),  -- a short note for WebHub Apps, no personal data

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Each installment exists once per enrollment.
  constraint payments_one_row_per_installment unique (enrollment_id, installment),

  -- The amount must match the package and the installment.
  constraint payments_package_terms check (
    (package_key = 'introductory' and installment in (1, 2) and amount_cents = 25000)
    or
    (package_key = 'annual' and installment = 1 and amount_cents = 4900)
  ),

  -- A paid row always says when and which Stripe payment.
  constraint payments_paid_has_details check (
    status not in ('paid', 'refunded') or (paid_at is not null and payment_intent_id is not null)
  )
);

create unique index payments_checkout_session on public.payments (checkout_session_id) where checkout_session_id is not null;
create index payments_payment_intent on public.payments (payment_intent_id) where payment_intent_id is not null;
create index payments_student on public.payments (student_id);

-- ---------------------------------------------------------------
-- A new row must belong to a confirmed enrollment of the same
-- student and package.
-- ---------------------------------------------------------------
create function private.check_payment_enrollment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  e record;
begin
  select student_id, package_key, status into e from public.enrollments where id = new.enrollment_id;
  if e is null or e.status <> 'confirmed' or e.student_id <> new.student_id or e.package_key <> new.package_key then
    raise exception 'A payment must match a confirmed enrollment of the same student and package.';
  end if;
  return new;
end;
$$;

create trigger payments_check_enrollment
  before insert on public.payments
  for each row execute function private.check_payment_enrollment();

-- ---------------------------------------------------------------
-- What a payment is for can't change, and a paid payment can't go
-- back to unpaid (only to refunded).
-- ---------------------------------------------------------------
create function private.protect_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.enrollment_id, new.student_id, new.package_key, new.installment, new.amount_cents, new.currency, new.created_at)
     is distinct from
     (old.enrollment_id, old.student_id, old.package_key, old.installment, old.amount_cents, old.currency, old.created_at) then
    raise exception 'What a payment is for cannot be changed.';
  end if;
  if old.status in ('paid', 'refunded') and new.status not in ('paid', 'refunded') then
    raise exception 'A paid payment cannot go back to unpaid.';
  end if;
  if old.status = 'refunded' and new.status <> 'refunded' then
    raise exception 'A refunded payment stays refunded.';
  end if;
  if old.payment_intent_id is not null and new.payment_intent_id is distinct from old.payment_intent_id then
    raise exception 'The Stripe payment of a paid installment cannot be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger payments_protect
  before update on public.payments
  for each row execute function private.protect_payment();

-- Payments are records of money received: never deleted.
create function private.keep_payments()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Payments are kept as records and cannot be deleted.';
end;
$$;

create trigger payments_no_delete
  before delete on public.payments
  for each row execute function private.keep_payments();

-- ---------------------------------------------------------------
-- Who can see what (Row Level Security)
-- ---------------------------------------------------------------
alter table public.payments enable row level security;

-- The browser roles can only read. All writes come from the server.
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

create policy "Students read their own payments"
  on public.payments for select to authenticated
  using (student_id = (select auth.uid()));

create policy "Admins read all payments"
  on public.payments for select to authenticated
  using ((select private.is_admin()));
