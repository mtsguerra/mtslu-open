-- Foto grande de cada produto (1600 px, ~250 KB) no Storage; a miniatura continua em products.photo.
alter table products add column photo_full text; -- caminho no bucket "fotos"

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 2000000, array['image/jpeg']);

-- Bucket privado: só os sócios leem e escrevem (a app abre-as com links assinados).
create policy "socios fotos" on storage.objects for all to authenticated
  using (bucket_id = 'fotos' and public.is_partner())
  with check (bucket_id = 'fotos' and public.is_partner());
