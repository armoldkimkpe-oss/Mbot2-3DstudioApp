create table if not exists public.competition_pack_review_requests (
  id uuid primary key default gen_random_uuid(),
  competition_pack_id uuid not null references public.competition_packs (id) on delete cascade,
  teacher_id uuid not null references auth.users (id) on delete cascade,
  pack_revision integer not null check (pack_revision > 0),
  pack_snapshot jsonb not null check (jsonb_typeof(pack_snapshot) = 'object'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'changes_requested')),
  reviewer_notes text not null default '' check (char_length(reviewer_notes) <= 4000),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (competition_pack_id, pack_revision)
);

create index if not exists competition_pack_reviews_teacher_created_idx
  on public.competition_pack_review_requests (teacher_id, created_at desc);

alter table public.competition_pack_review_requests enable row level security;

drop policy if exists "Teachers can read their own pack review requests" on public.competition_pack_review_requests;
create policy "Teachers can read their own pack review requests"
  on public.competition_pack_review_requests for select to authenticated
  using (teacher_id = (select auth.uid()));

drop policy if exists "Teachers can submit their own current pack revision" on public.competition_pack_review_requests;
create policy "Teachers can submit their own current pack revision"
  on public.competition_pack_review_requests for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1
      from public.competition_packs as pack
      where pack.id = competition_pack_review_requests.competition_pack_id
        and pack.teacher_id = (select auth.uid())
        and pack.revision = competition_pack_review_requests.pack_revision
        and pack.pack_data = competition_pack_review_requests.pack_snapshot
        and pack.status = 'draft'
    )
  );

revoke all on public.competition_pack_review_requests from anon, authenticated;
grant select on public.competition_pack_review_requests to authenticated;
grant insert (competition_pack_id, teacher_id, pack_revision, pack_snapshot)
  on public.competition_pack_review_requests to authenticated;
