-- Códigos de produto únicos: se as iniciais já existirem, junta um número (SC, SC2, SC3…). O índice único garante-o
-- mesmo com dois produtos criados ao mesmo tempo (um deles falha e volta-se a gravar). Pode correr outra vez sem erro.
create or replace function public.free_product_code(base text) returns text language plpgsql stable as $$
declare c text := base; n int := 1;
begin
  while exists (select 1 from public.products where code = c) loop n := n + 1; c := base || n; end loop;
  return c;
end $$;

create or replace function public.product_code() returns trigger language plpgsql as $$
begin
  if new.code is null or new.code = '' then new.code := public.free_product_code(public.product_initials(new.name)); end if;
  return new;
end $$;

create unique index if not exists products_code_unique on public.products (code);

insert into public.migrations (name) values ('020_codigo_produto_unico') on conflict do nothing;

-- confirmação: SC já existe, por isso o próximo com essas iniciais seria SC2
select id, name, code, public.free_product_code(code) proximo_igual from public.products order by id;
