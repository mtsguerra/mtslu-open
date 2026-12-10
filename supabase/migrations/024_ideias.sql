-- Ideias de produtos para ver depois: um nome e um link, partilhados pelos dois. Pode correr outra vez sem erro.
create table if not exists public.ideas (
  id bigint generated always as identity primary key,
  name text not null check (length(trim(name)) > 0),
  url text not null check (url ~* '^https?://'),
  created_by uuid not null default public.me() references public.profiles,
  created_at timestamptz not null default now()
);
alter table public.ideas enable row level security;
drop policy if exists "socios" on public.ideas;
create policy "socios" on public.ideas for all to authenticated using (public.is_partner()) with check (public.is_partner());
revoke all on public.ideas from anon;
grant select, insert, update, delete on public.ideas to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'ideas') then
    alter publication supabase_realtime add table public.ideas;
  end if;
end $$;

insert into public.migrations (name) values ('024_ideias') on conflict do nothing;

select has_table_privilege('authenticated', 'public.ideas', 'insert') pode_inserir,
       has_table_privilege('anon', 'public.ideas', 'select') anonimo_le,
       exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'ideas') tempo_real;
