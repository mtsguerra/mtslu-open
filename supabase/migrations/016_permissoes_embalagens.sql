-- A 012 criou packagings sem dar acesso a authenticated: "permission denied for table packagings".
-- O RLS (is_partner) continua a filtrar. Pode correr outra vez sem erro.
grant select, insert, update, delete on public.packagings to authenticated;

insert into public.migrations (name) values ('016_permissoes_embalagens') on conflict do nothing;
select has_table_privilege('authenticated', 'public.packagings', 'insert') as pode_inserir;
