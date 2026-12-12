-- =====================================================================
-- „Równowaga w sali” – wentylator (element wykonawczy sterowany automatem
-- na podstawie pogody z Open-Meteo). Można uruchomić wielokrotnie.
-- =====================================================================

alter table public.room_state add column if not exists fan_on boolean not null default false;
alter table public.readings   add column if not exists fan_on boolean;

comment on column public.room_state.fan_on is 'Docelowy stan wentylatora (true = włączony)';
comment on column public.readings.fan_on   is 'Stan wentylatora raportowany przez urządzenie';
