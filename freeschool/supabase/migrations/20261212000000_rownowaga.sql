-- =====================================================================
-- „Równowaga w sali” – schemat bazy (Supabase / Postgres 15+)
--
-- Przeglądarka (klucz publishable → rola anon/authenticated) może tylko
-- CZYTAĆ rooms, settings, room_state, readings, events oraz wołać RPC
-- room_report i room_history. Wszystkie zapisy idą przez API Next.js
-- z kluczem secret (rola service_role omija RLS).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tabele
-- ---------------------------------------------------------------------

create table if not exists public.rooms (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  created_at  timestamptz not null default now()
);

create table if not exists public.devices (
  id            uuid primary key default gen_random_uuid(),
  room_id       uuid not null references public.rooms(id) on delete cascade,
  name          text not null default 'ESP32',
  -- 64 znaki hex (2 × UUIDv4 bez myślników; gen_random_uuid() jest kryptograficznie losowe)
  api_key       text not null unique
                default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
                check (api_key ~ '^[0-9a-f]{64}$'),
  last_seen_at  timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists devices_room_idx on public.devices (room_id);

-- Progi „złotego środka”: <metryka>_min / <metryka>_max
create table if not exists public.settings (
  room_id             uuid primary key references public.rooms(id) on delete cascade,

  temperature_min     double precision not null default 20,
  temperature_max     double precision not null default 24,
  humidity_min        double precision not null default 40,
  humidity_max        double precision not null default 60,
  co2_min             double precision not null default 0,
  co2_max             double precision not null default 1000,
  noise_db_min        double precision not null default 0,
  noise_db_max        double precision not null default 65,
  lux_min             double precision not null default 300,
  lux_max             double precision not null default 1000,
  motion_level_min    double precision not null default 10,
  motion_level_max    double precision not null default 70,
  distance_cm_min     double precision not null default 30,
  distance_cm_max     double precision not null default 60,
  occupancy_min       double precision not null default 1,
  occupancy_max       double precision not null default 30,

  temperature_hyst    double precision not null default 0.5 check (temperature_hyst >= 0),
  co2_hyst            double precision not null default 150 check (co2_hyst >= 0),

  auto_mode           boolean not null default true,
  break_after_min     integer not null default 45 check (break_after_min > 0),
  alert_cooldown_min  integer not null default 10 check (alert_cooldown_min >= 0),
  override_minutes    integer not null default 30 check (override_minutes > 0),
  slack_alerts        boolean not null default true,

  updated_at          timestamptz not null default now(),

  check (temperature_min  < temperature_max),
  check (humidity_min     < humidity_max),
  check (co2_min          < co2_max),
  check (noise_db_min     < noise_db_max),
  check (lux_min          < lux_max),
  check (motion_level_min < motion_level_max),
  check (distance_cm_min  < distance_cm_max),
  check (occupancy_min    < occupancy_max)
);

-- Docelowy stan elementów wykonawczych
create table if not exists public.room_state (
  room_id         uuid primary key references public.rooms(id) on delete cascade,
  window_open     boolean not null default false,
  heating_on      boolean not null default false,
  blinds_pct      integer not null default 0 check (blinds_pct between 0 and 100), -- 0 = odsłonięte
  break_signal    boolean not null default false,
  posture         text check (posture in ('low', 'ok', 'high')),
  override_until  timestamptz,
  updated_at      timestamptz not null default now()
);

create table if not exists public.readings (
  id            bigint generated always as identity primary key,
  room_id       uuid not null references public.rooms(id) on delete cascade,
  device_id     uuid references public.devices(id) on delete set null,
  created_at    timestamptz not null default now(),

  temperature   double precision,
  humidity      double precision,
  co2           double precision,
  noise_db      double precision,
  lux           double precision,
  motion_level  double precision,
  distance_cm   double precision,
  occupancy     double precision,

  -- stan raportowany przez urządzenie
  window_open   boolean,
  heating_on    boolean,
  blinds_pct    integer check (blinds_pct between 0 and 100)
);
create index if not exists readings_room_time_idx on public.readings (room_id, created_at desc);

create table if not exists public.events (
  id          bigint generated always as identity primary key,
  room_id     uuid not null references public.rooms(id) on delete cascade,
  created_at  timestamptz not null default now(),
  metric      text,
  kind        text not null check (kind in ('low', 'high', 'action', 'info')),
  message     text not null,
  value       double precision,
  notified    boolean not null default false
);
create index if not exists events_room_time_idx   on public.events (room_id, created_at desc);
create index if not exists events_cooldown_idx    on public.events (room_id, metric, kind, created_at desc);

-- ---------------------------------------------------------------------
-- Triggery
-- ---------------------------------------------------------------------

-- Nowa sala → domyślne ustawienia i stan
create or replace function public.tg_room_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.settings (room_id) values (new.id) on conflict do nothing;
  insert into public.room_state (room_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists rooms_defaults on public.rooms;
create trigger rooms_defaults
  after insert on public.rooms
  for each row execute function public.tg_room_defaults();

create or replace function public.tg_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists settings_touch on public.settings;
create trigger settings_touch before update on public.settings
  for each row execute function public.tg_touch_updated_at();

drop trigger if exists room_state_touch on public.room_state;
create trigger room_state_touch before update on public.room_state
  for each row execute function public.tg_touch_updated_at();

-- ---------------------------------------------------------------------
-- RPC: room_report – statystyki per metryka względem progów sali
-- {metryka: {samples, avg, min, max, low_pct, ok_pct, high_pct}}
-- ---------------------------------------------------------------------

create or replace function public.room_report(
  p_room uuid,
  p_from timestamptz,
  p_to   timestamptz default now()
)
returns jsonb
language sql
stable
set search_path = public
as $$
  with s as (
    select * from settings where room_id = p_room
  ),
  v as (
    select m.metric, m.val, m.lo, m.hi
    from readings r
    cross join s
    cross join lateral (values
      ('temperature',  r.temperature,  s.temperature_min,  s.temperature_max),
      ('humidity',     r.humidity,     s.humidity_min,     s.humidity_max),
      ('co2',          r.co2,          s.co2_min,          s.co2_max),
      ('noise_db',     r.noise_db,     s.noise_db_min,     s.noise_db_max),
      ('lux',          r.lux,          s.lux_min,          s.lux_max),
      ('motion_level', r.motion_level, s.motion_level_min, s.motion_level_max),
      ('distance_cm',  r.distance_cm,  s.distance_cm_min,  s.distance_cm_max),
      ('occupancy',    r.occupancy,    s.occupancy_min,    s.occupancy_max)
    ) as m(metric, val, lo, hi)
    where r.room_id = p_room
      and r.created_at >= p_from
      and r.created_at <  p_to
      and m.val is not null
  ),
  agg as (
    select
      metric,
      count(*)                                                                  as samples,
      round(avg(val)::numeric, 2)                                               as avg,
      min(val)                                                                  as min,
      max(val)                                                                  as max,
      round(100.0 * count(*) filter (where val < lo) / count(*), 1)             as low_pct,
      round(100.0 * count(*) filter (where val between lo and hi) / count(*), 1) as ok_pct,
      round(100.0 * count(*) filter (where val > hi) / count(*), 1)             as high_pct
    from v
    group by metric
  )
  select coalesce(
    jsonb_object_agg(
      metric,
      jsonb_build_object(
        'samples', samples, 'avg', avg, 'min', min, 'max', max,
        'low_pct', low_pct, 'ok_pct', ok_pct, 'high_pct', high_pct
      )
    ),
    '{}'::jsonb
  )
  from agg;
$$;

-- ---------------------------------------------------------------------
-- RPC: room_history – średnie w kubełkach czasu (do wykresów)
-- ---------------------------------------------------------------------

create or replace function public.room_history(
  p_room            uuid,
  p_from            timestamptz,
  p_bucket_seconds  integer default 60
)
returns table (
  bucket        timestamptz,
  samples       bigint,
  temperature   double precision,
  humidity      double precision,
  co2           double precision,
  noise_db      double precision,
  lux           double precision,
  motion_level  double precision,
  distance_cm   double precision,
  occupancy     double precision
)
language sql
stable
set search_path = public
as $$
  select
    date_bin(make_interval(secs => greatest(p_bucket_seconds, 1)), r.created_at, timestamptz '2000-01-01') as bucket,
    count(*)            as samples,
    avg(r.temperature)  as temperature,
    avg(r.humidity)     as humidity,
    avg(r.co2)          as co2,
    avg(r.noise_db)     as noise_db,
    avg(r.lux)          as lux,
    avg(r.motion_level) as motion_level,
    avg(r.distance_cm)  as distance_cm,
    avg(r.occupancy)    as occupancy
  from readings r
  where r.room_id = p_room
    and r.created_at >= p_from
  group by 1
  order by 1;
$$;

-- ---------------------------------------------------------------------
-- RLS i uprawnienia
-- ---------------------------------------------------------------------

alter table public.rooms       enable row level security;
alter table public.devices     enable row level security;
alter table public.settings    enable row level security;
alter table public.room_state  enable row level security;
alter table public.readings    enable row level security;
alter table public.events      enable row level security;

do $$
declare
  t text;
begin
  -- role Supabase; w czystym Postgresie (np. testy) tworzymy je, żeby migracja przeszła
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;

  -- przeglądarka: wyłącznie odczyt
  foreach t in array array['rooms', 'settings', 'room_state', 'readings', 'events'] loop
    execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format(
      'create policy %I on public.%I for select to anon, authenticated using (true)',
      t || '_read', t
    );
  end loop;

  -- urządzenia (z kluczami API) są niewidoczne dla klucza publishable
  revoke all on public.devices from anon, authenticated;
end;
$$;

revoke execute on function public.room_report(uuid, timestamptz, timestamptz) from public;
revoke execute on function public.room_history(uuid, timestamptz, integer)     from public;
grant  execute on function public.room_report(uuid, timestamptz, timestamptz) to anon, authenticated;
grant  execute on function public.room_history(uuid, timestamptz, integer)     to anon, authenticated;
revoke execute on function public.tg_room_defaults() from public;

-- ---------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------

do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['readings', 'room_state', 'events', 'settings'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Seed: „Sala 101” + jedno urządzenie
-- ---------------------------------------------------------------------

do $$
declare
  v_room uuid;
begin
  if not exists (select 1 from public.rooms) then
    insert into public.rooms (name) values ('Sala 101') returning id into v_room;
    insert into public.devices (room_id, name) values (v_room, 'ESP32 – Sala 101');
  end if;
end;
$$;
