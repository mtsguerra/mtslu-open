-- Registo das migrações corridas: cada migração nova termina com a sua linha aqui.
-- Antes de correr SQL que dependa de outra migração: select * from public.migrations order by name;
create table if not exists public.migrations (name text primary key, applied_at timestamptz not null default now());
alter table public.migrations enable row level security; -- sem policies: só pela consola
revoke all on public.migrations from anon, authenticated;

-- 001 a 010 já estão corridas e confirmadas a 2026-12-09 (a 010 repôs o trigger multicor).
insert into public.migrations (name) values
  ('001_init'), ('002_partners_only'), ('003_custos_e_filamento'), ('004_modo_margem_realtime'),
  ('005_multicor_stock_estimativa'), ('006_fotos_e_canal'), ('007_produtos_rapidos'), ('008_varios_logins'),
  ('009_fotos_grandes'), ('010_repor_stock_multicor')
on conflict do nothing;

-- O acerto 50/50 passou para a app (stats.ts, com testes); a vista "settlement" fica até ao próximo deploy e depois pode sair.

insert into public.migrations (name) values ('011_registo_migracoes') on conflict do nothing;
