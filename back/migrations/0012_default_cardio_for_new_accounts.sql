create or replace function public.create_default_cardio_exercise()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.exercises (name, category, created_by)
  values ('Cardio', 'Cardio', new.id)
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists create_default_cardio_exercise on auth.users;
create trigger create_default_cardio_exercise
after insert on auth.users
for each row
execute function public.create_default_cardio_exercise();

insert into public.exercises (name, category, created_by)
select 'Cardio', 'Cardio', users.id
from auth.users as users
on conflict do nothing;
