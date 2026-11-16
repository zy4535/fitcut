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
