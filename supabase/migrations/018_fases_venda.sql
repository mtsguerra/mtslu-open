-- Fases da venda: Precisa imprimir → Para enviar (prepared_at) → Enviado (shipped_at) → Concluído (done_at).
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'sales' and column_name = 'shipped_at') then
    alter table public.sales add column shipped_at timestamptz, add column done_at timestamptz;
  end if;
end $$;

insert into public.migrations (name) values ('018_fases_venda') on conflict do nothing;

select count(*) vendas, count(*) filter (where prepared_at is null) precisa_imprimir, (select count(*) from public.prints) impressoes from public.sales;
