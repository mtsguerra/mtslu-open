-- Custo de embalagem por produto (preenchido por vocês).
alter table products add column packaging_eur numeric not null default 0 check (packaging_eur >= 0);

-- Bambu A1 consome ~100 W em média com PLA (o 150 inicial era exagerado). Ajustável no ecrã Config.
update settings set printer_watts = 100 where printer_watts = 150;

-- Stock acompanha impressões criadas, corrigidas e apagadas (antes só descontava ao criar).
create or replace function consume_filament() returns trigger language plpgsql as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    update filaments set stock_g = stock_g + old.grams where id = old.filament_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    update filaments set stock_g = stock_g - new.grams where id = new.filament_id;
  end if;
  return null;
end $$;
drop trigger prints_consume on prints;
create trigger prints_consume after insert or update or delete on prints
  for each row execute function consume_filament();

-- Compra de filamento: soma ao stock, recalcula €/kg pela média ponderada e lança o gasto, tudo de uma vez.
create function buy_filament(p_filament bigint, p_grams numeric, p_eur numeric) returns void
language plpgsql as $$
begin
  if p_grams is null or p_grams <= 0 or p_eur is null or p_eur < 0 then
    raise exception 'Quantidade e preço têm de ser positivos';
  end if;
  update filaments set
    eur_per_kg = (greatest(stock_g, 0) * eur_per_kg / 1000 + p_eur) / (greatest(stock_g, 0) + p_grams) * 1000,
    stock_g = stock_g + p_grams
  where id = p_filament;
  if not found then raise exception 'Filamento não existe'; end if;
  insert into expenses (category, description, amount)
    select 'filamento', name || ' +' || p_grams || ' g', p_eur from filaments where id = p_filament and p_eur > 0;
end $$;
revoke execute on function buy_filament(bigint, numeric, numeric) from public, anon;
grant execute on function buy_filament(bigint, numeric, numeric) to authenticated;
