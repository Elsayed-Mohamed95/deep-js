-- Prepares the Supabase project that keeps the totals of the game.
-- Before the first run, make your own user in Authentication > Users. Then run all of this in the SQL Editor.
-- Run it again after adding levels. The numbers stay.

create schema if not exists stats;
revoke all on schema stats from public, anon, authenticated;

-- How often each thing happened on each day. Nothing here says who did it.
create table if not exists stats.daily (day date, name text, n bigint not null, primary key (day, name));
-- The only names that can be counted, so nobody can fill the database with other text.
create table if not exists stats.names (name text primary key);
-- The one user who can read the totals.
create table if not exists stats.owner (id uuid primary key);
alter table stats.daily enable row level security;
alter table stats.names enable row level security;
alter table stats.owner enable row level security;

insert into stats.names
select unnest(array['visitor', 'visit', 'player', 'play', 'device:computer', 'device:android', 'device:iphone'])
union all
select kind || ':' || level from unnest(array['start', 'solve', 'answer']) kind, unnest(array[
  'commands', 'arguments', 'variables', 'numbers', 'strings', 'bug-basics', 'try-basics', 'types', 'convert',
  'text', 'round', 'fixit', 'functions', 'return', 'defaults', 'arrows', 'compose', 'bug-functions',
  'try-functions', 'if', 'logic', 'for', 'while', 'sonar', 'bug-loops', 'try-loops', 'equality', 'ternary',
  'switch', 'breaks', 'scope', 'nested', 'arrays', 'forof', 'objects', 'records', 'counting', 'bug-arrays',
  'try-arrays', 'listtools', 'cutting', 'methods', 'objkeys', 'safe', 'copies', 'mapping', 'filter', 'reduce',
  'spread', 'pipeline', 'bug-modern', 'try-modern', 'sorting', 'someevery', 'rest', 'json', 'regex', 'dates',
  'logbook', 'select', 'classes', 'create', 'events', 'todo', 'bug-web', 'try-web', 'attributes', 'eventobj',
  'delegation', 'forms', 'timers', 'storage', 'closures', 'class', 'extends', 'errors', 'private',
  'bug-classes', 'try-classes', 'this', 'bind', 'proto', 'static', 'customerr', 'freeze', 'wrap', 'promises',
  'await', 'all', 'asyncerr', 'retry', 'bug-async', 'try-async', 'recursion', 'memo', 'generators', 'debounce',
  'emitter', 'bug-expert', 'try-expert', 'chain', 'eventloop', 'race', 'iterators', 'asyncgen', 'curry',
  'proxy', 'weak', 'store', 'proj-files', 'proj-load', 'proj-fail', 'proj-page', 'proj-app'
]) level
on conflict do nothing;

-- The first run makes the only user the owner. It stops if there is no user or more than one.
do $$ begin
  if not exists (select from stats.owner) then
    if (select count(*) from auth.users) <> 1 then
      raise exception 'Make exactly one user in Authentication > Users, then run this again.';
    end if;
    insert into stats.owner select id from auth.users;
  end if;
end $$;

-- Everybody may add to the totals, at most one for each name in a call.
create or replace function public.count_events(names text[]) returns void
language sql security definer set search_path = '' as $$
  insert into stats.daily (day, name, n)
  select (now() at time zone 'Asia/Riyadh')::date, k.name, 1 from stats.names k
  where cardinality(names) <= 400 and k.name = any (names)
  order by k.name
  on conflict (day, name) do update set n = stats.daily.n + 1;
$$;

-- Only the owner may read them.
create or replace function public.read_report() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select from stats.owner where id = auth.uid()) then
    raise exception 'Only the owner can read this.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'today', (now() at time zone 'Asia/Riyadh')::date,
    'totals', (select coalesce(jsonb_object_agg(name, n), '{}') from (select name, sum(n) n from stats.daily group by name) t),
    'days', (select coalesce(jsonb_agg(d order by d.day), '[]') from (
      select day, coalesce(sum(n) filter (where name = 'visit'), 0) visits, coalesce(sum(n) filter (where name = 'play'), 0) players,
        coalesce(sum(n) filter (where name = 'visitor'), 0) new_visitors, coalesce(sum(n) filter (where name like 'solve:%'), 0) solved
      from stats.daily group by day) d));
end $$;

revoke execute on function public.count_events(text[]), public.read_report() from public, anon, authenticated;
grant execute on function public.count_events(text[]) to anon, authenticated;
grant execute on function public.read_report() to authenticated;
