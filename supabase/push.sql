-- Notifications sur le téléphone pour le planning ménage (Web Push).
-- À exécuter après schema.sql. Les clés sont rangées dans le coffre (Vault), voir en bas du fichier :
--   push_key (clé partagée entre la base et la fonction), vapid_public, vapid_private.

create extension if not exists pg_net with schema extensions;

-- Un abonnement = un appareil (téléphone, PC) qui a accepté les notifications
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null references auth.users on delete cascade,
  sub jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
drop policy if exists "push_subs_own" on public.push_subs;
create policy "push_subs_own" on public.push_subs for select to authenticated using (user_id = auth.uid());

-- Enregistrer / retirer l'abonnement de cet appareil (un appareil ne sert qu'à un compte à la fois)
create or replace function public.save_push_sub(p_endpoint text, p_sub jsonb) returns void
language sql security definer set search_path = public as $$
  insert into public.push_subs (endpoint, user_id, sub) values (p_endpoint, auth.uid(), p_sub)
  on conflict (endpoint) do update set user_id = auth.uid(), sub = excluded.sub, created_at = now();
$$;
create or replace function public.drop_push_sub(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_subs where endpoint = p_endpoint;
$$;
revoke execute on function public.save_push_sub(text, jsonb) from public, anon;
revoke execute on function public.drop_push_sub(text) from public, anon;
grant execute on function public.save_push_sub(text, jsonb) to authenticated;
grant execute on function public.drop_push_sub(text) to authenticated;

-- Quand une prestation est proposée, prise ou libérée : appel de la fonction notify-menage
create or replace function public.notify_menage() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if new.col <> 'menage_demandes' then return new; end if;
  if tg_op = 'UPDATE' and (old.data->>'takenName') is not distinct from (new.data->>'takenName') then return new; end if;
  select decrypted_secret into k from vault.decrypted_secrets where name = 'push_key';
  if k is null then return new; end if;
  perform net.http_post(
    url := 'https://vfynbidhiuohprbkgebp.supabase.co/functions/v1/notify-menage',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-key', k),
    body := jsonb_build_object('op', tg_op, 'old', case when tg_op = 'UPDATE' then old.data end, 'new', new.data, 'actor', auth.uid())
  );
  return new;
exception when others then
  return new;  -- une notification ratée ne doit jamais bloquer l'enregistrement
end $$;
revoke execute on function public.notify_menage() from public, anon, authenticated;
drop trigger if exists records_notify_menage on public.records;
create trigger records_notify_menage after insert or update on public.records
  for each row execute function public.notify_menage();

-- Clés lues par la fonction notify-menage (avec la clé service uniquement) : rangées dans le coffre
--   select vault.create_secret('<clé privée VAPID>', 'vapid_private');
--   select vault.create_secret('<clé publique VAPID>', 'vapid_public');
create or replace function public.push_config() returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_object_agg(name, decrypted_secret) from vault.decrypted_secrets where name in ('push_key', 'vapid_public', 'vapid_private');
$$;
revoke execute on function public.push_config() from public, anon, authenticated;
grant execute on function public.push_config() to service_role;
