-- Formulaire client du gîte (fiche client par réservation) : à appliquer une fois sur la base existante.
-- Le client n'a pas de compte : il ouvre un lien personnel (jeton secret) et ne peut que
--   1) lire les dates de SA réservation et ses réponses déjà envoyées,
--   2) envoyer ses réponses, une seule fois, jusqu'au jour de son arrivée.
-- Il n'a aucun accès direct à la table records : tout passe par ces deux fonctions.
-- Les fiches sont rangées dans records, collection « fiches_client », id « fc-<N° eviivo> ».

create or replace function public.fiche_client_lire(t text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'arr', s.data->>'arr', 'dep', s.data->>'dep', 'client', s.data->>'client', 'ent', s.data->>'ent',
    'ad', coalesce(s.data->'m'->'ad', s.data->'ad'), 'enf', coalesce(s.data->'m'->'enf', s.data->'enf'),
    'lang', f.data->>'lang', 'reponses', f.data->'reponses', 'recuLe', f.data->>'recuLe',
    'ouvert', (s.data->>'arr') >= to_char(current_date, 'YYYY-MM-DD'))
  from public.records f
  join public.records s on s.col = 'sejours' and s.id = f.data->>'sejour'
  where f.col = 'fiches_client' and length(coalesce(t, '')) >= 24 and f.data->>'token' = t
  limit 1
$$;

create or replace function public.fiche_client_envoyer(t text, r jsonb, l text) returns boolean
language plpgsql security definer set search_path = public as $$
declare fid text;
begin
  if length(coalesce(t, '')) < 24 or r is null or jsonb_typeof(r) <> 'object' or length(r::text) > 20000 then return false; end if;
  select f.id into fid from public.records f
    join public.records s on s.col = 'sejours' and s.id = f.data->>'sejour'
   where f.col = 'fiches_client' and f.data->>'token' = t
     and (s.data->>'arr') >= to_char(current_date, 'YYYY-MM-DD')
     and f.data->'reponses' is null   -- une seule réponse : en cas d'erreur, le client nous écrit
   limit 1;
  if fid is null then return false; end if;
  update public.records
     set data = data || jsonb_build_object('reponses', r, 'recuLe', to_char(now() at time zone 'Europe/Paris', 'YYYY-MM-DD"T"HH24:MI'),
                                           'lang', case when l in ('fr', 'de', 'en') then l else 'fr' end),
         updated_at = now()
   where id = fid;
  return true;
end $$;

revoke execute on function public.fiche_client_lire(text) from public;
revoke execute on function public.fiche_client_envoyer(text, jsonb, text) from public;
grant execute on function public.fiche_client_lire(text) to anon, authenticated;
grant execute on function public.fiche_client_envoyer(text, jsonb, text) to anon, authenticated;
