create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Teacher' check (char_length(display_name) between 1 and 80),
  created_at timestamptz not null default now()
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  grade_label text not null default '' check (char_length(grade_label) <= 80),
  created_at timestamptz not null default now()
);

create table if not exists public.class_members (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  created_at timestamptz not null default now()
);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  due_at date,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now()
);

create index if not exists classes_teacher_id_idx on public.classes (teacher_id);
create index if not exists class_members_class_id_idx on public.class_members (class_id);
create index if not exists assignments_class_id_created_at_idx on public.assignments (class_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.assignments enable row level security;

drop policy if exists "Teachers can read their own profile" on public.profiles;
create policy "Teachers can read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "Teachers can update their own profile" on public.profiles;
create policy "Teachers can update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "Teachers can manage their own classes" on public.classes;
create policy "Teachers can manage their own classes"
  on public.classes for all to authenticated
  using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()));

drop policy if exists "Teachers can manage learners in their own classes" on public.class_members;
create policy "Teachers can manage learners in their own classes"
  on public.class_members for all to authenticated
  using (
    exists (
      select 1 from public.classes
      where classes.id = class_members.class_id
        and classes.teacher_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.classes
      where classes.id = class_members.class_id
        and classes.teacher_id = (select auth.uid())
    )
  );

drop policy if exists "Teachers can manage assignments in their own classes" on public.assignments;
create policy "Teachers can manage assignments in their own classes"
  on public.assignments for all to authenticated
  using (
    exists (
      select 1 from public.classes
      where classes.id = assignments.class_id
        and classes.teacher_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.classes
      where classes.id = assignments.class_id
        and classes.teacher_id = (select auth.uid())
    )
  );

grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.classes to authenticated;
grant select, insert, update, delete on public.class_members to authenticated;
grant select, insert, update, delete on public.assignments to authenticated;

create or replace function public.create_teacher_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(left(new.raw_user_meta_data ->> 'display_name', 80), ''), 'Teacher')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute procedure public.create_teacher_profile();
