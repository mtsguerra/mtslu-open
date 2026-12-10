-- Vendas "A preparar": ao carregar em Preparado, a app regista a impressão das peças que faltam (gasta o filamento)
-- e põe a embalagem na venda (o trigger da 012 desconta-a). prepared_at = null quer dizer por preparar.
-- O preenchimento das vendas antigas só corre quando a coluna é criada, para nunca marcar vendas novas ao repetir.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'sales' and column_name = 'prepared_at') then
    alter table public.sales add column prepared_at timestamptz;
    -- já preparadas: as de produtos com impressões registadas; as outras ficam por preparar
    update public.sales s set prepared_at = s.sold_at where exists (select 1 from public.prints p where p.product_id = s.product_id);
  end if;
end $$;

insert into public.migrations (name) values ('014_vendas_a_preparar') on conflict do nothing;

select count(*) filter (where prepared_at is null) por_preparar, count(*) filter (where prepared_at is not null) preparadas from public.sales;
