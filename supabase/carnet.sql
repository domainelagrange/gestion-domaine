-- Carnet : un seul mail récapitulatif par jour à 8 h, heure de Paris (à appliquer une fois).
-- Les fiches sont dans records, collection « carnet » : seuls les comptes Gestion y ont accès (règle records_gestion).
-- La tâche tourne en heure universelle : 6 h et 7 h couvrent 8 h à Paris été comme hiver ; à 8h20 et 8h40, nouvel essai si l'envoi a échoué.
create extension if not exists pg_cron;
create or replace function public.carnet_recap(essai boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare k text; ici timestamp := now() at time zone 'Europe/Paris';
begin
  if not essai and (extract(hour from ici) <> 8
     or exists (select 1 from public.records where id = 'carnet:envoi' and data->>'date' = to_char(ici, 'YYYY-MM-DD'))) then return; end if;
  select decrypted_secret into k from vault.decrypted_secrets where name = 'push_key';
  if k is null then return; end if;
  perform net.http_post(
    url := 'https://vfynbidhiuohprbkgebp.supabase.co/functions/v1/mail-carnet',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-key', k),
    body := jsonb_build_object('quoi', case when essai then 'essai' else 'recap' end),
    timeout_milliseconds := 20000);
end $$;
revoke execute on function public.carnet_recap(boolean) from public, anon, authenticated;
select cron.unschedule('carnet-recap') where exists (select 1 from cron.job where jobname = 'carnet-recap');
select cron.schedule('carnet-recap', '0,20,40 6,7 * * *', 'select public.carnet_recap()');
-- Mail d'essai tout de suite, pour vérifier l'envoi
select public.carnet_recap(true);
