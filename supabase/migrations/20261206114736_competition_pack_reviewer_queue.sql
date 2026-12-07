create table if not exists public.competition_pack_reviewers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  granted_at timestamptz not null default now()
);

alter table public.competition_pack_review_requests
  add column if not exists reviewed_by uuid references auth.users (id) on delete set null;

alter table public.competition_pack_reviewers enable row level security;
alter table public.competition_pack_review_requests enable row level security;

drop policy if exists "Reviewers can read their own reviewer grant" on public.competition_pack_reviewers;
create policy "Reviewers can read their own reviewer grant"
  on public.competition_pack_reviewers for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Competition pack reviewers can read review requests" on public.competition_pack_review_requests;
create policy "Competition pack reviewers can read review requests"
  on public.competition_pack_review_requests for select to authenticated
  using (
    exists (
      select 1
      from public.competition_pack_reviewers as reviewer
      where reviewer.user_id = (select auth.uid())
    )
  );

drop policy if exists "Reviewers can decide another coach's pending pack" on public.competition_pack_review_requests;
create policy "Reviewers can decide another coach's pending pack"
  on public.competition_pack_review_requests for update to authenticated
  using (
    status = 'pending'
    and teacher_id <> (select auth.uid())
    and exists (
      select 1
      from public.competition_pack_reviewers as reviewer
      where reviewer.user_id = (select auth.uid())
    )
  )
  with check (
    status in ('approved', 'changes_requested')
    and teacher_id <> (select auth.uid())
    and reviewed_at is not null
    and reviewed_by = (select auth.uid())
    and (status <> 'changes_requested' or char_length(btrim(reviewer_notes)) > 0)
    and exists (
      select 1
      from public.competition_pack_reviewers as reviewer
      where reviewer.user_id = (select auth.uid())
    )
  );

revoke all on public.competition_pack_reviewers from anon, authenticated;
grant select on public.competition_pack_reviewers to authenticated;

revoke update (status, reviewer_notes, reviewed_at, reviewed_by)
  on public.competition_pack_review_requests from authenticated;
grant update (status, reviewer_notes, reviewed_at, reviewed_by)
  on public.competition_pack_review_requests to authenticated;
