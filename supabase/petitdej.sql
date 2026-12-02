-- Commande des petits-déjeuners (gîte La Grange : formules ; L'Onirique et chambre Jouet : panier) : à appliquer une fois.
-- Comme le formulaire client : pas de compte, un lien personnel (jeton secret) qui ne permet que
--   1) de lire les dates et le logement de SA réservation, et sa commande déjà envoyée,
--   2) d'envoyer sa commande, une seule fois, jusqu'à la veille de son départ.
-- Les commandes sont rangées dans records, collection « commandes_pdj », id « pdj-<N° eviivo> ».

create or replace function public.pdj_lire(t text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'arr', s.data->>'arr', 'dep', s.data->>'dep', 'client', s.data->>'client', 'ent', s.data->>'ent', 'ch', s.data->>'ch',
    'ad', coalesce(s.data->'m'->'ad', s.data->'ad'), 'enf', coalesce(s.data->'m'->'enf', s.data->'enf'),
    'lang', c.data->>'lang', 'commande', c.data->'commande', 'recuLe', c.data->>'recuLe',
    'ouvert', (s.data->>'dep') > to_char(current_date, 'YYYY-MM-DD'))
  from public.records c
  join public.records s on s.col = 'sejours' and s.id = c.data->>'sejour'
  where c.col = 'commandes_pdj' and length(coalesce(t, '')) >= 24 and c.data->>'token' = t
  limit 1
$$;

create or replace function public.pdj_envoyer(t text, r jsonb, l text) returns boolean
language plpgsql security definer set search_path = public as $$
declare cid text;
begin
  if length(coalesce(t, '')) < 24 or r is null or jsonb_typeof(r) <> 'object' or length(r::text) > 30000 then return false; end if;
  select c.id into cid from public.records c
    join public.records s on s.col = 'sejours' and s.id = c.data->>'sejour'
   where c.col = 'commandes_pdj' and c.data->>'token' = t
     and (s.data->>'dep') > to_char(current_date, 'YYYY-MM-DD')
     and c.data->'commande' is null   -- une seule commande : pour la modifier, le client nous écrit
   limit 1;
  if cid is null then return false; end if;
  update public.records
     set data = data || jsonb_build_object('commande', r, 'recuLe', to_char(now() at time zone 'Europe/Paris', 'YYYY-MM-DD"T"HH24:MI'),
                                           'lang', case when l in ('fr', 'de', 'en') then l else 'fr' end),
         updated_at = now()
   where id = cid;
  return true;
end $$;

revoke execute on function public.pdj_lire(text) from public;
revoke execute on function public.pdj_envoyer(text, jsonb, text) from public;
grant execute on function public.pdj_lire(text) to anon, authenticated;
grant execute on function public.pdj_envoyer(text, jsonb, text) to anon, authenticated;
