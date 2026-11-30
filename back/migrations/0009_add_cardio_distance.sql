-- 1. Add the new distance column
alter table public.workout_logs
  add column distance_km numeric;

-- 2. Distance must be empty or greater than 0
alter table public.workout_logs
  add constraint workout_logs_distance_km_check
  check (distance_km is null or distance_km > 0);

-- 3. Replace the old entry-type rule
alter table public.workout_logs
  drop constraint workout_logs_entry_type_check;

-- 4. Enforce the new rule for inserts and updates without checking legacy rows
alter table public.workout_logs
  add constraint workout_logs_entry_type_check check (
    -- strength: weight + reps only
    (weight is not null and reps is not null
      and duration_seconds is null and distance_km is null)
    -- cardio: both duration and distance required, no weight/reps
    or (duration_seconds is not null and distance_km is not null
      and duration_seconds > 0 and distance_km > 0
      and weight is null and reps is null)
  ) not valid;
