-- Produto rápido: cria-se só com link e foto; gramas, tempo e preço ficam para depois (null = falta).
alter table products
  alter column grams drop not null,
  alter column print_minutes drop not null,
  alter column sale_price drop not null;
-- Pasta para arrumar os produtos (texto livre; null = sem pasta).
alter table products add column folder text;
-- Link do álbum de fotos de cada sócio: {"<id do sócio>": "https://..."}.
alter table products add column albums jsonb not null default '{}' check (jsonb_typeof(albums) = 'object');
-- A coluna license fica na base de dados (sem uso na app) para não apagar dados.
