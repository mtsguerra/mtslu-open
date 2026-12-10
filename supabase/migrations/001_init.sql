-- mtslu: esquema inicial. Colar no Supabase > SQL Editor > Run (depois as migrações seguintes, por ordem).

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null
);

create table settings (
  id int primary key default 1 check (id = 1), -- linha única
  energy_eur_kwh numeric not null default 0.20,
  printer_watts numeric not null default 150
);
insert into settings default values;

create table filaments (
  id bigint generated always as identity primary key,
  name text not null,            -- ex: "PLA Basic Preto"
  material text not null default 'PLA',
  eur_per_kg numeric not null check (eur_per_kg >= 0),
  stock_g numeric not null default 0
);

create table products (
  id bigint generated always as identity primary key,
  name text not null,
  grams numeric not null check (grams > 0),
  print_minutes int not null check (print_minutes > 0),
  sale_price numeric not null check (sale_price >= 0),
  default_filament_id bigint references filaments,
  makerworld_url text,
  license text,                  -- ex: "CC BY", "CC BY-NC" (NC = não pode vender)
  active boolean not null default true
);

create table prints (
  id bigint generated always as identity primary key,
  product_id bigint references products,  -- null = teste/peça avulsa
  filament_id bigint not null references filaments,
  quantity int not null default 1 check (quantity > 0),
  grams numeric not null check (grams >= 0),     -- total gasto, inclui falhas
  minutes int not null check (minutes >= 0),
  success boolean not null default true,
  printed_by uuid not null default auth.uid() references profiles,
  printed_at timestamptz not null default now()
);

create table sales (
  id bigint generated always as identity primary key,
  product_id bigint not null references products,
  quantity int not null default 1 check (quantity > 0),
  unit_price numeric not null check (unit_price >= 0),
  fees numeric not null default 0 check (fees >= 0),  -- taxas, portes pagos por nós
  customer text,
  paid boolean not null default false,
  received_by uuid not null default auth.uid() references profiles, -- quem ficou com o dinheiro
  sold_at timestamptz not null default now()
);

create table expenses (
  id bigint generated always as identity primary key,
  category text not null check (category in ('filamento','energia','embalagem','portes','taxas','manutencao','equipamento','outro')),
  description text,
  amount numeric not null check (amount > 0),
  paid_by uuid not null default auth.uid() references profiles,
  spent_at timestamptz not null default now()
);

-- Impressão gasta filamento do stock (comprar filamento = editar stock_g + lançar despesa).
create function consume_filament() returns trigger language plpgsql as $$
begin
  update filaments set stock_g = stock_g - new.grams where id = new.filament_id;
  return new;
end $$;
create trigger prints_consume after insert on prints
  for each row execute function consume_filament();

-- Acerto 50/50 (base caixa): lucro = vendas pagas - taxas - despesas.
-- balance > 0: esta pessoa tem dinheiro a mais e deve transferir esse valor ao sócio.
create view settlement with (security_invoker = true) as
with per as (
  select p.id, p.name,
    coalesce((select sum(quantity*unit_price - fees) from sales s where s.received_by = p.id and s.paid), 0) as received,
    coalesce((select sum(amount) from expenses e where e.paid_by = p.id), 0) as paid
  from profiles p
)
select id, name, received, paid,
  (received - paid) - (sum(received - paid) over ()) / 2 as balance
from per;

-- Só utilizadores com login (só vocês dois: desligar sign-ups no painel).
do $$
declare t text;
begin
  foreach t in array array['profiles','settings','filaments','products','prints','sales','expenses'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "socios" on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- Expor ao Data API só para quem tem login (o projeto não concede acesso automático).
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
