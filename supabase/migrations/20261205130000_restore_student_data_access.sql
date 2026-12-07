-- Open student boundary: students can read published assignments in their classes,
-- and can read their classmates' roster rows (not just their own).
-- Teachers are unaffected.

-- 1. Restore students' ability to read published assignments in their own classes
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

-- 2. Allow students to read all class_members rows in classes they belong to
--    (previously limited to only their own row via student_id = auth.uid())
drop policy if exists "Students can read their own membership" on public.class_members;
create policy "Students can read classmates in their own classes"
  on public.class_members for select to authenticated
  using (
    exists (
      select 1
      from public.class_members as my_membership
      where my_membership.class_id = class_members.class_id
        and my_membership.student_id = (select auth.uid())
    )
  );
