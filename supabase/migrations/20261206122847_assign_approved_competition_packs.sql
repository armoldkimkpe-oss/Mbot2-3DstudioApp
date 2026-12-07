alter table public.assignments
  add column if not exists competition_pack_review_request_id uuid
    references public.competition_pack_review_requests (id) on delete restrict,
  add column if not exists competition_pack_snapshot jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'assignments_competition_pack_snapshot_pair_check'
      and conrelid = 'public.assignments'::regclass
  ) then
    alter table public.assignments
      add constraint assignments_competition_pack_snapshot_pair_check
      check (
        (competition_pack_review_request_id is null and competition_pack_snapshot is null)
        or (
          competition_pack_review_request_id is not null
          and jsonb_typeof(competition_pack_snapshot) = 'object'
        )
      );
  end if;
end;
$$;

create index if not exists assignments_competition_pack_review_request_idx
  on public.assignments (competition_pack_review_request_id)
  where competition_pack_review_request_id is not null;

drop policy if exists "Teachers can manage assignments in their own classes" on public.assignments;
create policy "Teachers can manage assignments in their own classes"
  on public.assignments for all to authenticated
  using (
    exists (
      select 1
      from public.classes
      where classes.id = assignments.class_id
        and classes.teacher_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.classes
      where classes.id = assignments.class_id
        and classes.teacher_id = (select auth.uid())
    )
    and (
      (competition_pack_review_request_id is null and competition_pack_snapshot is null)
      or exists (
        select 1
        from public.competition_pack_review_requests as reviewed_pack
        where reviewed_pack.id = assignments.competition_pack_review_request_id
          and reviewed_pack.teacher_id = (select auth.uid())
          and reviewed_pack.status = 'approved'
          and reviewed_pack.pack_snapshot = assignments.competition_pack_snapshot
      )
    )
  );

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
