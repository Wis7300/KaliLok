create table groups(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique not null default substr(md5(random()::text || clock_timestamp()::text),1,8),
  ref_lat double precision, ref_lng double precision,
  created_at timestamptz default now());
create table members(
  user_id uuid primary key references auth.users on delete cascade,
  group_id uuid not null references groups on delete cascade,
  pseudo text not null, phone text not null);
create table friends(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null, phone text not null, created_at timestamptz default now());
create table locations(
  user_id uuid primary key references auth.users on delete cascade,
  group_id uuid not null references groups on delete cascade,
  lat double precision not null, lng double precision not null, accuracy real,
  updated_at timestamptz not null default now());

create function my_group() returns uuid language sql stable security definer set search_path=public
as $$ select group_id from members where user_id = auth.uid() $$;

alter table groups enable row level security;
alter table members enable row level security;
alter table friends enable row level security;
alter table locations enable row level security;

revoke update on groups from authenticated;
grant update(ref_lat, ref_lng) on groups to authenticated;

create policy g_sel on groups for select using (id = my_group());
create policy g_upd on groups for update using (id = my_group()) with check (id = my_group());
create policy m_sel on members for select using (group_id = my_group());
create policy m_upd on members for update using (user_id = auth.uid()) with check (user_id = auth.uid() and group_id = my_group());
create policy m_del on members for delete using (user_id = auth.uid());
create policy f_all on friends for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy l_sel on locations for select using (group_id = my_group());
create policy l_ins on locations for insert with check (user_id = auth.uid() and group_id = my_group());
create policy l_upd on locations for update using (user_id = auth.uid()) with check (user_id = auth.uid() and group_id = my_group());
create policy l_del on locations for delete using (user_id = auth.uid());

create function create_group(p_name text, p_pseudo text, p_phone text) returns uuid
language plpgsql security definer set search_path=public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  insert into groups(name) values (p_name) returning id into gid;
  insert into members(user_id, group_id, pseudo, phone) values (auth.uid(), gid, p_pseudo, p_phone);
  return gid;
end $$;

create function join_group(p_code text, p_pseudo text, p_phone text) returns uuid
language plpgsql security definer set search_path=public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  select id into gid from groups where code = lower(trim(p_code));
  if gid is null then raise exception 'Code de groupe invalide'; end if;
  insert into members(user_id, group_id, pseudo, phone) values (auth.uid(), gid, p_pseudo, p_phone);
  return gid;
end $$;

revoke all on function create_group, join_group from public, anon;
grant execute on function create_group, join_group to authenticated;

alter publication supabase_realtime add table locations, groups;
