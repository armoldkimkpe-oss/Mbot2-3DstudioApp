alter table public.assignment_submissions
  add column if not exists program_snapshot jsonb not null default '[]'::jsonb,
  add column if not exists program_runs integer not null default 0;

create or replace function public.mblock_snapshot_block_count(snapshot_json jsonb)
returns integer
language sql
immutable
set search_path = pg_catalog
as $$
  with recursive blocks(value) as (
    select root.value
    from jsonb_array_elements(
      case when jsonb_typeof(snapshot_json) = 'array' then snapshot_json else '[]'::jsonb end
    ) as root(value)
    union all
    select child.value
    from blocks as parent
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(parent.value -> 'children') = 'array'
        then parent.value -> 'children'
        else '[]'::jsonb
      end
    ) as child(value)
  )
  select count(*)::integer from blocks;
$$;

revoke all on function public.mblock_snapshot_block_count(jsonb) from public, anon;
grant execute on function public.mblock_snapshot_block_count(jsonb) to authenticated, service_role;

alter table public.assignment_submissions
  drop constraint if exists assignment_submissions_program_snapshot_check;
alter table public.assignment_submissions
  add constraint assignment_submissions_program_snapshot_check
  check (case
    when jsonb_typeof(program_snapshot) = 'array'
      then jsonb_array_length(program_snapshot) <= 100
        and pg_column_size(program_snapshot) <= 131072
        and public.mblock_snapshot_block_count(program_snapshot) <= 100
    else false
  end);

alter table public.assignment_submissions
  drop constraint if exists assignment_submissions_program_runs_check;
alter table public.assignment_submissions
  add constraint assignment_submissions_program_runs_check
  check (program_runs between 0 and 100);

drop policy if exists "Students can submit attempts for published class assignments" on public.assignment_submissions;
create policy "Students can submit attempts for published class assignments"
  on public.assignment_submissions for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and program_runs between 1 and 100
    and case
      when jsonb_typeof(program_snapshot) = 'array'
        then jsonb_array_length(program_snapshot) between 1 and 100
          and public.mblock_snapshot_block_count(program_snapshot) between 1 and 100
      else false
    end
    and pg_column_size(program_snapshot) <= 131072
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

comment on column public.assignment_submissions.program_snapshot is
  'Student-submitted mBlock snapshot at the time their simulator program ran; practice evidence, not a server-verified execution trace.';
