-- Foto do personagem, já reduzida pelo site antes de salvar. Segue o acesso da ficha: só o dono e o mestre veem.
alter table public.fichas add column foto text
  check (foto ~ '^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$' and char_length(foto) <= 200000);
grant insert (foto), update (foto) on public.fichas to authenticated;
