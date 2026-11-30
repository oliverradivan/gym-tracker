insert into public.exercises (name, category, created_by)
values ('Cardio', 'Cardio', null)
on conflict ((lower(name)))
do update set category = excluded.category, created_by = null;

alter table public.workout_logs
  add constraint workout_logs_cardio_distance_options_check
  check (distance_km is null or distance_km in (1, 2, 3, 5, 10, 15, 20, 25))
  not valid;
