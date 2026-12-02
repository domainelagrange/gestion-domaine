-- Base de données du logiciel de gestion Domaine La Grange (Supabase / PostgreSQL)
-- Deux tables : members (qui a accès, avec quel rôle) et records (toutes les données des onglets).

create table if not exists public.members (
  user_id uuid primary key references auth.users on delete cascade,
  email text,
  name text,
  role text not null default 'attente' check (role in ('attente', 'gestion', 'intervenant', 'comptable')),
  created_at timestamptz not null default now()
);

create table if not exists public.records (
  id text primary key,
  col text not null,
  data jsonb not null default '{}'::jsonb,
  owner uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
create index if not exists records_col_idx on public.records (col);
alter table public.records replica identity full;

-- Rôle de la personne connectée
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.members where user_id = auth.uid()
$$;

-- Chaque nouveau compte crée sa fiche d'accès ; le tout premier compte devient « gestion »
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.members (user_id, email, name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'name', ''),
          case when (select count(*) from public.members) = 0 then 'gestion' else 'attente' end);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Sécurité ligne par ligne
alter table public.members enable row level security;
alter table public.records enable row level security;

drop policy if exists "members_select" on public.members;
create policy "members_select" on public.members for select to authenticated
  using (user_id = auth.uid() or public.my_role() = 'gestion');
drop policy if exists "members_update_gestion" on public.members;
create policy "members_update_gestion" on public.members for update to authenticated
  using (public.my_role() = 'gestion') with check (public.my_role() = 'gestion');
drop policy if exists "members_delete_gestion" on public.members;
create policy "members_delete_gestion" on public.members for delete to authenticated
  using (public.my_role() = 'gestion');

-- Gestion : accès complet
drop policy if exists "records_gestion" on public.records;
create policy "records_gestion" on public.records for all to authenticated
  using (public.my_role() = 'gestion') with check (public.my_role() = 'gestion');

-- Intervenant(e)s : réglages et planning ménage en lecture, leurs propres heures
drop policy if exists "records_interv_select" on public.records;
create policy "records_interv_select" on public.records for select to authenticated
  using (public.my_role() = 'intervenant' and (col in ('config', 'menage_demandes') or (col = 'menage_heures' and owner = auth.uid())));
drop policy if exists "records_interv_insert" on public.records;
create policy "records_interv_insert" on public.records for insert to authenticated
  with check (public.my_role() = 'intervenant' and col = 'menage_heures' and owner = auth.uid() and data->>'status' = 'a_valider');
drop policy if exists "records_interv_update_heures" on public.records;
create policy "records_interv_update_heures" on public.records for update to authenticated
  using (public.my_role() = 'intervenant' and col = 'menage_heures' and owner = auth.uid() and data->>'status' = 'a_valider')
  with check (public.my_role() = 'intervenant' and col = 'menage_heures' and owner = auth.uid() and data->>'status' = 'a_valider');
drop policy if exists "records_interv_delete_heures" on public.records;
create policy "records_interv_delete_heures" on public.records for delete to authenticated
  using (public.my_role() = 'intervenant' and col = 'menage_heures' and owner = auth.uid() and data->>'status' = 'a_valider');
-- prendre / se retirer d'une prestation du planning
drop policy if exists "records_interv_update_demandes" on public.records;
create policy "records_interv_update_demandes" on public.records for update to authenticated
  using (public.my_role() = 'intervenant' and col = 'menage_demandes')
  with check (public.my_role() = 'intervenant' and col = 'menage_demandes');

-- Comptable : onglet Chiffre d'affaires en lecture seule (aucune politique d'écriture = aucune modification possible)
drop policy if exists "records_comptable_select" on public.records;
create policy "records_comptable_select" on public.records for select to authenticated
  using (public.my_role() = 'comptable' and col in ('sejours', 'ca_paiements', 'ca_params', 'ca_caisse', 'bons', 'dayspa'));

-- Temps réel
do $$ begin
  alter publication supabase_realtime add table public.records;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.members;
exception when duplicate_object then null; end $$;

-- Les fonctions internes ne sont pas appelables depuis l'extérieur
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.my_role() from public, anon;
grant execute on function public.my_role() to authenticated;
