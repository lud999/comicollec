-- À coller une fois dans Supabase, page « SQL Editor », puis « Run ».
-- Une ligne par personne : sa collection, lisible et modifiable par elle seule.
create table if not exists public.collections (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  version bigint not null default 1,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.collections enable row level security;

revoke all on public.collections from anon, authenticated;
grant select, insert, update on public.collections to authenticated;

drop policy if exists "lire la sienne" on public.collections;
drop policy if exists "créer la sienne" on public.collections;
drop policy if exists "modifier la sienne" on public.collections;
create policy "lire la sienne" on public.collections for select to authenticated using ((select auth.uid()) = user_id);
create policy "créer la sienne" on public.collections for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "modifier la sienne" on public.collections for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
