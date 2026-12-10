-- Acesso só para sócios (quem está em profiles), não para qualquer conta com login.
-- Defesa caso os sign-ups sejam reativados por engano.

-- security definer: lê profiles sem passar pelo RLS (evita recursão na policy de profiles).
create function public.is_partner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()))
$$;
revoke execute on function public.is_partner() from public, anon;
grant execute on function public.is_partner() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['settings','filaments','products','prints','sales','expenses'] loop
    execute format('drop policy "socios" on %I', t);
    execute format('create policy "socios" on %I for all to authenticated using (public.is_partner()) with check (public.is_partner())', t);
  end loop;
end $$;

-- profiles: só leitura na app; sócios adicionam-se no SQL Editor.
drop policy "socios" on profiles;
create policy "socios" on profiles for select to authenticated using (public.is_partner());
revoke insert, update, delete on profiles from authenticated;

revoke all on all tables in schema public from anon;
