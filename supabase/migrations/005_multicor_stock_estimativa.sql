-- Multicor (AMS): "uses" = lista de {f: filamento, g: gramas}. Vazia = uma cor só (como antes).
-- No produto os gramas são por peça; na impressão são o total gasto.
alter table products add column uses jsonb not null default '[]' check (jsonb_typeof(uses) = 'array');
alter table prints add column uses jsonb not null default '[]' check (jsonb_typeof(uses) = 'array');
-- Acerto das peças prontas (ex.: feitas antes da app); não mexe no filamento.
alter table products add column stock_adjust int not null default 0;
-- Preço da luz ainda por confirmar: a app marca os custos com *.
alter table settings add column energy_estimated boolean not null default true;

create or replace function use_filament(p_filament bigint, p_grams numeric, p_uses jsonb) returns void
language plpgsql as $$
declare u jsonb;
begin
  if jsonb_array_length(p_uses) = 0 then
    update filaments set stock_g = stock_g - p_grams where id = p_filament;
    return;
  end if;
  for u in select * from jsonb_array_elements(p_uses) loop
    update filaments set stock_g = stock_g - sign(p_grams) * (u->>'g')::numeric where id = (u->>'f')::bigint;
    if not found then raise exception 'Filamento não existe'; end if;
  end loop;
end $$;

create or replace function consume_filament() returns trigger language plpgsql as $$
begin
  -- gramas negativos = repor o que a linha antiga tinha gasto
  if tg_op in ('UPDATE', 'DELETE') then perform use_filament(old.filament_id, -old.grams, old.uses); end if;
  if tg_op in ('INSERT', 'UPDATE') then perform use_filament(new.filament_id, new.grams, new.uses); end if;
  return null;
end $$;

revoke execute on function use_filament(bigint, numeric, jsonb) from public, anon;
grant execute on function use_filament(bigint, numeric, jsonb) to authenticated;
