-- Run once in Supabase (SQL Editor -> New query -> clear the box -> paste -> Run).
-- Adds saved meals and water tracking. Safe to run more than once.

-- A saved meal: a name and the foods in it, logged together with one tap.
create table if not exists public.saved_meals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  name       text not null,
  items      jsonb not null default '[]'::jsonb,   -- [{ name, unit, qty, kcal, p, c, f, fib }]
  created_at timestamptz default now()
);
alter table public.saved_meals enable row level security;
drop policy if exists "own saved_meals" on public.saved_meals;
create policy "own saved_meals" on public.saved_meals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.saved_meals to authenticated;
create index if not exists saved_meals_user on public.saved_meals (user_id, created_at);

-- Water: one row per day, in millilitres.
create table if not exists public.water_log (
  user_id uuid not null references auth.users on delete cascade,
  date    date not null,
  ml      integer not null default 0,
  primary key (user_id, date)
);
alter table public.water_log enable row level security;
drop policy if exists "own water_log" on public.water_log;
create policy "own water_log" on public.water_log
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.water_log to authenticated;

-- Make the new tables visible to the app straight away.
notify pgrst, 'reload schema';
