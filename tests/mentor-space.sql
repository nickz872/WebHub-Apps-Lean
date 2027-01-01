-- Run as postgres on a disposable local Supabase database after migrations.
-- Use psql -X -v ON_ERROR_STOP=1 -f tests/mentor-space.sql with the local DSN.
begin;
do $test$
declare
  student uuid := gen_random_uuid();
  founder uuid := gen_random_uuid();
  viewer uuid;
  app_id uuid;
  money_id uuid;
begin
  -- Exercise the existing new-user trigger and the real profile roles.
  insert into auth.users (id, email) values
    (student, student::text || '@example.invalid'), (founder, founder::text || '@example.invalid');
  update public.profiles set role = 'admin' where id = founder;

  set local role service_role;
  insert into public.mentor_space_items (kind, title, code, needs_approval)
    values ('app', 'Tiny app', '<button>Start</button>', false) returning id into app_id;
  insert into public.mentor_space_items (kind, title, summary, needs_approval)
    values ('announcement', 'Tuition', 'The fee is $500.', true) returning id into money_id;

  set local role anon;
  if has_table_privilege('public.mentor_space_items', 'SELECT, INSERT, UPDATE, DELETE')
    or has_function_privilege('public.approve_mentor_space_item(uuid,uuid)', 'EXECUTE') then
    raise exception 'Anonymous access was granted';
  end if;

  set local role authenticated;
  foreach viewer in array array[student, founder] loop
    perform set_config('request.jwt.claim.sub', viewer::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', viewer)::text, true);
    if not exists (select 1 from public.mentor_space_items where id = app_id)
      or (exists (select 1 from public.mentor_space_items where id = money_id)) <> (viewer = founder) then
      raise exception 'Incorrect pre-approval visibility for %', viewer;
    end if;

    -- Neither browser role may write directly or impersonate the reviewer.
    begin
      insert into public.mentor_space_items (kind, title, needs_approval) values ('idea', 'Unauthorized', false);
      raise exception 'Browser insert permitted';
    exception when insufficient_privilege then null; end;
    begin
      update public.mentor_space_items set approved_at = now(), approved_by = founder where id = money_id;
      raise exception 'Browser update permitted';
    exception when insufficient_privilege then null; end;
    begin
      delete from public.mentor_space_items where id = app_id;
      raise exception 'Browser delete permitted';
    exception when insufficient_privilege then null; end;
    begin
      perform public.approve_mentor_space_item(money_id, founder);
      raise exception 'Browser RPC permitted';
    exception when insufficient_privilege then null; end;
  end loop;

  set local role service_role;
  if public.approve_mentor_space_item(money_id, student) then raise exception 'Student approved'; end if;
  if not public.approve_mentor_space_item(money_id, founder) then raise exception 'Admin denied'; end if;
  if public.approve_mentor_space_item(money_id, founder) then raise exception 'Duplicate approval'; end if;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', student::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', student)::text, true);
  if not exists (select 1 from public.mentor_space_items
                 where id = money_id and approved_at is not null and approved_by = founder) then
    raise exception 'Student could not read the approved announcement';
  end if;
end;
$test$;
rollback;
