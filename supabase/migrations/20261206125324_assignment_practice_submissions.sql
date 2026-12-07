create table if not exists public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  simulator_attempt_id text not null check (char_length(simulator_attempt_id) between 1 and 80),
  challenge_id integer not null check (challenge_id between 1 and 26),
  challenge_title text not null check (char_length(challenge_title) between 1 and 160),
  attempt_status text not null check (attempt_status in ('completed', 'abandoned', 'interrupted')),
  duration_sec integer check (duration_sec between 0 and 86400),
  stars smallint not null default 0 check (stars between 0 and 3),
  score integer check (score is null or score >= 0),
  started_at timestamptz,
  ended_at timestamptz,
  student_note text not null default '' check (char_length(student_note) <= 2000),
  coach_feedback text not null default '' check (char_length(coach_feedback) <= 4000),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint assignment_submissions_review_pair_check
    check ((reviewed_at is null and reviewed_by is null) or (reviewed_at is not null and reviewed_by is not null)),
  constraint assignment_submissions_attempt_time_check
    check (started_at is null or ended_at is null or ended_at >= started_at),
  constraint assignment_submissions_one_attempt_per_assignment
    unique (assignment_id, student_id, simulator_attempt_id)
);

create index if not exists assignment_submissions_assignment_created_idx
  on public.assignment_submissions (assignment_id, created_at desc);
create index if not exists assignment_submissions_student_created_idx
  on public.assignment_submissions (student_id, created_at desc);

alter table public.assignment_submissions enable row level security;

drop policy if exists "Students can read their own assignment submissions" on public.assignment_submissions;
create policy "Students can read their own assignment submissions"
  on public.assignment_submissions for select to authenticated
  using (student_id = (select auth.uid()));

drop policy if exists "Teachers can read submissions in their classes" on public.assignment_submissions;
create policy "Teachers can read submissions in their classes"
  on public.assignment_submissions for select to authenticated
  using (
    exists (
      select 1
      from public.assignments as assignment
      join public.classes as class on class.id = assignment.class_id
      where assignment.id = assignment_submissions.assignment_id
        and class.teacher_id = (select auth.uid())
    )
  );

drop policy if exists "Students can submit attempts for published class assignments" on public.assignment_submissions;
create policy "Students can submit attempts for published class assignments"
  on public.assignment_submissions for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and exists (
      select 1
      from public.assignments as assignment
      join public.class_members as membership on membership.class_id = assignment.class_id
      where assignment.id = assignment_submissions.assignment_id
        and assignment.status = 'published'
        and assignment.simulator_challenge_id = assignment_submissions.challenge_id
        and membership.student_id = (select auth.uid())
    )
  );

drop policy if exists "Teachers can review submissions in their classes" on public.assignment_submissions;
create policy "Teachers can review submissions in their classes"
  on public.assignment_submissions for update to authenticated
  using (
    exists (
      select 1
      from public.assignments as assignment
      join public.classes as class on class.id = assignment.class_id
      where assignment.id = assignment_submissions.assignment_id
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
      where assignment.id = assignment_submissions.assignment_id
        and class.teacher_id = (select auth.uid())
    )
  );

revoke all on public.assignment_submissions from public, anon, authenticated;
grant select, insert on public.assignment_submissions to authenticated;
grant update (coach_feedback, reviewed_at, reviewed_by)
  on public.assignment_submissions to authenticated;
