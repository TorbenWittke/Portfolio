-- Freunde und Tauschanfragen. Die Tabellen liegen in einem Schema, das von aussen nicht erreichbar ist;
-- die App darf nur die kb_-Funktionen aufrufen. Jede prueft zuerst das Geheimnis des Handys.
create schema kartenbuch;
revoke all on schema kartenbuch from public;

create table kartenbuch.players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  secret bytea not null unique, -- nur der Pruefwert, nie das Geheimnis selbst
  cards jsonb not null default '{}', -- Karten-ID -> { Ausfuehrung: Anzahl }
  wishes jsonb not null default '[]',
  synced_at timestamptz,
  created_at timestamptz not null default now()
);
create index on kartenbuch.players (created_at);

create table kartenbuch.friends (
  a uuid not null references kartenbuch.players on delete cascade,
  b uuid not null references kartenbuch.players on delete cascade,
  asked_by uuid not null,
  ok boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (a, b), check (a < b)
);
create index on kartenbuch.friends (b);

create table kartenbuch.trades (
  id uuid primary key default gen_random_uuid(),
  from_p uuid references kartenbuch.players on delete set null,
  to_p uuid references kartenbuch.players on delete set null,
  from_name text not null,
  to_name text not null,
  give jsonb not null, -- [[Karten-ID, Ausfuehrung, Anzahl]], aus Sicht von from_p
  get jsonb not null,
  state text not null default 'offen' check (state in ('offen', 'ja', 'nein', 'zurueck')),
  from_booked boolean not null default false, -- im Buch auf dem Handy eingetragen
  to_booked boolean not null default false,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index on kartenbuch.trades (from_p);
create index on kartenbuch.trades (to_p);

alter table kartenbuch.players enable row level security;
alter table kartenbuch.friends enable row level security;
alter table kartenbuch.trades enable row level security;

create function kartenbuch.who(secret text) returns uuid language plpgsql set search_path = '' as $$
declare me uuid;
begin
  select p.id into me from kartenbuch.players p where p.secret = sha256(convert_to($1, 'UTF8'));
  if me is null then raise exception 'Dein Freunde-Konto gibt es nicht mehr.' using errcode = 'KB404'; end if;
  return me;
end $$;

create function kartenbuch.tidy(name text) returns text language plpgsql immutable set search_path = '' as $$
declare t text := btrim(regexp_replace(coalesce($1, ''), '[[:cntrl:][:space:]]+', ' ', 'g'));
begin
  if char_length(t) not between 2 and 20 then raise exception 'Der Spitzname braucht 2 bis 20 Zeichen.'; end if;
  return t;
end $$;

create function kartenbuch.are_friends(x uuid, y uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from kartenbuch.friends f where f.a = least(x, y) and f.b = greatest(x, y) and f.ok);
$$;

-- Alles, was die App eines Sammlers wissen muss, aus seiner Sicht
create function kartenbuch.state(me uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'code', p.code,
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name,
        'state', case when f.ok then 'ja' when f.asked_by = me then 'raus' else 'rein' end,
        'at', case when f.ok then o.synced_at end,
        'cards', case when f.ok then (select count(*) from jsonb_object_keys(o.cards)) end) order by lower(o.name), o.id)
      from kartenbuch.friends f join kartenbuch.players o on o.id = case when f.a = me then f.b else f.a end
      where me in (f.a, f.b)), '[]'),
    'trades', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'mine', t.from_p = me,
        'friend', case when t.from_p = me then t.to_p else t.from_p end,
        'name', case when t.from_p = me then t.to_name else t.from_name end,
        'give', case when t.from_p = me then t.give else t.get end,
        'get', case when t.from_p = me then t.get else t.give end,
        'state', t.state, 'at', t.created_at, 'decided', t.decided_at,
        'booked', case when t.from_p = me then t.from_booked else t.to_booked end) order by t.created_at desc)
      from (
        select * from kartenbuch.trades where from_p = me and (state = 'offen' or (state = 'ja' and not from_booked))
        union select * from kartenbuch.trades where to_p = me and (state = 'offen' or (state = 'ja' and not to_booked))
        union (select * from kartenbuch.trades where me in (from_p, to_p) order by created_at desc limit 20)
      ) t), '[]'))
  from kartenbuch.players p where p.id = me;
$$;

create function kartenbuch.check_items(items jsonb) returns void language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) > 60 then raise exception 'Zu viele Karten in einer Anfrage.'; end if;
  if exists (select 1 from jsonb_array_elements(items) x where jsonb_typeof(x) <> 'array' or jsonb_array_length(x) <> 3
      or coalesce(x->>0, '') !~ '^[A-Za-z0-9.!?%_-]{1,60}$' or coalesce(x->>1, '') not in ('1', '2', '4', '8') or coalesce(x->>2, '') !~ '^[1-9][0-9]?$')
    or (select count(*) <> count(distinct (x->>0, x->>1)) from jsonb_array_elements(items) x)
  then raise exception 'Die Anfrage ist fehlerhaft.'; end if;
end $$;

create function kartenbuch.has(cards jsonb, items jsonb) returns boolean language sql immutable set search_path = '' as $$
  select not exists (select 1 from jsonb_array_elements(items) x where coalesce((cards->(x->>0)->>(x->>1))::int, 0) < (x->>2)::int);
$$;

create function kartenbuch.move(cards jsonb, items jsonb, sign int) returns jsonb language plpgsql immutable set search_path = '' as $$
declare x jsonb; one jsonb; n int;
begin
  for x in select * from jsonb_array_elements(items) loop
    one := coalesce(cards->(x->>0), '{}');
    n := coalesce((one->>(x->>1))::int, 0) + sign * (x->>2)::int;
    one := case when n > 0 then one || jsonb_build_object(x->>1, n) else one - (x->>1) end;
    cards := case when one = '{}' then cards - (x->>0) else cards || jsonb_build_object(x->>0, one) end;
  end loop;
  return cards;
end $$;

create function public.kb_join(name text, secret text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  nick text := kartenbuch.tidy($1); raw bytea; c text; me uuid;
begin
  if coalesce($2, '') !~ '^[A-Za-z0-9_-]{43}$' then raise exception 'Die App ist veraltet. Bitte lade sie neu.'; end if;
  -- Bremse gegen massenhaft angelegte Konten
  if (select count(*) from kartenbuch.players p where p.created_at > now() - interval '1 hour') >= 200 then
    raise exception 'Gerade melden sich zu viele an. Versuche es in einer Stunde noch einmal.';
  end if;
  loop
    raw := uuid_send(gen_random_uuid()); c := '';
    for i in 0..5 loop c := c || substr(letters, 1 + get_byte(raw, i) % 31, 1); end loop;
    for i in 9..10 loop c := c || substr(letters, 1 + get_byte(raw, i) % 31, 1); end loop;
    insert into kartenbuch.players (name, code, secret) values (nick, c, sha256(convert_to($2, 'UTF8'))) on conflict (code) do nothing returning id into me;
    exit when me is not null;
  end loop;
  return kartenbuch.state(me);
end $$;

-- booked: Tausche, die das Handy eingetragen hat. Solange noch einer fehlt, ist die Kartenliste des Handys veraltet und wird nicht uebernommen.
create function public.kb_sync(secret text, booked uuid[] default '{}', cards jsonb default null, wishes jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := kartenbuch.who($1); kept boolean := false;
begin
  perform 1 from kartenbuch.players p where p.id = me for update;
  update kartenbuch.trades t set from_booked = true where t.from_p = me and t.state = 'ja' and t.id = any($2) and not t.from_booked;
  update kartenbuch.trades t set to_booked = true where t.to_p = me and t.state = 'ja' and t.id = any($2) and not t.to_booked;
  if $3 is not null and not exists (select 1 from kartenbuch.trades t where t.state = 'ja' and ((t.from_p = me and not t.from_booked) or (t.to_p = me and not t.to_booked))) then
    if length($3::text) > 1500000 or length($4::text) > 300000 then raise exception 'Die Sammlung ist zu groß zum Teilen.'; end if;
    if jsonb_typeof($3) <> 'object' or jsonb_typeof($4) is distinct from 'array'
      or exists (select 1 from jsonb_each($3) c where jsonb_typeof(c.value) <> 'object')
      or exists (select 1 from jsonb_each($3) c, jsonb_each_text(case jsonb_typeof(c.value) when 'object' then c.value else '{}' end) v
        where v.key not in ('1', '2', '4', '8') or coalesce(v.value, '') !~ '^[1-9][0-9]{0,4}$')
    then raise exception 'Die Kartenliste ist fehlerhaft.'; end if;
    update kartenbuch.players p set cards = $3, wishes = $4, synced_at = now() where p.id = me;
    kept := true;
  end if;
  return kartenbuch.state(me) || jsonb_build_object('kept', kept);
end $$;

create function public.kb_rename(secret text, name text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := kartenbuch.who($1);
begin
  update kartenbuch.players p set name = kartenbuch.tidy($2) where p.id = me;
  return kartenbuch.state(me);
end $$;

create function public.kb_leave(secret text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := kartenbuch.who($1);
begin
  -- Angenommene Tausche bleiben, bis auch die andere Seite sie eingetragen hat
  delete from kartenbuch.trades t where me in (t.from_p, t.to_p)
    and not (t.state = 'ja' and case when t.from_p = me then t.to_p is not null and not t.to_booked else t.from_p is not null and not t.from_booked end);
  delete from kartenbuch.players p where p.id = me;
end $$;

create function public.kb_friend_add(secret text, code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := kartenbuch.who($1); you uuid; f kartenbuch.friends;
begin
  select p.id into you from kartenbuch.players p where p.code = upper(regexp_replace(coalesce($2, ''), '[^A-Za-z0-9]', '', 'g'));
  if you is null then raise exception 'Diesen Freundescode gibt es nicht. Prüfe die Zeichen noch einmal.'; end if;
  if you = me then raise exception 'Das ist dein eigener Code. Gib den Code von deinem Freund ein.'; end if;
  if (select count(*) from kartenbuch.friends x where me in (x.a, x.b)) >= 200
    or (select count(*) from kartenbuch.friends x where x.asked_by = me and not x.ok) >= 30 then raise exception 'Du hast zu viele offene Freundschaftsanfragen.'; end if;
  insert into kartenbuch.friends (a, b, asked_by) values (least(me, you), greatest(me, you), me) on conflict do nothing;
  -- Hat die andere Seite schon gefragt, seid ihr damit Freunde
  update kartenbuch.friends x set ok = true where x.a = least(me, you) and x.b = greatest(me, you) and x.asked_by = you;
  return kartenbuch.state(me);
end $$;

-- yes = false lehnt ab, zieht zurueck oder beendet die Freundschaft
create function public.kb_friend_answer(secret text, friend uuid, yes boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := kartenbuch.who($1);
begin
  if $3 then
    update kartenbuch.friends f set ok = true where f.a = least(me, $2) and f.b = greatest(me, $2) and f.asked_by = $2;
    if not found then raise exception 'Diese Anfrage gibt es nicht mehr.'; end if;
  else
    delete from kartenbuch.friends f where f.a = least(me, $2) and f.b = greatest(me, $2);
    delete from kartenbuch.trades t where t.state = 'offen' and ((t.from_p = me and t.to_p = $2) or (t.from_p = $2 and t.to_p = me));
  end if;
  return kartenbuch.state(me);
end $$;

create function public.kb_friend_cards(secret text, friend uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := kartenbuch.who($1);
begin
  if not kartenbuch.are_friends(me, $2) then raise exception 'Ihr seid nicht befreundet.'; end if;
  return (select jsonb_build_object('id', p.id, 'name', p.name, 'cards', p.cards, 'wishes', p.wishes, 'at', p.synced_at) from kartenbuch.players p where p.id = $2);
end $$;

create function public.kb_trade_ask(secret text, friend uuid, give jsonb, get jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := kartenbuch.who($1);
begin
  if not kartenbuch.are_friends(me, $2) then raise exception 'Ihr seid nicht befreundet.'; end if;
  perform kartenbuch.check_items($3);
  perform kartenbuch.check_items($4);
  if jsonb_array_length($3) + jsonb_array_length($4) = 0 then raise exception 'Wähle zuerst Karten aus.'; end if;
  if (select count(*) from kartenbuch.trades t where t.from_p = me and t.to_p = $2 and t.state = 'offen') >= 20 then raise exception 'Du hast schon 20 offene Anfragen an diesen Freund.'; end if;
  if not kartenbuch.has((select p.cards from kartenbuch.players p where p.id = me), $3) or not kartenbuch.has((select p.cards from kartenbuch.players p where p.id = $2), $4) then
    raise exception 'Eine der Karten ist nicht mehr da. Lade die Karten neu.';
  end if;
  insert into kartenbuch.trades (from_p, to_p, from_name, to_name, give, get)
    select me, $2, x.name, y.name, $3, $4 from kartenbuch.players x, kartenbuch.players y where x.id = me and y.id = $2;
  return kartenbuch.state(me);
end $$;

-- Der Empfaenger nimmt an oder lehnt ab, der Absender kann nur zurueckziehen
create function public.kb_trade_answer(secret text, trade uuid, yes boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := kartenbuch.who($1); t kartenbuch.trades;
begin
  select * into t from kartenbuch.trades x where x.id = $2 and me in (x.from_p, x.to_p);
  -- Erst beide Sammler sperren, in fester Reihenfolge, dann den Tausch. So kann keine Karte zweimal weggehen.
  perform 1 from kartenbuch.players p where p.id in (t.from_p, t.to_p) order by p.id for update;
  select * into t from kartenbuch.trades x where x.id = $2 and me in (x.from_p, x.to_p) and x.state = 'offen' for update;
  if not found then raise exception 'Diese Anfrage ist nicht mehr offen.'; end if;
  if $3 then
    if t.from_p = me then raise exception 'Deine eigene Anfrage kannst du nicht annehmen.'; end if;
    if t.from_p is null or not kartenbuch.are_friends(t.from_p, t.to_p) then raise exception 'Ihr seid nicht mehr befreundet.'; end if;
    if not kartenbuch.has((select p.cards from kartenbuch.players p where p.id = t.from_p), t.give) then raise exception '% hat eine der Karten nicht mehr.', t.from_name; end if;
    if not kartenbuch.has((select p.cards from kartenbuch.players p where p.id = t.to_p), t.get) then raise exception 'Du hast eine der Karten nicht mehr.'; end if;
    update kartenbuch.players p set cards = kartenbuch.move(kartenbuch.move(p.cards, t.give, -1), t.get, 1) where p.id = t.from_p;
    update kartenbuch.players p set cards = kartenbuch.move(kartenbuch.move(p.cards, t.get, -1), t.give, 1) where p.id = t.to_p;
  end if;
  update kartenbuch.trades x set state = case when $3 then 'ja' when t.from_p = me then 'zurueck' else 'nein' end, decided_at = now() where x.id = t.id;
  return kartenbuch.state(me);
end $$;

revoke all on all tables in schema kartenbuch from public, anon, authenticated;
revoke all on all functions in schema kartenbuch from public, anon, authenticated;
revoke all on function public.kb_join, public.kb_sync, public.kb_rename, public.kb_leave, public.kb_friend_add, public.kb_friend_answer, public.kb_friend_cards, public.kb_trade_ask, public.kb_trade_answer from public, authenticated;
grant execute on function public.kb_join, public.kb_sync, public.kb_rename, public.kb_leave, public.kb_friend_add, public.kb_friend_answer, public.kb_friend_cards, public.kb_trade_ask, public.kb_trade_answer to anon;
