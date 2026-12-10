-- Descrição curta nas impressões: testes e falhas registados no ecrã Filamento ("calibração da mesa", "descolou a meio").
alter table public.prints add column if not exists note text;

insert into public.migrations (name) values ('015_nota_impressao') on conflict do nothing;

select name, applied_at from public.migrations order by name desc limit 2;
