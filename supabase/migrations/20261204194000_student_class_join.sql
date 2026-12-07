alter table public.classes
  add column if not exists join_code text;

alter table public.classes
  alter column join_code set default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));

update public.classes
set join_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16))
where join_code is null;

alter table public.classes
  alter column join_code set not null;

create unique index if not exists classes_join_code_uidx
  on public.classes (join_code);

alter table public.class_members
  add column if not exists student_id uuid references auth.users (id) on delete cascade;

create unique index if not exists class_members_student_per_class_uidx
  on public.class_members (class_id, student_id)
  where student_id is not null;

drop policy if exists "Students can read their own membership" on public.class_members;
create policy "Students can read their own membership"
  on public.class_members for select to authenticated
  using (student_id = (select auth.uid()));

create table if not exists public.student_join_rate_limits (
  user_id uuid primary key references auth.users (id) on delete cascade,
  window_started_at timestamptz not null default now(),
  attempt_count integer not null default 0 check (attempt_count >= 0)
);

alter table public.student_join_rate_limits enable row level security;

create or replace function public.create_teacher_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_anonymous then
    return new;
  end if;

  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(left(new.raw_user_meta_data ->> 'display_name', 80), ''), 'Teacher')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.join_class_with_code(p_join_code text, p_display_name text)
returns table (
  success boolean,
  joined_class_id uuid,
  joined_class_name text,
  learner_label text,
  already_joined boolean,
  message text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_join_code text := upper(btrim(coalesce(p_join_code, '')));
  v_display_name text := btrim(coalesce(p_display_name, ''));
  v_attempt_count integer;
  v_class_id uuid;
  v_class_name text;
  v_member_id uuid;
  v_member_name text;
begin
  if v_user_id is null
    or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    return query select false, null::uuid, null::text, null::text, false, 'Student access requires a private student session.';
    return;
  end if;

  insert into public.student_join_rate_limits as current_rate (user_id, window_started_at, attempt_count)
  values (v_user_id, now(), 1)
  on conflict (user_id) do update
  set window_started_at = case
        when current_rate.window_started_at <= now() - interval '10 minutes' then now()
        else current_rate.window_started_at
      end,
      attempt_count = case
        when current_rate.window_started_at <= now() - interval '10 minutes' then 1
        else current_rate.attempt_count + 1
      end
  returning attempt_count into v_attempt_count;

  if v_attempt_count > 10 then
    return query select false, null::uuid, null::text, null::text, false, 'Too many attempts. Wait 10 minutes before trying again.';
    return;
  end if;

  if v_join_code !~ '^[A-F0-9]{16}$' then
    return query select false, null::uuid, null::text, null::text, false, 'Class code not found. Check the link or ask your teacher.';
    return;
  end if;

  if char_length(v_display_name) < 1 or char_length(v_display_name) > 40 then
    return query select false, null::uuid, null::text, null::text, false, 'Choose a classroom pseudonym between 1 and 40 characters.';
    return;
  end if;

  select c.id, c.name
  into v_class_id, v_class_name
  from public.classes as c
  where c.join_code = v_join_code;

  if v_class_id is null then
    return query select false, null::uuid, null::text, null::text, false, 'Class code not found. Check the link or ask your teacher.';
    return;
  end if;

  select cm.id, cm.display_name
  into v_member_id, v_member_name
  from public.class_members as cm
  where cm.class_id = v_class_id
    and cm.student_id = v_user_id;

  if v_member_id is not null then
    return query select true, v_class_id, v_class_name, v_member_name, true, null::text;
    return;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_class_id::text || ':' || lower(v_display_name), 0));
  if exists (
    select 1
    from public.class_members as cm
    where cm.class_id = v_class_id
      and lower(cm.display_name) = lower(v_display_name)
  ) then
    return query select false, null::uuid, null::text, null::text, false, 'That pseudonym is already used in this class. Choose another classroom label.';
    return;
  end if;

  insert into public.class_members (class_id, display_name, student_id)
  values (v_class_id, v_display_name, v_user_id)
  returning id, display_name into v_member_id, v_member_name;

  return query select true, v_class_id, v_class_name, v_member_name, false, null::text;
end;
$$;

create or replace function public.rotate_class_join_code(p_class_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_join_code text;
begin
  if auth.uid() is null then
    raise exception 'Sign in as the class teacher to rotate this code.';
  end if;

  update public.classes
  set join_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16))
  where id = p_class_id
    and teacher_id = auth.uid()
  returning join_code into v_join_code;

  if v_join_code is null then
    raise exception 'Class not found or you do not have permission to change its code.';
  end if;

  return v_join_code;
end;
$$;

revoke all on function public.join_class_with_code(text, text) from public, anon;
grant execute on function public.join_class_with_code(text, text) to authenticated;

revoke all on function public.rotate_class_join_code(uuid) from public, anon;
grant execute on function public.rotate_class_join_code(uuid) to authenticated;
