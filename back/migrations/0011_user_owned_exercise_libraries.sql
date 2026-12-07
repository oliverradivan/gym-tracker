drop index if exists public.exercises_name_unique;

create temporary table exercise_owner_migration (
  source_exercise_id uuid not null,
  user_id uuid not null,
  user_exercise_id uuid not null default gen_random_uuid(),
  primary key (source_exercise_id, user_id)
) on commit drop;

insert into exercise_owner_migration (source_exercise_id, user_id)
select exercises.id, users.id
from public.exercises as exercises
cross join auth.users as users
where exercises.created_by is null;

insert into public.exercises (id, name, category, created_by)
select migration.user_exercise_id, exercises.name, exercises.category, migration.user_id
from exercise_owner_migration as migration
join public.exercises as exercises
  on exercises.id = migration.source_exercise_id;

update public.workout_logs as logs
set exercise_id = migration.user_exercise_id
from exercise_owner_migration as migration
where logs.exercise_id = migration.source_exercise_id
  and logs.user_id = migration.user_id;

update public.user_exercise_favorites as favorites
set exercise_id = migration.user_exercise_id
from exercise_owner_migration as migration
where favorites.exercise_id = migration.source_exercise_id
  and favorites.user_id = migration.user_id;

delete from public.exercises where created_by is null;

create unique index exercises_owner_name_unique
  on public.exercises (created_by, lower(name));

alter table public.exercises
  drop constraint if exists exercises_created_by_fkey;
alter table public.exercises
  add constraint exercises_created_by_fkey
  foreign key (created_by) references auth.users(id) on delete cascade;

drop policy if exists "exercises: read shared and own" on public.exercises;
create policy "Users can view their own exercises"
  on public.exercises for select to authenticated
  using (created_by = (select auth.uid()));
