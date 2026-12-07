drop policy if exists "Students can read published assignments in their classes" on public.assignments;
create policy "Students can read published assignments in their classes"
  on public.assignments for select to authenticated
  using (
    status = 'published'
    and exists (
      select 1
      from public.class_members as class_members
      where class_members.class_id = assignments.class_id
        and class_members.student_id = (select auth.uid())
    )
  );
