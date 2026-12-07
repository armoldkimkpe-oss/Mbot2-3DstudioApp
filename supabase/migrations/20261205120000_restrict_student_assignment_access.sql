-- Lock student boundary: students can join a class and appear in the teacher roster,
-- but cannot read any assignment rows (published or otherwise).
-- Students still cannot read other students' class_members rows (existing policy:
-- "Students can read their own membership" limits them to their own row).
--
-- Teachers are unaffected: "Teachers can manage assignments in their own classes"
-- still allows full CRUD on assignments where teacher_id = auth.uid().

drop policy if exists "Students can read published assignments in their classes" on public.assignments;
