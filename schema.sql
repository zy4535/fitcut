-- ── FitCut database schema + row-level security ──
-- Paste this whole file into Supabase: SQL Editor -> New query -> Run.

create table if not exists public.profiles (
  user_id        uuid primary key references auth.users on delete cascade,
  mode           text not null default 'cut',
  sex            text not null default 'male',
  age            int,
  height_in      numeric,
  current_weight numeric,
  start_weight   numeric,
  activity       text not null default 'light',
  goal_weight    numeric,
  goal_date      date,
  override_safety boolean default false,
  timezone       text,
  updated_at     timestamptz default now()
);

create table if not exists public.weigh_ins (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  date       date not null,
  weight     numeric not null,
  created_at timestamptz default now()
);

create table if not exists public.food_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  date       date not null,
  meal       text not null,
  name       text not null,
  unit       text,
  qty        numeric not null,
  kcal       numeric not null,
  protein    numeric default 0,
  carbs      numeric default 0,
  fat        numeric default 0,
  fiber      numeric default 0,
  created_at timestamptz default now()
);

create table if not exists public.cardio_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  date       date not null,
  activity   text not null,
  detail     text,
  kcal       numeric not null,
  created_at timestamptz default now()
);

-- Turn on row-level security so each user only sees their own rows.
alter table public.profiles   enable row level security;
alter table public.weigh_ins  enable row level security;
alter table public.food_log   enable row level security;
alter table public.cardio_log enable row level security;

-- One policy per table: you may read/write only rows you own.
create policy "own profiles"   on public.profiles   for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own weigh_ins"  on public.weigh_ins  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own food_log"   on public.food_log   for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own cardio_log" on public.cardio_log for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Helpful indexes for the per-day queries.
create index if not exists food_log_user_date   on public.food_log   (user_id, date);
create index if not exists cardio_log_user_date on public.cardio_log (user_id, date);
create index if not exists weigh_ins_user_date  on public.weigh_ins  (user_id, date);

-- ── Goal sessions (same as migration_add_goal_sessions.sql) ──

create table if not exists public.goal_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade,
  mode         text not null default 'cut',
  start_date   date not null,
  start_weight numeric not null,
  goal_weight  numeric,
  goal_date    date,
  end_date     date,            -- empty while the session is in progress
  end_weight   numeric,
  created_at   timestamptz default now()
);

alter table public.goal_sessions enable row level security;

drop policy if exists "own goal_sessions" on public.goal_sessions;
create policy "own goal_sessions" on public.goal_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Signed-in users may use the table (row-level security still limits them to their own rows).
grant select, insert, update, delete on public.goal_sessions to authenticated;

create index if not exists goal_sessions_user_start on public.goal_sessions (user_id, start_date);
-- At most one session in progress per person.
create unique index if not exists goal_sessions_one_active on public.goal_sessions (user_id) where end_date is null;

-- Strength sets (camera coach or typed in). The app keeps a copy on the device
-- and syncs it with this table. See migration_add_lift_sets.sql for older projects.
create table if not exists public.lift_sets (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade,
  lift         text not null,              -- "squat", "bench", ... or an exercise name
  weight       numeric,                    -- pounds; empty = bodyweight
  reps         integer not null default 0, -- reps counted
  ok_reps      integer,                    -- reps the coach judged complete
  good_reps    integer,                    -- reps the person confirmed
  source       text default 'coach',       -- 'coach' (camera) or 'manual' (typed in)
  details      jsonb,                      -- per-rep tempo / bar path from the coach
  performed_at timestamptz default now(),
  created_at   timestamptz default now()
);

alter table public.lift_sets enable row level security;

drop policy if exists "own lift_sets" on public.lift_sets;
create policy "own lift_sets" on public.lift_sets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on public.lift_sets to authenticated;

create index if not exists lift_sets_user_time on public.lift_sets (user_id, performed_at desc);

-- Saved meals and water. See migration_add_meals_water.sql for older projects.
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

-- Workout routines and reminders. See migration_add_routines_reminders.sql for older projects.
-- A routine: a named list of exercises, optionally planned for certain weekdays.
create table if not exists public.routines (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  name       text not null,
  days       integer[] not null default '{}',       -- 0 = Sunday ... 6 = Saturday
  items      jsonb not null default '[]'::jsonb,    -- [{ lift, sets, reps }]
  last_done  date,
  created_at timestamptz default now()
);
alter table public.routines enable row level security;
drop policy if exists "own routines" on public.routines;
create policy "own routines" on public.routines
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.routines to authenticated;
create index if not exists routines_user on public.routines (user_id, created_at);

-- When to remind someone, in their own time zone ('HH:MM', empty = off).
create table if not exists public.reminders (
  user_id    uuid primary key references auth.users on delete cascade,
  tz         text not null default 'UTC',
  lang       text not null default 'en',
  weigh_at   text,
  food_at    text,
  workout_at text,
  sent       jsonb not null default '{}'::jsonb     -- the last day each kind was sent
);
alter table public.reminders enable row level security;
drop policy if exists "own reminders" on public.reminders;
create policy "own reminders" on public.reminders
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.reminders to authenticated;

-- The devices that asked for notifications (the address the browser gives us).
create table if not exists public.push_subs (
  user_id    uuid not null references auth.users on delete cascade,
  endpoint   text not null,
  keys       jsonb not null,
  created_at timestamptz default now(),
  primary key (user_id, endpoint)
);
alter table public.push_subs enable row level security;
drop policy if exists "own push_subs" on public.push_subs;
create policy "own push_subs" on public.push_subs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.push_subs to authenticated;

-- The reminder job runs with the service role.
grant select, insert, update, delete on public.reminders, public.push_subs, public.routines to service_role;
