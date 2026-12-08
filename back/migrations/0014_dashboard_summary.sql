create or replace function public.get_workout_dashboard_summary()
returns jsonb
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with categorized_logs as materialized (
    select
      logs.log_date,
      logs.created_at,
      case lower(exercises.category)
        when 'push' then 'Push'
        when 'pull' then 'Pull'
        when 'leg' then 'Leg'
        when 'cardio' then 'Cardio'
        else 'Other'
      end as category,
      case
        when lower(exercises.category) = 'cardio' then 0::double precision
        else coalesce(logs.weight, 0)::double precision
          * coalesce(logs.reps, 0)::double precision
      end as volume
    from public.workout_logs as logs
    join public.exercises as exercises
      on exercises.id = logs.exercise_id
    where logs.user_id = (select auth.uid())
  ),
  category_counts as (
    select
      log_date,
      category,
      count(*) as category_count,
      max(created_at) as first_seen_at
    from categorized_logs
    group by log_date, category
  ),
  selected_categories as (
    select distinct on (log_date)
      log_date,
      category
    from category_counts
    order by
      log_date,
      category_count desc,
      first_seen_at,
      category
  ),
  daily_volumes as (
    select
      log_date,
      sum(volume order by created_at desc) as total_volume
    from categorized_logs
    group by log_date
  ),
  daily as (
    select
      volumes.log_date,
      volumes.total_volume,
      categories.category
    from daily_volumes as volumes
    join selected_categories as categories using (log_date)
  )
  select jsonb_build_object(
    'sessions',
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'date', log_date,
          'total_volume',
          case
            when total_volume = trunc(total_volume)
              then to_jsonb(trunc(total_volume::numeric))
            else to_jsonb(total_volume)
          end,
          'category', category
        )
        order by log_date desc
      ),
      '[]'::jsonb
    ),
    'total_days_exercised',
    count(*)
  )
  from daily;
$$;

revoke all on function public.get_workout_dashboard_summary() from public, anon;
grant execute on function public.get_workout_dashboard_summary() to authenticated;
