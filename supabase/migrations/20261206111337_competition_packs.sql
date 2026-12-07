create table if not exists public.competition_packs (
  id uuid primary key,
  teacher_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  season text not null check (char_length(season) between 1 and 40),
  region text not null default '' check (char_length(region) <= 80),
  status text not null default 'draft' check (status = 'draft'),
  schema_version integer not null default 1 check (schema_version = 1),
  revision integer not null default 1 check (revision > 0),
  pack_data jsonb not null check (jsonb_typeof(pack_data) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists competition_packs_teacher_updated_idx
  on public.competition_packs (teacher_id, updated_at desc);

alter table public.competition_packs enable row level security;

drop policy if exists "Teachers can manage their own competition pack drafts" on public.competition_packs;
create policy "Teachers can manage their own competition pack drafts"
  on public.competition_packs for all to authenticated
  using (teacher_id = (select auth.uid()) and status = 'draft')
  with check (teacher_id = (select auth.uid()) and status = 'draft');

revoke all on public.competition_packs from anon;
grant select, insert, update, delete on public.competition_packs to authenticated;
