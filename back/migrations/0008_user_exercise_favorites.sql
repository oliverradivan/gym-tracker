create table if not exists public.user_exercise_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);

alter table public.user_exercise_favorites enable row level security;
grant select, insert, delete on public.user_exercise_favorites to authenticated;

create policy "Users can view their own favorite exercises"
  on public.user_exercise_favorites for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can pin their own favorite exercises"
  on public.user_exercise_favorites for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can unpin their own favorite exercises"
  on public.user_exercise_favorites for delete to authenticated
  using (user_id = (select auth.uid()));
