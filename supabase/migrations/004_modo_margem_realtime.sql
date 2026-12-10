-- Modo de trabalho (stock = imprime para stock; order = a venda gera a impressão), margem alvo,
-- limiar de filamento baixo e atualização em tempo real entre os dois telemóveis.
alter table settings add column mode text not null default 'stock' check (mode in ('stock', 'order'));
alter table settings add column target_margin numeric not null default 0.4 check (target_margin >= 0 and target_margin < 1);
alter table settings add column low_stock_g numeric not null default 200 check (low_stock_g >= 0);

-- Realtime respeita o RLS: só utilizadores com login recebem eventos.
alter publication supabase_realtime add table filaments, products, prints, sales, expenses, settings;
