create table if not exists public.assignment_text_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  response_text text not null check (char_length(btrim(response_text)) between 1 and 5000),
  coach_feedback text not null default '' check (char_length(coach_feedback) <= 4000),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint assignment_text_submissions_review_pair_check
    check ((reviewed_at is null and reviewed_by is null) or (reviewed_at is not null and reviewed_by is not null))
);

create index if not exists assignment_text_submissions_assignment_created_idx
  on public.assignment_text_submissions (assignment_id, created_at desc);
create index if not exists assignment_text_submissions_student_created_idx
  on public.assignment_text_submissions (student_id, created_at desc);

alter table public.assignment_text_submissions enable row level security;

drop policy if exists "Students can read their own written assignment submissions" on public.assignment_text_submissions;
create policy "Students can read their own written assignment submissions"
  on public.assignment_text_submissions for select to authenticated
  using (student_id = (select auth.uid()));

drop policy if exists "Teachers can read written submissions in their classes" on public.assignment_text_submissions;
create policy "Teachers can read written submissions in their classes"
  on public.assignment_text_submissions for select to authenticated
  using (
    exists (
      select 1
      from public.assignments as assignment
      join public.classes as class on class.id = assignment.class_id
      where assignment.id = assignment_text_submissions.assignment_id
        and class.teacher_id = (select auth.uid())
    )
  );

drop policy if exists "Students can submit written work for published assignments" on public.assignment_text_submissions;
create policy "Students can submit written work for published assignments"
  on public.assignment_text_submissions for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is true
    and exists (
      select 1
      from public.assignments as assignment
      join public.class_members as membership on membership.class_id = assignment.class_id
      where assignment.id = assignment_text_submissions.assignment_id
        and assignment.status = 'published'
        and membership.student_id = (select auth.uid())
    )
  );

drop policy if exists "Teachers can review written submissions in their classes" on public.assignment_text_submissions;
create policy "Teachers can review written submissions in their classes"
  on public.assignment_text_submissions for update to authenticated
  using (
    exists (
      select 1
      from public.assignments as assignment
      join public.classes as class on class.id = assignment.class_id
      where assignment.id = assignment_text_submissions.assignment_id
        and class.teacher_id = (select auth.uid())
    )
  )
  with check (
    reviewed_by = (select auth.uid())
    and reviewed_at is not null
    and exists (
      select 1
      from public.assignments as assignment
      join public.classes as class on class.id = assignment.class_id
      where assignment.id = assignment_text_submissions.assignment_id
        and class.teacher_id = (select auth.uid())
    )
  );

revoke all on public.assignment_text_submissions from public, anon, authenticated;
grant select, insert on public.assignment_text_submissions to authenticated;
grant update (coach_feedback, reviewed_at, reviewed_by)
  on public.assignment_text_submissions to authenticated;
