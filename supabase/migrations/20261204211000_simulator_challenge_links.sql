alter table public.assignments
  add column if not exists simulator_challenge_id integer;

do $$
begin
  alter table public.assignments
    add constraint assignments_simulator_challenge_id_check
    check (simulator_challenge_id is null or simulator_challenge_id between 1 and 26);
exception
  when duplicate_object then null;
end;
$$;
