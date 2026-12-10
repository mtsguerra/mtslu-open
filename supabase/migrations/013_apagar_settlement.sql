-- A vista "settlement" deixou de ser usada: o acerto 50/50 é calculado na app (settle() em stats.ts, com testes).
drop view if exists public.settlement;

insert into public.migrations (name) values ('013_apagar_settlement') on conflict do nothing;

select name, applied_at from public.migrations order by name desc limit 3;
