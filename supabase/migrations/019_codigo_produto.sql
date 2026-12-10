-- Código do produto para o código das vendas (ex. SÓ em VA-SÓ-0012). É criado uma vez, a partir das iniciais do nome
-- (mesma regra que initials() em Products.tsx), e mudar o nome depois não o altera. Pode correr outra vez sem erro.
alter table public.products add column if not exists code text;

create or replace function public.product_initials(n text) returns text language sql immutable as $$
  select coalesce(nullif(upper(string_agg(left(w, 1), '' order by i)), ''), upper(left(n, 1)))
  from (select w, i from regexp_split_to_table(trim(n), '\s+') with ordinality t(w, i)
        where length(w) > 2 or left(w, 1) ~ '^[[:upper:]]' order by i limit 2) x
$$;

create or replace function public.product_code() returns trigger language plpgsql as $$
begin
  if new.code is null or new.code = '' then new.code := public.product_initials(new.name); end if;
  return new;
end $$;

drop trigger if exists products_code on public.products;
create trigger products_code before insert on public.products for each row execute function public.product_code();

update public.products set code = public.product_initials(name) where code is null;

insert into public.migrations (name) values ('019_codigo_produto') on conflict do nothing;

select id, name, code from public.products order by id;
