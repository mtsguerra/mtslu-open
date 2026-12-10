-- Lote: vários produtos vendidos juntos ao mesmo comprador (ex.: lote do Vinted). As vendas do lote partilham o mesmo uuid
-- (só para as mostrar juntas); cada uma continua a ser preparada e a gastar embalagem como as outras. Pode correr outra vez sem erro.
alter table public.sales add column if not exists lot uuid;

insert into public.migrations (name) values ('017_vendas_lote') on conflict do nothing;
select column_name, data_type from information_schema.columns where table_name = 'sales' and column_name = 'lot';
