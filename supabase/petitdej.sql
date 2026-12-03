-- Commande des petits-déjeuners : à appliquer une fois (et à nouveau si ce fichier change : il remplace les fonctions).
-- Pas de compte client. Deux façons d'ouvrir le formulaire :
--   1) Gîte La Grange : un lien personnel par réservation (jeton secret), envoyé par mail.
--      Une seule commande, jusqu'à la veille du départ.
--   2) L'Onirique et chambre Jouet : un QR code fixe affiché dans le logement (jeton secret du logement).
--      La commande se rattache à la réservation en cours dans ce logement ; le client peut la modifier pendant son séjour.
--      En dehors d'un séjour, le QR code n'ouvre rien.
-- Commandes : records, collection « commandes_pdj », id « pdj-<N° eviivo> ». QR codes : collection « pdj_qr », id « onirique » / « jouet ».

create or replace function public.pdj_aujourdhui() returns text
language sql stable as $$ select to_char((now() at time zone 'Europe/Paris')::date, 'YYYY-MM-DD') $$;

-- 1) lien personnel (La Grange)
create or replace function public.pdj_lire(t text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'arr', s.data->>'arr', 'dep', s.data->>'dep', 'ent', s.data->>'ent', 'ch', s.data->>'ch',
    'ad', coalesce(s.data->'m'->'ad', s.data->'ad'), 'enf', coalesce(s.data->'m'->'enf', s.data->'enf'),
    'lang', c.data->>'lang', 'commande', c.data->'commande', 'recuLe', c.data->>'recuLe',
    'ouvert', (s.data->>'dep') > public.pdj_aujourdhui())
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
     and (s.data->>'dep') > public.pdj_aujourdhui()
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

-- 2) QR code du logement (L'Onirique, chambre Jouet) : réservation confirmée en cours (arrivée passée, départ pas encore)
create or replace function public.pdj_qr_sejour(q text) returns text
language sql stable security definer set search_path = public as $$
  select s.id
  from public.records qr
  join public.records s on s.col = 'sejours'
   and ((qr.id = 'onirique' and s.data->>'ent' = 'onirique') or (qr.id = 'jouet' and s.data->>'ent' = 'inspiration' and s.data->>'ch' = 'Jouet'))
   and s.data->>'statut' = 'Confirmée'
   and (s.data->>'arr') <= public.pdj_aujourdhui() and (s.data->>'dep') > public.pdj_aujourdhui()
  where qr.col = 'pdj_qr' and length(coalesce(q, '')) >= 24 and qr.data->>'token' = q
  order by s.data->>'arr' desc
  limit 1
$$;

create or replace function public.pdj_qr_lire(q text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case
    when not exists (select 1 from public.records where col = 'pdj_qr' and length(coalesce(q, '')) >= 24 and data->>'token' = q) then null
    when public.pdj_qr_sejour(q) is null then
      jsonb_build_object('qr', true, 'aucun', true, 'ent', case (select id from public.records where col = 'pdj_qr' and data->>'token' = q limit 1) when 'jouet' then 'inspiration' else 'onirique' end,
                         'ch', case (select id from public.records where col = 'pdj_qr' and data->>'token' = q limit 1) when 'jouet' then 'Jouet' else '' end)
    else (select jsonb_build_object(
      'qr', true, 'arr', s.data->>'arr', 'dep', s.data->>'dep', 'ent', s.data->>'ent', 'ch', s.data->>'ch',
      'ad', coalesce(s.data->'m'->'ad', s.data->'ad'), 'enf', coalesce(s.data->'m'->'enf', s.data->'enf'),
      'lang', c.data->>'lang', 'commande', c.data->'commande', 'recuLe', c.data->>'recuLe', 'ouvert', true)
      from public.records s left join public.records c on c.col = 'commandes_pdj' and c.id = 'pdj-' || s.id
      where s.col = 'sejours' and s.id = public.pdj_qr_sejour(q))
  end
$$;

create or replace function public.pdj_qr_envoyer(q text, r jsonb, l text) returns boolean
language plpgsql security definer set search_path = public as $$
declare sid text; quand text := to_char(now() at time zone 'Europe/Paris', 'YYYY-MM-DD"T"HH24:MI');
        lg text := case when l in ('fr', 'de', 'en') then l else 'fr' end;
begin
  if r is null or jsonb_typeof(r) <> 'object' or length(r::text) > 30000 then return false; end if;
  sid := public.pdj_qr_sejour(q);
  if sid is null then return false; end if;
  -- modifiable pendant le séjour : la nouvelle commande remplace l'ancienne
  insert into public.records (id, col, data, owner)
  values ('pdj-' || sid, 'commandes_pdj', jsonb_build_object('sejour', sid, 'via', 'qr', 'commande', r, 'recuLe', quand, 'lang', lg), null)
  on conflict (id) do update
     set data = public.records.data || jsonb_build_object('sejour', sid, 'via', 'qr', 'commande', r, 'recuLe', quand, 'lang', lg), updated_at = now();
  return true;
end $$;

revoke execute on function public.pdj_lire(text) from public;
revoke execute on function public.pdj_envoyer(text, jsonb, text) from public;
revoke execute on function public.pdj_qr_sejour(text) from public;
revoke execute on function public.pdj_qr_lire(text) from public;
revoke execute on function public.pdj_qr_envoyer(text, jsonb, text) from public;
grant execute on function public.pdj_lire(text) to anon, authenticated;
grant execute on function public.pdj_envoyer(text, jsonb, text) to anon, authenticated;
grant execute on function public.pdj_qr_lire(text) to anon, authenticated;
grant execute on function public.pdj_qr_envoyer(text, jsonb, text) to anon, authenticated;
