-- ⚠️ Remplace l'ancien schéma : efface les anciennes données (groupes, amis, positions de test).
-- Les comptes (Authentication > Users) sont conservés.
drop table if exists locations, friends, members, groups cascade;
drop function if exists my_group();
drop function if exists create_group(text, text, text);
drop function if exists join_group(text, text, text);
drop function if exists is_member(uuid) cascade;
drop function if exists create_group(text, text) cascade;
drop function if exists join_group(text, text) cascade;
drop function if exists leave_group(uuid) cascade;

create table groups(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique not null default substr(md5(random()::text || clock_timestamp()::text),1,8),
  ref_lat double precision, ref_lng double precision,
  created_at timestamptz default now());
create table members(
  user_id uuid not null references auth.users on delete cascade,
  group_id uuid not null references groups on delete cascade,
  pseudo text not null check (char_length(pseudo) between 1 and 40),
  primary key (user_id, group_id));
create table locations(
  user_id uuid not null references auth.users on delete cascade,
  group_id uuid not null references groups on delete cascade,
  lat double precision not null, lng double precision not null, accuracy real,
  updated_at timestamptz not null default now(),
  primary key (user_id, group_id));

create function is_member(gid uuid) returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from members where user_id = auth.uid() and group_id = gid) $$;

alter table groups enable row level security;
alter table members enable row level security;
alter table locations enable row level security;

create policy g_sel on groups for select using (is_member(id));
create policy g_upd on groups for update using (is_member(id)) with check (is_member(id));
create policy m_sel on members for select using (is_member(group_id));
create policy l_sel on locations for select using (is_member(group_id));
create policy l_ins on locations for insert with check (user_id = auth.uid() and is_member(group_id));
create policy l_upd on locations for update using (user_id = auth.uid()) with check (user_id = auth.uid() and is_member(group_id));
create policy l_del on locations for delete using (user_id = auth.uid());

create function create_group(p_name text, p_pseudo text) returns uuid
language plpgsql security definer set search_path=public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  insert into groups(name) values (left(p_name, 60)) returning id into gid;
  insert into members(user_id, group_id, pseudo) values (auth.uid(), gid, p_pseudo);
  return gid;
end $$;

create function join_group(p_code text, p_pseudo text) returns uuid
language plpgsql security definer set search_path=public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  select id into gid from groups where code = lower(trim(p_code));
  if gid is null then raise exception 'Code de groupe invalide'; end if;
  insert into members(user_id, group_id, pseudo) values (auth.uid(), gid, p_pseudo)
    on conflict (user_id, group_id) do update set pseudo = excluded.pseudo;
  return gid;
end $$;

create function leave_group(p_group uuid) returns void
language plpgsql security definer set search_path=public as $$
begin
  delete from locations where user_id = auth.uid() and group_id = p_group;
  delete from members where user_id = auth.uid() and group_id = p_group;
  if not exists (select 1 from members where group_id = p_group) then
    delete from groups where id = p_group;  -- groupe vide : supprimé
  end if;
end $$;

revoke all on groups, members, locations from authenticated, anon;
grant usage on schema public to authenticated;
grant select on groups, members to authenticated;
grant update (ref_lat, ref_lng) on groups to authenticated;
grant select, insert, update, delete on locations to authenticated;
revoke all on function is_member(uuid), create_group(text,text), join_group(text,text), leave_group(uuid) from public, anon;
grant execute on function is_member(uuid), create_group(text,text), join_group(text,text), leave_group(uuid) to authenticated;

alter publication supabase_realtime add table locations, groups, members;
