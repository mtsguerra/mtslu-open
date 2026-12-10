-- Notas e lembretes, partilhados pelos dois. due = dia do lembrete (opcional): aparece nesse dia no calendário e,
-- a partir daí, nos avisos, até ser marcado como feito. Pode correr outra vez sem erro.
create table if not exists public.notes (
  id bigint generated always as identity primary key,
  body text not null check (length(trim(body)) > 0),
  due date,
  done boolean not null default false,
  created_by uuid not null default public.me() references public.profiles,
  created_at timestamptz not null default now()
);
alter table public.notes enable row level security;
drop policy if exists "socios" on public.notes;
create policy "socios" on public.notes for all to authenticated using (public.is_partner()) with check (public.is_partner());
revoke all on public.notes from anon;
grant select, insert, update, delete on public.notes to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notes') then
    alter publication supabase_realtime add table public.notes;
  end if;
end $$;

insert into public.migrations (name) values ('022_notas') on conflict do nothing;

select has_table_privilege('authenticated', 'public.notes', 'insert') pode_inserir,
       exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notes') tempo_real;
