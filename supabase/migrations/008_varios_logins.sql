-- Vários emails para o mesmo sócio: cada login extra aponta para um perfil existente.
create table public.logins (
  user_id uuid primary key references auth.users on delete cascade,
  profile_id uuid not null references public.profiles on delete cascade
);
alter table public.logins enable row level security; -- sem policies: só se mexe no SQL
revoke all on public.logins from anon, authenticated;

-- Perfil de quem tem a sessão: o do login extra, senão o próprio id.
create function public.me() returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce((select profile_id from public.logins where user_id = (select auth.uid())), (select auth.uid()))
$$;
revoke execute on function public.me() from public, anon;
grant execute on function public.me() to authenticated;

create or replace function public.is_partner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = public.me())
$$;

alter table prints alter column printed_by set default public.me();
alter table sales alter column received_by set default public.me();
alter table expenses alter column paid_by set default public.me();
