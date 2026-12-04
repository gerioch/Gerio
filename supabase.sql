-- Gério : à coller dans Supabase > SQL Editor, puis cliquer « Run ». Peut être relancé sans risque.

-- 1. Les données de chaque compte (immeubles, locataires, factures…)
create table if not exists public.etats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  etat jsonb not null,
  maj timestamptz not null default now()
);
alter table public.etats enable row level security;
drop policy if exists "etats_lecture" on public.etats;
drop policy if exists "etats_creation" on public.etats;
drop policy if exists "etats_modification" on public.etats;
create policy "etats_lecture" on public.etats for select to authenticated using (auth.uid() = user_id);
create policy "etats_creation" on public.etats for insert to authenticated with check (auth.uid() = user_id);
create policy "etats_modification" on public.etats for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 2. Les abonnements (écrits uniquement par le serveur à partir de Stripe)
create table if not exists public.abonnements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  customer_id text,
  subscription_id text,
  status text,
  plan text,
  period_end timestamptz,
  maj timestamptz not null default now()
);
alter table public.abonnements enable row level security;
drop policy if exists "abonnements_lecture" on public.abonnements;
create policy "abonnements_lecture" on public.abonnements for select to authenticated using (auth.uid() = user_id);

-- 3. Le stockage privé des photos et documents (un dossier par compte)
insert into storage.buckets (id, name, public, file_size_limit)
values ('fichiers', 'fichiers', false, 20971520)
on conflict (id) do nothing;

drop policy if exists "fichiers_lecture" on storage.objects;
drop policy if exists "fichiers_ajout" on storage.objects;
drop policy if exists "fichiers_modification" on storage.objects;
drop policy if exists "fichiers_suppression" on storage.objects;
create policy "fichiers_lecture" on storage.objects for select to authenticated
  using (bucket_id = 'fichiers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "fichiers_ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'fichiers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "fichiers_modification" on storage.objects for update to authenticated
  using (bucket_id = 'fichiers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "fichiers_suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'fichiers' and (storage.foldername(name))[1] = auth.uid()::text);

-- 4. Autorisations d'accès aux tables (nécessaire sur les projets Supabase récents).
--    Les règles de sécurité ci-dessus limitent toujours chaque compte à ses propres données.
grant usage on schema public to authenticated, service_role;
grant select, insert, update on public.etats to authenticated;
grant select on public.abonnements to authenticated;
grant all on public.etats, public.abonnements to service_role;

-- 5. Compteur de questions posées à l’assistant (utilisé uniquement par le serveur)
create table if not exists public.assistant_usage (
  user_id uuid references auth.users(id) on delete cascade,
  jour date not null,
  n int not null default 0,
  primary key (user_id, jour)
);
alter table public.assistant_usage enable row level security;
grant all on public.assistant_usage to service_role;
