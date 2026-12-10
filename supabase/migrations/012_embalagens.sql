-- Stock de embalagens. Cada produto escolhe a sua; cada venda registada no próprio dia desconta 1 por peça.
-- Pode correr outra vez sem erro.

create table if not exists public.packagings (
  id bigint generated always as identity primary key,
  name text not null,
  eur_each numeric not null default 0 check (eur_each >= 0),
  stock int not null default 0 -- pode ficar negativo se faltar registar uma compra
);
alter table public.packagings enable row level security;
drop policy if exists "socios" on public.packagings;
create policy "socios" on public.packagings for all to authenticated using (public.is_partner()) with check (public.is_partner());
revoke all on public.packagings from anon;

alter table public.products add column if not exists packaging_id bigint references public.packagings on delete set null;
-- Na venda fica a embalagem gasta (null = não gastou, ex.: vendas antigas), para apagar repor a certa.
alter table public.sales add column if not exists packaging_id bigint references public.packagings on delete set null;

-- packaging_eur (o custo que a app já usa) acompanha o preço da embalagem escolhida.
create or replace function public.product_packaging_eur() returns trigger language plpgsql as $$
begin
  if new.packaging_id is not null then
    select eur_each into new.packaging_eur from public.packagings where id = new.packaging_id;
  end if;
  return new;
end $$;
drop trigger if exists products_packaging_eur on public.products;
create trigger products_packaging_eur before insert or update on public.products
  for each row execute function public.product_packaging_eur();

create or replace function public.packaging_price_to_products() returns trigger language plpgsql as $$
begin
  update public.products set packaging_eur = new.eur_each where packaging_id = new.id and packaging_eur is distinct from new.eur_each;
  return null;
end $$;
drop trigger if exists packagings_price on public.packagings;
create trigger packagings_price after update on public.packagings
  for each row execute function public.packaging_price_to_products();

-- Stock acompanha vendas criadas, corrigidas e apagadas (como o filamento nas impressões).
create or replace function public.consume_packaging() returns trigger language plpgsql as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and old.packaging_id is not null then
    update public.packagings set stock = stock + old.quantity where id = old.packaging_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.packaging_id is not null then
    update public.packagings set stock = stock - new.quantity where id = new.packaging_id;
  end if;
  return null;
end $$;
drop trigger if exists sales_packaging on public.sales;
create trigger sales_packaging after insert or update or delete on public.sales
  for each row execute function public.consume_packaging();

-- Compra: soma ao stock, recalcula o €/un. pela média e lança o gasto, tudo de uma vez (como buy_filament).
create or replace function public.buy_packaging(p_packaging bigint, p_units int, p_eur numeric) returns void
language plpgsql as $$
begin
  if p_units is null or p_units <= 0 or p_eur is null or p_eur < 0 then
    raise exception 'Quantidade e preço têm de ser positivos';
  end if;
  update public.packagings set
    eur_each = round((greatest(stock, 0) * eur_each + p_eur) / (greatest(stock, 0) + p_units), 4),
    stock = stock + p_units
  where id = p_packaging;
  if not found then raise exception 'Embalagem não existe'; end if;
  insert into public.expenses (category, description, amount)
    select 'embalagem', name || ' +' || p_units || ' un.', p_eur from public.packagings where id = p_packaging and p_eur > 0;
end $$;
revoke execute on function public.buy_packaging(bigint, int, numeric) from public, anon;
grant execute on function public.buy_packaging(bigint, int, numeric) to authenticated;

-- Tempo real, como as outras tabelas (004).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'packagings') then
    alter publication supabase_realtime add table public.packagings;
  end if;
end $$;

insert into public.migrations (name) values ('012_embalagens') on conflict do nothing;

select name, applied_at from public.migrations order by name desc limit 3;
