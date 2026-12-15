-- Updraft player accounts and private co-op. Run once as a Supabase migration.
-- Private tables are accessible only through the narrowly scoped functions below.
create schema updraft;
revoke all on schema updraft from public,anon,authenticated;
grant usage on schema updraft to authenticated;
create table updraft.players(
 player text primary key check(player ~ '^[a-z0-9_]{3,16}$'),
 verifier text not null, save jsonb, rev integer not null default 0, updated timestamptz not null default now()
);
create table updraft.devices(
 sid uuid primary key references auth.sessions(id) on delete cascade,
 device uuid not null, player text references updraft.players on delete cascade,
 attempts int not null default 0, since timestamptz default now()
);
create index on updraft.devices(player);
create table updraft.rooms(
 code text primary key, created timestamptz default now(), wave int default 1,
 wave_start timestamptz, hp int[] not null default array[240,240,240]
);
create table updraft.members(
 player text primary key references updraft.players on delete cascade,
 sid uuid unique references updraft.devices on delete cascade, code text references updraft.rooms on delete cascade not null,
 hero int not null check(hero between 0 and 3), peer uuid unique not null default gen_random_uuid(),
 entered boolean not null default false, seen timestamptz default now(), pose jsonb,
 wins int not null default 0, last_hit timestamptz, unique(code,hero)
);
alter table updraft.players enable row level security;
alter table updraft.devices enable row level security;
alter table updraft.rooms enable row level security;
alter table updraft.members enable row level security;
revoke all on all tables in schema updraft from public,anon,authenticated;

-- Each member may send on their own topic and read only current teammates' topics.
create function updraft.listen(topic text, sending boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select from updraft.members m join updraft.devices d on d.sid=m.sid
  join updraft.members dest on dest.code=m.code
  where d.device=auth.uid() and d.sid=(auth.jwt()->>'session_id')::uuid
   and m.seen>now()-interval '55 seconds' and dest.seen>now()-interval '55 seconds'
   and topic='updraft16-'||dest.peer::text and (not sending or dest.sid=m.sid))
$$;
revoke all on function updraft.listen(text,boolean) from public, anon;
grant execute on function updraft.listen(text,boolean) to authenticated;
create policy "Updraft squad receive" on realtime.messages for select to authenticated
 using (extension='broadcast' and (select updraft.listen(realtime.topic(),false)));
create policy "Updraft squad send" on realtime.messages for insert to authenticated
 with check (extension='broadcast' and (select updraft.listen(realtime.topic(),true)));

create function updraft.request(op text, body jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); s uuid:=(auth.jwt()->>'session_id')::uuid;
 pid text; proof text; tries int; ver text; output jsonb; roomcode text; h int; i int; amount int;
 selfrow updraft.members%rowtype; world updraft.rooms%rowtype; cutoff timestamptz:=now()-interval '55 seconds';
begin
 if u is null or s is null or not exists(select from auth.sessions where id=s and user_id=u)
 then return '{"error":"Sign in again."}'; end if;
 if op in ('login','register') then
   pid:=lower(trim(body->>'id')); proof:=body->>'proof';
   if pid is null or pid !~ '^[a-z0-9_]{3,16}$' or proof is null or proof !~ '^[0-9a-f]{64}$'
   then return '{"error":"Check your player ID and password."}'; end if;
   insert into updraft.devices as d(sid,device,attempts) values(s,u,1)
    on conflict(sid) do update set attempts=case when d.since<now()-interval '1 minute' then 1 else d.attempts+1 end,
      since=case when d.since<now()-interval '1 minute' then now() else d.since end returning attempts into tries;
   if tries>7 then return '{"error":"Too many attempts. Try again in a minute."}'; end if;
   if exists(select from updraft.devices where sid=s and player is not null and player<>pid)
     then return '{"error":"Sign out before changing players."}'; end if;
   if op='register' then
     insert into updraft.players(player,verifier) values(pid,extensions.crypt(proof,extensions.gen_salt('bf',10))) on conflict do nothing;
     if not found then return '{"error":"That ID is taken. Sign in or choose another."}'; end if;
   else
     select verifier into ver from updraft.players where player=pid;
     if ver is null or extensions.crypt(proof,ver)<>ver then return '{"error":"Incorrect ID or password."}'; end if;
   end if;
   update updraft.devices set player=pid,attempts=0 where sid=s and device=u;
 end if;
 select player into pid from updraft.devices where sid=s and device=u;
 if pid is null then return '{"error":"Sign in again."}'; end if;
 if op in ('me','login','register') then
   return (select jsonb_build_object('id',player,'rev',rev,'save',save) from updraft.players where player=pid);
 elsif op='logout' then
   delete from updraft.devices where sid=s;
   return '{"ok":true}';
 elsif op='save' then
   if coalesce(body#>>'{save,version}','')<>'1' or octet_length(body::text)>65536 then return '{"error":"Invalid save."}'; end if;
   update updraft.players set save=body->'save', rev=rev+1,updated=now()
     where player=pid and rev=(body->>'rev')::int returning jsonb_build_object('rev',rev) into output;
   return coalesce(output,'{"conflict":true}'::jsonb);
 elsif op='leave' then
   delete from updraft.members where sid=s and peer::text=body->>'peer';
   return '{"ok":true}';
 end if;
 if op in ('create','join') then
   delete from updraft.members where seen<cutoff;
   delete from updraft.rooms r where r.created<cutoff and not exists(select from updraft.members m where m.code=r.code);
   if exists(select from updraft.members where player=pid and sid<>s)
    then return '{"error":"Already in a room on another device. Leave it or wait 55 seconds."}';end if;
   if op='create' then
     loop
       roomcode:=upper(substr(encode(extensions.gen_random_bytes(8),'hex'),1,8));
       insert into updraft.rooms(code) values(roomcode) on conflict do nothing;
       exit when found;
     end loop;
   else roomcode:=upper(body->>'code');end if;
   select * into world from updraft.rooms where code=roomcode for update;
   if not found or (op='join' and not exists(select from updraft.members where code=roomcode))
    then return '{"error":"Room not found. Check its code."}';end if;
   delete from updraft.members where sid=s;
   select slot into h from generate_series(0,3) slot where not exists(select from updraft.members m where m.code=roomcode and m.hero=slot) order by slot limit 1;
   if h is null then return '{"error":"Room full. All four heroes are taken."}';end if;
   insert into updraft.members(sid,player,code,hero) values(s,pid,roomcode,h);
 else
   select code into roomcode from updraft.members where sid=s and peer::text=body->>'peer' and seen>cutoff;
   if not found then return '{"gone":true}';end if;
   select * into world from updraft.rooms where code=roomcode for update;
   delete from updraft.members where code=roomcode and seen<cutoff;
 end if;
 select * into selfrow from updraft.members where sid=s and code=roomcode;
 if not found then return '{"gone":true}';end if;
 if op='pick' and not selfrow.entered then
   h:=(body->>'hero')::int;
   if h is null or h not between 0 and 3 or exists(select from updraft.members where code=roomcode and hero=h and sid<>s)
   then return '{"error":"Hero already taken. Pick an open slot."}';end if;
   update updraft.members set hero=h where sid=s;
 elsif op='enter' then
   update updraft.members set entered=true where sid=s;
   if world.wave_start is null then world.wave_start:=now(); update updraft.rooms set wave_start=world.wave_start where code=roomcode;end if;
 end if;
 update updraft.members set seen=now(),pose=case when jsonb_typeof(body->'pose')='array' and octet_length((body->'pose')::text)<1500 then body->'pose' else pose end where sid=s;
 -- The room serializes hits and decides when a wave ends, including for late joiners.
 if op='hit' and selfrow.entered and world.wave_start<=now() and (body->>'wave')::int=world.wave
    and (selfrow.last_hit is null or selfrow.last_hit<now()-interval '180 milliseconds') then
   i:=(body->>'target')::int+1;
   amount:=least(170,greatest(0,(body->>'damage')::int));
   if i between 1 and array_length(world.hp,1) and world.hp[i]>0 and amount>0 then
     world.hp[i]:=greatest(0,world.hp[i]-amount);
     update updraft.rooms set hp=world.hp where code=roomcode;
     update updraft.members set last_hit=now() where sid=s;
   end if;
 end if;
 if 0=all(world.hp) or now()>world.wave_start+interval '180 seconds' then
   if 0=all(world.hp) then update updraft.members set wins=wins+1 where code=roomcode and entered;end if;
   update updraft.rooms set wave=wave+1,wave_start=now()+interval '12 seconds',
     hp=case when wave%2=1 then array[520] else array[240,240,240] end where code=roomcode returning * into world;
 end if;
 return jsonb_build_object('code',roomcode,'peer',selfrow.peer,'wave',world.wave,'hp',world.hp,
   'age',extract(epoch from now()-world.wave_start),'stamp',extract(epoch from clock_timestamp()),
   'members',(select jsonb_agg(jsonb_build_object('id',m.player,'hero',m.hero,'peer',m.peer,'playing',m.entered,'pose',m.pose,'wins',m.wins) order by m.hero)
    from updraft.members m where m.code=roomcode and m.seen>cutoff));
end $$;
revoke all on function updraft.request(text,jsonb) from public,anon;
grant execute on function updraft.request(text,jsonb) to authenticated;
create function public.updraft_v1(op text, body jsonb default '{}'::jsonb)
 returns jsonb language sql security invoker set search_path='' as $$select updraft.request(op,body)$$;
revoke all on function public.updraft_v1(text,jsonb) from public,anon;
grant execute on function public.updraft_v1(text,jsonb) to authenticated;
notify pgrst,'reload schema';
