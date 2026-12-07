-- Keep completed student work visible after a teacher pauses its assignment.
create or replace function private.student_has_assignment_work(target_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.assignment_submissions as submission
    where submission.assignment_id = target_assignment_id
      and submission.student_id = (select auth.uid())
  ) or exists (
    select 1
    from public.assignment_text_submissions as submission
    where submission.assignment_id = target_assignment_id
      and submission.student_id = (select auth.uid())
  );
$$;

revoke all on function private.student_has_assignment_work(uuid) from public, anon;
grant execute on function private.student_has_assignment_work(uuid) to authenticated;

drop policy if exists "Students can read assignments with their own submissions" on public.assignments;
create policy "Students can read assignments with their own submissions"
  on public.assignments for select to authenticated
  using (
    private.student_belongs_to_class(assignments.class_id)
    and private.student_has_assignment_work(assignments.id)
  );

-- A review must contain feedback. NOT VALID preserves legacy rows while
-- enforcing the rule for all new and updated rows.
alter table public.assignment_submissions
  drop constraint if exists assignment_submissions_review_requires_feedback_check;
alter table public.assignment_submissions
  add constraint assignment_submissions_review_requires_feedback_check
  check (reviewed_at is null or char_length(btrim(coach_feedback)) > 0) not valid;

alter table public.assignment_text_submissions
  drop constraint if exists assignment_text_submissions_review_requires_feedback_check;
alter table public.assignment_text_submissions
  add constraint assignment_text_submissions_review_requires_feedback_check
  check (reviewed_at is null or char_length(btrim(coach_feedback)) > 0) not valid;
