-- Réservation de l'espace détente (L'Inspiration) par les clients des chambres : à appliquer une fois
-- (et à nouveau si ce fichier change : il remplace les fonctions).
-- Page publique espace-detente.html (lien du livret d'accueil), sans compte ni code.
-- Chambres : Automobile, Train, Textile (pas la chambre Jouet ni L'Onirique, demande d'Amaury 13/12/2026).
-- Créneaux d'1 h, 30 min de nettoyage entre deux : 8h, 9h30, 11h, pause 12h30-14h, puis 14h, 15h30, 17h, 18h30, 20h, 21h30, 23h (fin 0h).
-- (horaires du 19/12/2026 ; avant : 8h30, 10h … 23h30. Les réservations déjà prises gardent leur horaire.)
-- Liste identique à js/spa/creneaux.js.
-- 2 h 30 (deux créneaux qui se suivent, supplément 20 €/pers. sur place) : seulement sur demande. Le client réserve 1 h
-- et coche « demande150 » ; la gestion passe la réservation en 2 h 30 depuis l'appli.
-- Mails au client (fonction mail-spa, boîte contact@la-grange.alsace) : confirmation, modification, annulation,
-- rappel 30 min avant ; mail de rappel à l'équipe 1 h avant (tâche pg_cron toutes les 5 minutes).
-- Données : records, collection « spa_creneaux » :
--   type « client » : réservation d'un client (date, h1, h2, ch, nom, email, tel, n, temp, duree, token, statut ok|annule)
--   type « ferme »  : créneau ou journée fermé(e) à la main dans l'appli
-- Un créneau est pris s'il chevauche (30 min de nettoyage comprises) une réservation client,
-- un Day Spa Express ou Relaxation non annulé (collection dayspa), ou une fermeture.
-- Règles : une réservation par chambre et par jour, au plus tard 1 h avant, jusqu'à 60 jours à l'avance.

create or replace function public.spa_min(h text) returns int
language sql immutable as $$
  select case when h ~ '^\d{1,2}:\d{2}$' then split_part(h, ':', 1)::int * 60 + split_part(h, ':', 2)::int end
$$;

-- Intervalles occupés (minutes depuis minuit) entre deux dates : aucune donnée personnelle
create or replace function public.spa_occupe(d1 text, d2 text) returns table (d text, s int, e int, nettoyage boolean)
language sql stable security definer set search_path = public as $$
  select r.data->>'date', public.spa_min(r.data->>'h1'),
         case when public.spa_min(r.data->>'h2') <= public.spa_min(r.data->>'h1') then public.spa_min(r.data->>'h2') + 1440 else public.spa_min(r.data->>'h2') end,
         r.data->>'type' = 'client'
    from public.records r
   where r.col = 'spa_creneaux' and coalesce(r.data->>'statut', 'ok') <> 'annule'
     and r.data->>'date' between d1 and d2
     and public.spa_min(r.data->>'h1') is not null and public.spa_min(r.data->>'h2') is not null
  union all
  select r.data->>'date', public.spa_min(r.data->>'h1'),
         coalesce(case when public.spa_min(r.data->>'h2') <= public.spa_min(r.data->>'h1') then public.spa_min(r.data->>'h2') + 1440 else public.spa_min(r.data->>'h2') end,
                  public.spa_min(r.data->>'h1') + case r.data->>'f' when 'express' then 60 else 150 end),
         true
    from public.records r
   where r.col = 'dayspa' and r.data->>'f' in ('express', 'relaxation') and coalesce(r.data->>'statut', '') <> 'annule'
     and r.data->>'date' between d1 and d2 and public.spa_min(r.data->>'h1') is not null
$$;

create or replace function public.spa_liste() returns int[]
language sql immutable as $$ select array[480, 570, 660, 840, 930, 1020, 1110, 1200, 1290, 1380] $$;

create or replace function public.spa_maintenant() returns timestamp
language sql stable as $$ select (now() at time zone 'Europe/Paris') $$;

-- Créneaux libres jour par jour : { "2027-01-05": ["08:00", "09:30", …] }
create or replace function public.spa_dispo(d1 text, d2 text) returns jsonb
language sql stable security definer set search_path = public as $$
  with jours as (
    select to_char(g, 'YYYY-MM-DD') d from generate_series(greatest(d1::date, public.spa_maintenant()::date),
      least(d2::date, public.spa_maintenant()::date + 60, d1::date + 62), interval '1 day') g
  ), creneaux as (
    select j.d, k s from jours j, unnest(public.spa_liste()) k
  ), occ as (select * from public.spa_occupe(d1, d2))
  select coalesce(jsonb_object_agg(d, l), '{}'::jsonb) from (
    select c.d, jsonb_agg(lpad(((c.s / 60) % 24)::text, 2, '0') || ':' || lpad((c.s % 60)::text, 2, '0') order by c.s) l
      from creneaux c
     where (c.d::date + make_interval(mins => c.s)) >= public.spa_maintenant() + interval '1 hour'
       and not exists (select 1 from occ o where o.d = c.d
                         and c.s < o.e + case when o.nettoyage then 30 else 0 end
                         and o.s < c.s + 60 + case when o.nettoyage then 30 else 0 end)
     group by c.d) x
$$;

-- Réserver : r = { date, h1, duree (60|150), ch, nom, email, tel, n, temp }
-- Réponse : { ok: true, token } ou { ok: false, err: "pris" | "chambre" | "delai" | "invalide" }
create or replace function public.spa_reserver(r jsonb, l text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d text := r->>'date'; vs int := public.spa_min(r->>'h1'); du int := 60;  -- 2 h 30 : seulement sur demande, passée à la main par la gestion
        ve int; tok text := replace(gen_random_uuid()::text, '-', ''); h2 text;
begin
  if r is null or jsonb_typeof(r) <> 'object' or length(r::text) > 4000 then return '{"ok":false,"err":"invalide"}'; end if;
  if d !~ '^\d{4}-\d{2}-\d{2}$' or vs is null or du not in (60, 150) or not (vs = any(public.spa_liste()))
     or (du = 150 and not (vs + 90 = any(public.spa_liste())))
     or length(trim(coalesce(r->>'nom', ''))) < 2 or coalesce(r->>'email', '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or length(regexp_replace(coalesce(r->>'tel', ''), '\D', '', 'g')) < 6
     or coalesce(r->>'ch', '') not in ('Auto', 'Train', 'Textile')
     or coalesce((r->>'n')::int, 0) not between 1 and 4
     or coalesce(r->>'temp', '') not in ('65', '70', '80', '90', 'non')
  then return '{"ok":false,"err":"invalide"}'; end if;
  if (d::date + make_interval(mins => vs)) < public.spa_maintenant() + interval '1 hour'
     or d::date > public.spa_maintenant()::date + 60 then return '{"ok":false,"err":"delai"}'; end if;
  perform pg_advisory_xact_lock(hashtext('spa_creneaux'));
  ve := vs + du;
  if exists (select 1 from public.spa_occupe(d, d) o
              where vs < o.e + case when o.nettoyage then 30 else 0 end
                and o.s < ve + case when o.nettoyage then 30 else 0 end) then return '{"ok":false,"err":"pris"}'; end if;
  if exists (select 1 from public.records x where x.col = 'spa_creneaux' and x.data->>'type' = 'client'
                and coalesce(x.data->>'statut', 'ok') <> 'annule' and x.data->>'date' = d and x.data->>'ch' = r->>'ch') then
    return '{"ok":false,"err":"chambre"}'; end if;
  h2 := lpad(((ve / 60) % 24)::text, 2, '0') || ':' || lpad((ve % 60)::text, 2, '0');
  insert into public.records (id, col, data, owner) values ('sc-' || tok, 'spa_creneaux', jsonb_build_object(
    'type', 'client', 'date', d, 'h1', r->>'h1', 'h2', h2, 'duree', du, 'ch', r->>'ch',
    'nom', left(trim(r->>'nom'), 80), 'email', left(trim(r->>'email'), 120), 'tel', left(trim(r->>'tel'), 30),
    'n', (r->>'n')::int, 'temp', r->>'temp', 'supp', case when du = 150 then 20 * (r->>'n')::int else 0 end,
    'note', left(coalesce(r->>'note', ''), 500), 'demande150', coalesce((r->>'demande150')::boolean, false),
    'token', tok, 'statut', 'ok', 'lang', case when l in ('fr', 'de', 'en', 'it', 'es', 'nl') then l else 'fr' end,
    'creeLe', to_char(public.spa_maintenant(), 'YYYY-MM-DD"T"HH24:MI')), null);
  return jsonb_build_object('ok', true, 'token', tok);
end $$;

-- Lien personnel du client : voir et annuler sa réservation
create or replace function public.spa_lire(t text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('date', data->>'date', 'h1', data->>'h1', 'h2', data->>'h2', 'duree', data->'duree', 'ch', data->>'ch',
                            'nom', data->>'nom', 'n', data->'n', 'supp', data->'supp', 'statut', data->>'statut', 'lang', data->>'lang', 'demande150', data->'demande150',
                            'passe', ((data->>'date')::date + make_interval(mins => public.spa_min(data->>'h1'))) < public.spa_maintenant())
    from public.records where col = 'spa_creneaux' and length(coalesce(t, '')) >= 24 and id = 'sc-' || t limit 1
$$;

create or replace function public.spa_annuler(t text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if length(coalesce(t, '')) < 24 then return false; end if;
  update public.records
     set data = data || jsonb_build_object('statut', 'annule', 'annulePar', 'client', 'annuleLe', to_char(public.spa_maintenant(), 'YYYY-MM-DD"T"HH24:MI')),
         updated_at = now()
   where col = 'spa_creneaux' and id = 'sc-' || t and coalesce(data->>'statut', 'ok') <> 'annule'
     and ((data->>'date')::date + make_interval(mins => public.spa_min(data->>'h1'))) > public.spa_maintenant();
  return found;
end $$;

revoke execute on function public.spa_occupe(text, text) from public, anon, authenticated;
revoke execute on function public.spa_dispo(text, text) from public;
revoke execute on function public.spa_reserver(jsonb, text) from public;
revoke execute on function public.spa_lire(text) from public;
revoke execute on function public.spa_annuler(text) from public;
grant execute on function public.spa_dispo(text, text) to anon, authenticated;
grant execute on function public.spa_reserver(jsonb, text) to anon, authenticated;
grant execute on function public.spa_lire(text) to anon, authenticated;
grant execute on function public.spa_annuler(text) to anon, authenticated;

-- Notification sur le téléphone des comptes Gestion (nouvelle réservation, annulation par le client) : fonction notify-menage.
-- Mails au client : fonction mail-spa (confirmation, modification de l'horaire, annulation).
create or replace function public.notify_spa() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; quoi text;
begin
  if new.col <> 'spa_creneaux' or new.data->>'type' <> 'client' then return new; end if;
  if tg_op = 'INSERT' then quoi := 'confirmation';
  elsif coalesce(old.data->>'statut', 'ok') <> 'annule' and new.data->>'statut' = 'annule' then quoi := 'annulation';
  elsif new.data->>'statut' <> 'annule' and (old.data->>'h1', old.data->>'h2', old.data->>'date') is distinct from (new.data->>'h1', new.data->>'h2', new.data->>'date') then quoi := 'modification';
  else return new; end if;
  select decrypted_secret into k from vault.decrypted_secrets where name = 'push_key';
  if k is null then return new; end if;
  if quoi = 'confirmation' or (quoi = 'annulation' and new.data->>'annulePar' = 'client') then
    perform net.http_post(
      url := 'https://vfynbidhiuohprbkgebp.supabase.co/functions/v1/notify-menage',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-key', k),
      body := jsonb_build_object('kind', 'spa', 'op', tg_op, 'new', new.data - 'token', 'actor', auth.uid()));
  end if;
  perform net.http_post(
    url := 'https://vfynbidhiuohprbkgebp.supabase.co/functions/v1/mail-spa',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-key', k),
    body := jsonb_build_object('quoi', quoi, 'id', new.id));
  return new;
exception when others then
  return new;  -- une notification ou un mail raté ne doit jamais bloquer la réservation
end $$;
revoke execute on function public.notify_spa() from public, anon, authenticated;
drop trigger if exists records_notify_spa on public.records;
create trigger records_notify_spa after insert or update on public.records
  for each row execute function public.notify_spa();

-- Rappels (équipe 1 h avant, client 30 min avant) : toutes les 5 minutes, mail-spa envoie les rappels dus, une seule fois chacun
create extension if not exists pg_cron;
create or replace function public.spa_rappels() returns void
language plpgsql security definer set search_path = public as $$
declare k text; m int := extract(hour from public.spa_maintenant())::int * 60 + extract(minute from public.spa_maintenant())::int;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'push_key';
  if k is null then return; end if;
  -- rien à faire s'il n'y a aucun rappel dû : équipe (60 min avant, créneau pas encore rappelé) ou client (40 min, sans rappel)
  if not exists (select 1 from public.records
                  where col = 'spa_creneaux' and data->>'type' = 'client' and coalesce(data->>'statut', 'ok') <> 'annule'
                    and data->>'date' = to_char(public.spa_maintenant(), 'YYYY-MM-DD')
                    and ((public.spa_min(data->>'h1') between m and m + 60
                          and data->>'rappelEquipe' is distinct from (data->>'date') || 'T' || (data->>'h1'))
                      or (public.spa_min(data->>'h1') between m and m + 40 and data->>'rappelLe' is null)))
  then return; end if;
  perform net.http_post(
    url := 'https://vfynbidhiuohprbkgebp.supabase.co/functions/v1/mail-spa',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-key', k),
    body := jsonb_build_object('quoi', 'rappels'));
end $$;
revoke execute on function public.spa_rappels() from public, anon, authenticated;
select cron.unschedule('spa-rappels') where exists (select 1 from cron.job where jobname = 'spa-rappels');
select cron.schedule('spa-rappels', '*/5 * * * *', 'select public.spa_rappels()');
