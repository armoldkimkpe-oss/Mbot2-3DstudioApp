alter table public.assignment_submissions
  add column if not exists competition_pack_score integer
    constraint assignment_submissions_competition_pack_score_check
    check (competition_pack_score is null or competition_pack_score >= 0),
  add column if not exists competition_pack_score_events jsonb not null default '[]'::jsonb
    constraint assignment_submissions_competition_pack_score_events_check
    check (jsonb_typeof(competition_pack_score_events) = 'array');
