-- One row per creation. The blank cell is drawn by the page, never stored.
create table public.mentor_space_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('app', 'website', 'announcement', 'idea')),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  summary text not null default '',
  code text not null default '',
  needs_approval boolean not null,
  approved_at timestamptz,
  approved_by uuid references auth.users (id) on delete restrict,
  check (not needs_approval or kind = 'announcement'),
  check ((approved_at is null and approved_by is null)
      or (needs_approval and approved_at is not null and approved_by is not null))
);

create index mentor_space_items_created_idx on public.mentor_space_items (created_at, id);
alter table public.mentor_space_items enable row level security;

-- Even admins have read-only table access from the browser.
revoke all on public.mentor_space_items from public, anon, authenticated, service_role;
grant select on public.mentor_space_items to authenticated;
grant select, insert on public.mentor_space_items to service_role;
grant update (approved_at, approved_by) on public.mentor_space_items to service_role;

create policy "Read published creations or review as admin"
  on public.mentor_space_items for select to authenticated
  using (
    (select auth.uid()) is not null
    and not coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false)
    and (not needs_approval or approved_at is not null or (select private.is_admin()))
  );

-- Only the Edge Function can call this. It supplies the verified account ID.
-- Check the current role and claim a pending row in the same statement.
grant select (id, role) on public.profiles to service_role;
create function public.approve_mentor_space_item(item_id uuid, reviewer_id uuid)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  with approved as (
    update public.mentor_space_items
    set approved_at = now(), approved_by = reviewer_id
    where id = item_id and needs_approval and approved_at is null
      and exists (
        select 1 from public.profiles
        where id = reviewer_id and role = 'admin'
      )
    returning id
  )
  select exists (select 1 from approved);
$$;

revoke all on function public.approve_mentor_space_item(uuid, uuid) from public, anon, authenticated;
grant execute on function public.approve_mentor_space_item(uuid, uuid) to service_role;
