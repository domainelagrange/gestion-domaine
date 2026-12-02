-- Rôle « comptable » : onglet Chiffre d'affaires en lecture seule (à appliquer une fois sur la base existante)
alter table public.members drop constraint if exists members_role_check;
alter table public.members add constraint members_role_check check (role in ('attente', 'gestion', 'intervenant', 'comptable'));

drop policy if exists "records_comptable_select" on public.records;
create policy "records_comptable_select" on public.records for select to authenticated
  using (public.my_role() = 'comptable' and col in ('sejours', 'ca_paiements', 'ca_params', 'ca_caisse', 'bons', 'dayspa'));
