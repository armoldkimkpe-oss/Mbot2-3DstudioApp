create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.student_belongs_to_class(target_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.class_members as membership
    where membership.class_id = target_class_id
      and membership.student_id = (select auth.uid())
  );
$$;

revoke all on function private.student_belongs_to_class(uuid) from public, anon;
grant execute on function private.student_belongs_to_class(uuid) to authenticated;

drop policy if exists "Students can read classmates in their own classes" on public.class_members;
create policy "Students can read classmates in their own classes"
  on public.class_members for select to authenticated
  using (private.student_belongs_to_class(class_id));

drop function if exists public.student_belongs_to_class(uuid);
