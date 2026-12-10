-- Embalagem: uma por envio, não uma por peça. Uma venda (ou um lote, que só leva a embalagem na primeira linha)
-- gasta 1 embalagem, seja qual for a quantidade. O stock desce logo que a embalagem é escolhida (na venda ou ao enviar)
-- e volta quando se troca, se tira ou se apaga a venda. Pode correr outra vez sem erro.
create or replace function public.consume_packaging() returns trigger language plpgsql as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and old.packaging_id is not null then
    update public.packagings set stock = stock + 1 where id = old.packaging_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.packaging_id is not null then
    update public.packagings set stock = stock - 1 where id = new.packaging_id;
  end if;
  return null;
end $$;

insert into public.migrations (name) values ('021_embalagem_uma_por_envio') on conflict do nothing;

select (select count(*) from public.sales where packaging_id is not null) vendas_com_embalagem, prosrc like '%stock - 1%' uma_por_envio
from pg_proc where proname = 'consume_packaging';
