-- QR code do envio (vem no email da Vinted): caminho da imagem no bucket "fotos".
alter table public.sales add column if not exists qr text;

insert into public.migrations (name) values ('023_venda_qr') on conflict do nothing;

select column_name, data_type from information_schema.columns where table_name = 'sales' and column_name = 'qr';
