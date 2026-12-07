alter table public.assignment_submissions
  add column if not exists robot_inspection jsonb
    constraint assignment_submissions_robot_inspection_check
    check (
      robot_inspection is null
      or (
        jsonb_typeof(robot_inspection) = 'object'
        and pg_column_size(robot_inspection) <= 8192
      )
    );
