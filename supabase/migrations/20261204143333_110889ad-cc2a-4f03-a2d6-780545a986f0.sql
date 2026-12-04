
do $$ begin
  create type public.interaction_kind as enum ('viewed','saved','scheduled','completed','ignored','disliked','shared');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.calendar_kind as enum ('work','study','commitment','exercise','leisure','rest');
exception when duplicate_object then null; end $$;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end; $$;

create table if not exists public.data_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'admin',
  url text,
  notes text,
  last_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
grant select on public.data_sources to anon, authenticated;
grant insert, update, delete on public.data_sources to authenticated;
grant all on public.data_sources to service_role;
alter table public.data_sources enable row level security;
drop policy if exists "Anyone reads sources" on public.data_sources;
create policy "Anyone reads sources" on public.data_sources for select to anon, authenticated using (true);
drop policy if exists "Admins manage sources" on public.data_sources;
create policy "Admins manage sources" on public.data_sources for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  category_id uuid references public.activity_categories(id) on delete set null,
  group_key text not null,
  address text,
  neighborhood text,
  city text not null default 'Florianópolis',
  state text not null default 'SC',
  lat double precision,
  lng double precision,
  price_level smallint check (price_level between 0 and 5),
  price_min numeric(10,2),
  price_max numeric(10,2),
  price_is_estimate boolean not null default true,
  duration_min_minutes integer not null default 60 check (duration_min_minutes > 0),
  duration_max_minutes integer not null default 120,
  indoor boolean not null default false,
  energy text not null default 'calm',
  crowd text not null default 'busy',
  solo_friendly boolean not null default true,
  group_friendly boolean not null default true,
  family_friendly boolean not null default false,
  accessible boolean,
  best_periods text[] not null default '{morning,afternoon}',
  vibe_tags text[] not null default '{}',
  cover_image_url text,
  external_url text,
  is_demo boolean not null default false,
  is_verified boolean not null default false,
  is_active boolean not null default true,
  is_sponsored boolean not null default false,
  source_id uuid references public.data_sources(id) on delete set null,
  last_verified_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (duration_max_minutes >= duration_min_minutes)
);
grant select on public.activities to anon, authenticated;
grant insert, update, delete on public.activities to authenticated;
grant all on public.activities to service_role;
alter table public.activities enable row level security;
drop policy if exists "Anyone reads active activities" on public.activities;
create policy "Anyone reads active activities" on public.activities for select to anon, authenticated using (is_active);
drop policy if exists "Admins manage activities" on public.activities;
create policy "Admins manage activities" on public.activities for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create table if not exists public.activity_images (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  url text not null,
  caption text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
grant select on public.activity_images to anon, authenticated;
grant insert, update, delete on public.activity_images to authenticated;
grant all on public.activity_images to service_role;
alter table public.activity_images enable row level security;
drop policy if exists "Anyone reads activity images" on public.activity_images;
create policy "Anyone reads activity images" on public.activity_images for select to anon, authenticated using (true);
drop policy if exists "Admins manage activity images" on public.activity_images;
create policy "Admins manage activity images" on public.activity_images for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create table if not exists public.activity_opening_hours (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  opens time not null,
  closes time not null,
  is_verified boolean not null default false,
  created_at timestamptz not null default now()
);
grant select on public.activity_opening_hours to anon, authenticated;
grant insert, update, delete on public.activity_opening_hours to authenticated;
grant all on public.activity_opening_hours to service_role;
alter table public.activity_opening_hours enable row level security;
drop policy if exists "Anyone reads opening hours" on public.activity_opening_hours;
create policy "Anyone reads opening hours" on public.activity_opening_hours for select to anon, authenticated using (true);
drop policy if exists "Admins manage opening hours" on public.activity_opening_hours;
create policy "Admins manage opening hours" on public.activity_opening_hours for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  category_id uuid references public.activity_categories(id) on delete set null,
  group_key text not null default 'entretenimento',
  starts_at timestamptz not null,
  ends_at timestamptz,
  address text,
  city text not null default 'Florianópolis',
  lat double precision,
  lng double precision,
  price_min numeric(10,2),
  price_max numeric(10,2),
  is_free boolean not null default false,
  external_url text,
  image_url text,
  publish_until timestamptz,
  source_id uuid references public.data_sources(id) on delete set null,
  is_demo boolean not null default false,
  is_verified boolean not null default false,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.events to anon, authenticated;
grant insert, update, delete on public.events to authenticated;
grant all on public.events to service_role;
alter table public.events enable row level security;
drop policy if exists "Anyone reads active events" on public.events;
create policy "Anyone reads active events" on public.events for select to anon, authenticated using (is_active);
drop policy if exists "Admins manage events" on public.events;
create policy "Admins manage events" on public.events for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create table if not exists public.user_calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null,
  kind public.calendar_kind not null default 'leisure',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  recurrence text not null default 'none' check (recurrence in ('none','weekly')),
  activity_id uuid references public.activities(id) on delete set null,
  estimated_cost numeric(10,2),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (ends_at > starts_at)
);
grant select, insert, update, delete on public.user_calendar_events to authenticated;
grant all on public.user_calendar_events to service_role;
alter table public.user_calendar_events enable row level security;
drop policy if exists "Own calendar" on public.user_calendar_events;
create policy "Own calendar" on public.user_calendar_events for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.saved_activities (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, activity_id)
);
grant select, insert, delete on public.saved_activities to authenticated;
grant all on public.saved_activities to service_role;
alter table public.saved_activities enable row level security;
drop policy if exists "Own saved" on public.saved_activities;
create policy "Own saved" on public.saved_activities for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.activity_interactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  kind public.interaction_kind not null,
  context text,
  created_at timestamptz not null default now()
);
grant select, insert on public.activity_interactions to authenticated;
grant all on public.activity_interactions to service_role;
alter table public.activity_interactions enable row level security;
drop policy if exists "Own interactions read" on public.activity_interactions;
create policy "Own interactions read" on public.activity_interactions for select to authenticated using (user_id = auth.uid());
drop policy if exists "Own interactions insert" on public.activity_interactions;
create policy "Own interactions insert" on public.activity_interactions for insert to authenticated with check (user_id = auth.uid());

create table if not exists public.completed_experiences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  activity_id uuid references public.activities(id) on delete set null,
  title text not null,
  group_key text,
  completed_at timestamptz not null default now(),
  rating smallint check (rating between 1 and 5),
  would_repeat boolean,
  would_recommend boolean,
  highlight text,
  notes text,
  is_favorite boolean not null default false,
  spent numeric(10,2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.completed_experiences to authenticated;
grant all on public.completed_experiences to service_role;
alter table public.completed_experiences enable row level security;
drop policy if exists "Own experiences" on public.completed_experiences;
create policy "Own experiences" on public.completed_experiences for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.personal_itineraries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null default 'Meu fim de semana',
  kind text not null default 'weekend' check (kind in ('weekend','day','custom')),
  start_date date not null,
  end_date date not null,
  free_days date[] not null default '{}',
  people_count integer not null default 1 check (people_count >= 1),
  notes text,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (end_date >= start_date)
);
grant select on public.personal_itineraries to anon;
grant select, insert, update, delete on public.personal_itineraries to authenticated;
grant all on public.personal_itineraries to service_role;
alter table public.personal_itineraries enable row level security;
drop policy if exists "Own itineraries" on public.personal_itineraries;
create policy "Own itineraries" on public.personal_itineraries for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Public itineraries readable" on public.personal_itineraries;
create policy "Public itineraries readable" on public.personal_itineraries for select to anon, authenticated
  using (is_public and deleted_at is null);

create table if not exists public.itinerary_items (
  id uuid primary key default gen_random_uuid(),
  itinerary_id uuid not null references public.personal_itineraries(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  day_date date not null,
  start_time time,
  label text not null,
  activity_id uuid references public.activities(id) on delete set null,
  estimated_cost numeric(10,2),
  travel_minutes integer,
  sort_order integer not null default 0,
  notes text,
  created_at timestamptz not null default now()
);
grant select on public.itinerary_items to anon;
grant select, insert, update, delete on public.itinerary_items to authenticated;
grant all on public.itinerary_items to service_role;
alter table public.itinerary_items enable row level security;
drop policy if exists "Own itinerary items" on public.itinerary_items;
create policy "Own itinerary items" on public.itinerary_items for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Public itinerary items readable" on public.itinerary_items;
create policy "Public itinerary items readable" on public.itinerary_items for select to anon, authenticated
  using (exists (select 1 from public.personal_itineraries p where p.id = itinerary_id and p.is_public and p.deleted_at is null));

create table if not exists public.leisure_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  period text not null check (period in ('weekly','monthly')),
  group_key text not null default 'total',
  amount numeric(10,2) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, period, group_key)
);
grant select, insert, update, delete on public.leisure_budgets to authenticated;
grant all on public.leisure_budgets to service_role;
alter table public.leisure_budgets enable row level security;
drop policy if exists "Own budgets" on public.leisure_budgets;
create policy "Own budgets" on public.leisure_budgets for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.recommendation_weights (
  key text primary key,
  label text not null,
  weight numeric(5,2) not null check (weight >= 0),
  updated_at timestamptz not null default now()
);
grant select, update on public.recommendation_weights to authenticated;
grant all on public.recommendation_weights to service_role;
alter table public.recommendation_weights enable row level security;
drop policy if exists "Signed-in read weights" on public.recommendation_weights;
create policy "Signed-in read weights" on public.recommendation_weights for select to authenticated using (true);
drop policy if exists "Admins update weights" on public.recommendation_weights;
create policy "Admins update weights" on public.recommendation_weights for update to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create table if not exists public.recommendation_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  activity_id uuid references public.activities(id) on delete set null,
  surface text not null,
  score numeric(6,2),
  reasons text[] not null default '{}',
  accepted boolean,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.recommendation_logs to authenticated;
grant all on public.recommendation_logs to service_role;
alter table public.recommendation_logs enable row level security;
drop policy if exists "Own reco logs" on public.recommendation_logs;
create policy "Own reco logs" on public.recommendation_logs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.admin_list_users()
returns table (id uuid, full_name text, city text, state text, created_at timestamptz, is_active boolean, onboarding_completed boolean, is_admin boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'forbidden'; end if;
  return query select p.id, p.full_name, p.city, p.state, p.created_at, p.is_active, p.onboarding_completed,
    public.has_role(p.id,'admin')
    from public.profiles p where p.deleted_at is null order by p.created_at desc limit 500;
end; $$;

create or replace function public.admin_set_user_active(_user_id uuid, _active boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'forbidden'; end if;
  if _user_id = auth.uid() then raise exception 'cannot change own status'; end if;
  update public.profiles set is_active = _active where id = _user_id;
end; $$;

create or replace function public.admin_metrics()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare result jsonb;
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'forbidden'; end if;
  select jsonb_build_object(
    'total_users', (select count(*) from public.profiles where deleted_at is null),
    'onboarded_users', (select count(*) from public.profiles where onboarding_completed),
    'active_users_30d', (select count(distinct user_id) from public.activity_interactions where created_at > now() - interval '30 days'),
    'returning_users_30d', (select count(*) from (select user_id from public.activity_interactions where created_at > now() - interval '30 days' group by user_id having count(distinct date(created_at)) >= 2) t),
    'reco_accepted', (select count(*) from public.recommendation_logs where accepted = true),
    'reco_rejected', (select count(*) from public.recommendation_logs where accepted = false),
    'top_saved', coalesce((select jsonb_agg(x) from (select a.title, count(*) as total from public.saved_activities s join public.activities a on a.id = s.activity_id group by a.title order by total desc limit 5) x), '[]'::jsonb),
    'top_completed', coalesce((select jsonb_agg(x) from (select title, count(*) as total from public.completed_experiences group by title order by total desc limit 5) x), '[]'::jsonb),
    'top_categories', coalesce((select jsonb_agg(x) from (select a.group_key, count(*) as total from public.activity_interactions i join public.activities a on a.id = i.activity_id group by a.group_key order by total desc limit 7) x), '[]'::jsonb),
    'users_by_city', coalesce((select jsonb_agg(x) from (select coalesce(city,'—') as city, count(*) as total from public.profiles group by city order by total desc limit 10) x), '[]'::jsonb)
  ) into result;
  return result;
end; $$;

revoke execute on function public.admin_list_users() from anon;
revoke execute on function public.admin_set_user_active(uuid, boolean) from anon;
revoke execute on function public.admin_metrics() from anon;

insert into public.recommendation_weights (key, label, weight) values
  ('interest','Compatibilidade com interesses',25),
  ('time','Compatibilidade temporal',25),
  ('distance','Distância',15),
  ('budget','Orçamento',10),
  ('daypart','Adequação ao dia e horário',10),
  ('history','Preferências históricas',10),
  ('novelty','Diversidade e novidade',5)
on conflict (key) do nothing;

insert into public.data_sources (id, name, kind, notes) values
  ('00000000-0000-0000-0000-00000000d001','Demonstração RULIS — lugares públicos de Florianópolis','demo',
   'Lugares públicos conhecidos cadastrados para demonstração. Preços são faixas estimadas e horários não foram verificados.')
on conflict (id) do nothing;
