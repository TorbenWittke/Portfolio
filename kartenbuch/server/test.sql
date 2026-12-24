-- Prueft die Freunde-Funktionen als normaler App-Nutzer. Endet absichtlich mit "ALLES OK", dadurch bleibt nichts in der Datenbank.
do $test$
declare
  a text := repeat('a', 43); b text := repeat('b', 43); c text := repeat('c', 43);
  sa jsonb; sb jsonb; sc jsonb; r jsonb; ida uuid; idb uuid; t uuid; q text;
  bad text[][];
begin
  set local role anon;
  -- Tabellen und interne Funktionen sind zu
  foreach q in array array['select * from kartenbuch.players', 'select * from kartenbuch.trades', 'select kartenbuch.who(''x'')', 'select kartenbuch.state(null)', 'delete from kartenbuch.friends'] loop
    begin execute q; raise 'OFFEN: %', q using errcode = 'XX999'; exception when insufficient_privilege then null; end;
  end loop;
  sa := kb_join('  Anna  ', a); sb := kb_join('Ben', b); sc := kb_join('Clara', c);
  ida := sa->>'id'; idb := sb->>'id';
  assert sa->>'name' = 'Anna' and sa->>'code' ~ '^[A-HJKMNP-Z2-9]{8}$' and sa->>'code' <> sb->>'code', 'Konto';
  r := kb_sync(a, '{}', '{"x-1":{"4":4},"x-2":{"1":1}}', '["y-1"]'); assert (r->>'kept')::bool, 'Sync a';
  r := kb_sync(b, '{}', '{"x-1":{"4":1},"y-1":{"1":2}}', '[]');
  r := kb_friend_add(a, lower(sb->>'code')); assert r->'friends'->0->>'state' = 'raus' and r->'friends'->0->>'cards' is null, 'angefragt';
  -- Fehler, die kommen muessen
  foreach q in array array[
    format('select kb_friend_cards(%L, %L)', a, idb), format('select kb_trade_ask(%L, %L, ''[["x-1",4,1]]'', ''[]'')', a, idb),
    format('select kb_friend_answer(%L, %L, true)', a, idb), -- eigene Anfrage selbst bestaetigen
    format('select kb_friend_add(%L, %L)', a, sa->>'code'), format('select kb_friend_add(%L, ''ZZZZ'')', a), format('select kb_sync(%L)', repeat('x', 43)),
    format('select kb_join(''A'', %L)', repeat('d', 43)), 'select kb_join(''Otto'', ''kurz'')',
    format('select kb_sync(%L, ''{}'', ''{"x-1":{"4":-1}}'', ''[]'')', a), format('select kb_sync(%L, ''{}'', ''{"x-1":5}'', ''[]'')', a), format('select kb_sync(%L, ''{}'', ''[]'', ''[]'')', a)] loop
    begin execute q; raise 'KEIN FEHLER: %', q using errcode = 'XX999'; exception when raise_exception or sqlstate 'KB404' then null; end;
  end loop;
  r := kb_friend_answer(b, ida, true); assert r->'friends'->0->>'state' = 'ja' and (r->'friends'->0->>'cards')::int = 2, 'Freunde';
  r := kb_friend_cards(b, ida); assert r->'cards'->'x-1'->>'4' = '4' and r->'wishes'->>0 = 'y-1' and not r ? 'code', 'Karten sehen';
  foreach q in array array[format('select kb_friend_cards(%L, %L)', c, ida), format('select kb_trade_ask(%L, %L, ''[]'', ''[["x-1",4,1]]'')', c, ida),
    format('select kb_trade_ask(%L, %L, ''[["x-1",4,5]]'', ''[]'')', a, idb), format('select kb_trade_ask(%L, %L, ''[]'', ''[]'')', a, idb),
    format('select kb_trade_ask(%L, %L, ''[["x-1",4,-1]]'', ''[]'')', a, idb), format('select kb_trade_ask(%L, %L, ''[["x-1",4,1],["x-1",4,1]]'', ''[]'')', a, idb),
    format('select kb_trade_ask(%L, %L, ''[["<b>",4,1]]'', ''[]'')', a, idb), format('select kb_trade_ask(%L, %L, null, ''[]'')', a, idb)] loop
    begin execute q; raise 'KEIN FEHLER: %', q using errcode = 'XX999'; exception when raise_exception then null; end;
  end loop;
  r := kb_trade_ask(a, idb, '[["x-1",4,1],["x-2",1,1]]', '[["y-1",1,1]]'); t := r->'trades'->0->>'id';
  assert (r->'trades'->0->>'mine')::bool, 'meine Anfrage';
  r := kb_sync(b); assert r->'trades'->0->'get'->0->>0 = 'x-1' and r->'trades'->0->>'name' = 'Anna', 'Sicht der anderen Seite';
  foreach q in array array[format('select kb_trade_answer(%L, %L, true)', a, t), format('select kb_trade_answer(%L, %L, true)', c, t)] loop
    begin execute q; raise 'KEIN FEHLER: %', q using errcode = 'XX999'; exception when raise_exception then null; end;
  end loop;
  r := kb_trade_ask(a, idb, '[["x-2",1,1]]', '[]'); -- dieselbe einzelne Karte ein zweites Mal angeboten
  r := kb_trade_answer(b, t, true); assert (select x->>'state' = 'ja' from jsonb_array_elements(r->'trades') x where x->>'id' = t::text), 'angenommen';
  assert kb_friend_cards(b, ida)->'cards' = '{"x-1":{"4":3},"y-1":{"1":1}}', 'Buch a';
  assert kb_friend_cards(a, idb)->'cards' = '{"x-1":{"4":2},"x-2":{"1":1},"y-1":{"1":1}}', 'Buch b';
  begin perform kb_trade_answer(b, t, true); raise 'doppelt' using errcode = 'XX999'; exception when raise_exception then null; end;
  begin perform kb_trade_answer(b, (select (x->>'id')::uuid from jsonb_array_elements(r->'trades') x where x->>'state' = 'offen'), true); raise 'Karte zweimal' using errcode = 'XX999'; exception when raise_exception then null; end;
  -- Veraltete Liste wird erst nach dem Eintragen uebernommen
  r := kb_sync(a, '{}', '{"x-1":{"4":4},"x-2":{"1":1}}', '[]'); assert not (r->>'kept')::bool, 'veraltet';
  r := kb_sync(a, array[t], '{"x-1":{"4":3},"y-1":{"1":1}}', '[]'); assert (r->>'kept')::bool, 'eingetragen';
  -- Konto loeschen: offene Anfragen weg, der noch nicht eingetragene Tausch bleibt fuer b
  perform kb_leave(a);
  r := kb_sync(b); assert jsonb_array_length(r->'friends') = 0 and jsonb_array_length(r->'trades') = 1 and r->'trades'->0->>'state' = 'ja', 'nach Loeschen';
  begin perform kb_sync(a); raise 'noch da' using errcode = 'XX999'; exception when sqlstate 'KB404' then null; end;
  -- Freundschaft beenden zieht offene Anfragen zurueck
  r := kb_friend_add(c, sb->>'code'); r := kb_friend_add(b, sc->>'code'); assert exists (select 1 from jsonb_array_elements(r->'friends') f where f->>'state' = 'ja'), 'gegenseitig angefragt';
  r := kb_trade_ask(b, (sc->>'id')::uuid, '[["x-1",4,1]]', '[]'); r := kb_friend_answer(c, idb, false); assert jsonb_array_length(r->'trades') = 0 and jsonb_array_length(r->'friends') = 0, 'beendet';
  r := kb_rename(c, 'Cleo'); assert r->>'name' = 'Cleo', 'umbenannt';
  raise exception 'ALLES OK' using errcode = 'KB200';
end $test$;
