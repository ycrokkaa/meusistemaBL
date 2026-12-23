-- Fotos próprias da carta e do token. Nulo quer dizer "a mesma do personagem". Mesmo limite e mesmo acesso da coluna foto.
alter table public.fichas
  add column foto_carta text check (foto_carta ~ '^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$' and char_length(foto_carta) <= 200000),
  add column foto_token text check (foto_token ~ '^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$' and char_length(foto_token) <= 200000);
grant insert (foto_carta, foto_token), update (foto_carta, foto_token) on public.fichas to authenticated;
