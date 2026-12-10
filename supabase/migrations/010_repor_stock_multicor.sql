-- Repõe o trigger multicor da 005. A 003 voltou a ser corrida a 2026-12-09 e trocou-o pela versão antiga,
-- que desconta tudo do filamento principal e ignora "uses".
create or replace function consume_filament() returns trigger language plpgsql as $$
begin
  -- gramas negativos = repor o que a linha antiga tinha gasto
  if tg_op in ('UPDATE', 'DELETE') then perform use_filament(old.filament_id, -old.grams, old.uses); end if;
  if tg_op in ('INSERT', 'UPDATE') then perform use_filament(new.filament_id, new.grams, new.uses); end if;
  return null;
end $$;
