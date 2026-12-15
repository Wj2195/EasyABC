-- Apply after online.sql. Existing rooms remain cooperative.
alter table updraft.rooms add column battle boolean not null default false;
alter table updraft.members
 add column vitality int not null default 100,
 add column caps int[] not null default array[100,100,100],
 add column kos int not null default 0,
 add column outs int not null default 0,
 add column revive_at timestamptz,
 add column safe_until timestamptz,
 add column struck_by text,
 add column next_attack timestamptz,
 add column receipt jsonb;

create or replace function updraft.request(op text, body jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); s uuid:=(auth.jwt()->>'session_id')::uuid;
 pid text; proof text; tries int; ver text; output jsonb; roomcode text; h int; i int; amount int;
 rival updraft.members%rowtype; reply jsonb:='{}'; q jsonb; tick timestamptz; power numeric; distance_sq numeric;
 item int; boost boolean; price int; wallet int; val numeric; balance int; receipt_data jsonb; attack text;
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
       insert into updraft.rooms(code,battle) values(roomcode,coalesce(body->>'mode'='battle',false)) on conflict do nothing;
       exit when found;
     end loop;
   else roomcode:=upper(body->>'code');end if;
   select * into world from updraft.rooms where code=roomcode for update;
   if not found or (op='join' and not exists(select from updraft.members where code=roomcode))
    then return '{"error":"Room not found. Check its code."}';end if;
   if world.battle and coalesce(body->>'client','')<>'17' then return '{"error":"Reload Updraft to join this Battle room."}';end if;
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
   update updraft.members set entered=true,safe_until=case when world.battle and not entered
     then clock_timestamp()+interval '3 seconds' else safe_until end where sid=s;
   if world.wave_start is null then world.wave_start:=now(); update updraft.rooms set wave_start=world.wave_start where code=roomcode;end if;
 end if;
 tick:=clock_timestamp();
 if jsonb_typeof(body->'pose')='array' and octet_length((body->'pose')::text)<1500 then
   q:=body->'pose';
   if world.battle and (jsonb_array_length(q) not in (19,27) or exists(
     select 1 from jsonb_array_elements(q) e where jsonb_typeof(e)<>'number' or length(e::text)>16)
     or q->>15<>'0' or q->>16<>'0' or q->>17<>'0') then q:=null;end if;
 end if;
 -- Respawn only on the defeated player's next sync. Discard the old pose until their new spawn arrives.
 if world.battle and selfrow.revive_at<=tick then
   update updraft.members set vitality=caps[1],revive_at=null,safe_until=tick+interval '3 seconds',pose=null,seen=tick
    where sid=s returning * into selfrow;
   q:=null;
 end if;
 update updraft.members set seen=tick,pose=case when q is not null and vitality>0
    and (not world.battle or pose is null or (pose->>0)::numeric<(q->>0)::numeric) then q else pose end
    where sid=s returning * into selfrow;

 if op='potion' then
   if not selfrow.entered then return '{"error":"Enter the room first."}';end if;
   -- Replaying a lost response with the same token never charges twice.
   if body->>'token'=selfrow.receipt->>'token' then
      reply:=jsonb_build_object('purchase',selfrow.receipt);
   else
     item:=case body->>'stat' when 'hp' then 1 when 'xp' then 2 when 'stamina' then 3 end;
     boost:=body->>'kind'='boost';
     if item is null or coalesce(body->>'kind','') not in ('boost','restore')
       or coalesce(body->>'token','') !~ '^[a-z0-9-]{12,48}$'
       or jsonb_typeof(body->'value') is distinct from 'number' then return '{"error":"Invalid potion."}';end if;
     if selfrow.vitality=0 then return '{"error":"Wait until you respawn."}';end if;
     price:=case when boost then 25 when item=1 then 10 when item=2 then 8 else 6 end;
     val:=case when item=1 and world.battle then selfrow.vitality else (body->>'value')::numeric end;
     if val<0 or (not boost and val>=selfrow.caps[item]) then return '{"error":"Gauge already full."}';end if;
     if boost and selfrow.caps[item]>=150 then return '{"error":"Room maximum reached."}';end if;
     select (save->>'cash')::int into wallet from updraft.players where player=pid and rev=(body->>'rev')::int for update;
     if not found then return '{"error":"Newer save detected. Reload to sync your wallet."}';end if;
     if wallet is null or wallet<price then return '{"error":"Not enough cash."}';end if;
     balance:=wallet-price;
     update updraft.players set save=jsonb_set(save,'{cash}',to_jsonb(balance)),rev=rev+1,updated=tick where player=pid
        returning jsonb_build_object('token',body->>'token','rev',rev,'cash',balance) into receipt_data;
     if boost then selfrow.caps[item]:=selfrow.caps[item]+25;end if;
     if item=1 and world.battle then selfrow.vitality:=least(selfrow.caps[1],selfrow.vitality+case when boost then 25 else 50 end);end if;
     update updraft.members set caps=selfrow.caps,vitality=selfrow.vitality,receipt=receipt_data where sid=s;
     reply:=jsonb_build_object('purchase',receipt_data);
   end if;
 end if;
 if world.battle then
   -- The room row is locked. Only a live member can score against another active member of this room.
   if op='strike' and selfrow.entered and selfrow.vitality>0 and q is not null
      and (selfrow.next_attack is null or selfrow.next_attack<=tick)
      and selfrow.pose->>12='0' and body->>'kind' in ('air','uppercut','jab') then
     select * into rival from updraft.members where code=roomcode and sid<>s and entered
        and peer::text=body->>'target' and vitality>0 and pose is not null and seen>tick-interval '5 seconds';
     if found then
       attack:=body->>'kind';
       power:=least(1,greatest(0,(body->>'strength')::numeric));
       select sum(((selfrow.pose->>j)::numeric-(rival.pose->>j)::numeric)^2) into distance_sq from generate_series(1,3) j;
       if distance_sq <= (case attack when 'jab' then 5.6 when 'uppercut' then 7.5 else 105+35*power end)^2 then
         amount:=case attack when 'jab' then 11 when 'uppercut' then 27 else
           round((array[16,18,15,14])[selfrow.hero+1]+(array[28,25,30,32])[selfrow.hero+1]*power)::int end;
         if rival.safe_until>tick or (rival.pose->>12='1' and rival.seen>tick-interval '2 seconds') then amount:=0;end if;
         update updraft.members set next_attack=tick+interval '1 second'*(case attack when 'jab' then 0.19
           when 'uppercut' then 0.68 else 0.24+0.38*power end)::double precision,
           kos=kos+case when amount>=rival.vitality then 1 else 0 end where sid=s;
         if amount>0 then
           update updraft.members set vitality=greatest(vitality-amount,0),struck_by=pid,
             outs=outs+case when vitality<=amount then 1 else 0 end,
             revive_at=case when vitality<=amount then tick+interval '4 seconds' end where sid=rival.sid;
         end if;
         reply:=jsonb_build_object('hit',least(amount,rival.vitality),'ko',amount>=rival.vitality);
       end if;
     end if;
   end if;
 else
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
 end if;
 return reply||jsonb_build_object('mode',case when world.battle then 'battle' else 'coop' end,'code',roomcode,'peer',selfrow.peer,'wave',world.wave,'hp',world.hp,
   'age',extract(epoch from now()-world.wave_start),'stamp',extract(epoch from clock_timestamp()),
   'members',(select jsonb_agg(jsonb_build_object('id',m.player,'hero',m.hero,'peer',m.peer,'playing',m.entered,'pose',m.pose,'wins',m.wins,
    'caps',m.caps,'hp',m.vitality,'kos',m.kos,'outs',m.outs,'by',m.struck_by,
    'respawn',greatest(0,extract(epoch from m.revive_at-tick)), 'safe',greatest(0,extract(epoch from m.safe_until-tick))) order by m.hero)
    from updraft.members m where m.code=roomcode and m.seen>cutoff));
end $$;
