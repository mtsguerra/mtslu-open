-- Foto do produto: miniatura JPEG pequena, já reduzida no telemóvel.
alter table products add column photo text check (photo is null or (photo like 'data:image/%' and length(photo) < 300000));
-- Por onde se vendeu.
alter table sales add column channel text not null default 'Vinted';
