-- Token que a pessoa já trouxe pronto de outro site. Nulo quer dizer "o montado aqui". Mesmo acesso das fotos.
-- O limite é maior que o delas porque a imagem guarda o fundo transparente.
alter table public.fichas
  add column token_pronto text check (token_pronto ~ '^data:image/(webp|png);base64,[A-Za-z0-9+/=]+$' and char_length(token_pronto) <= 700000);
grant insert (token_pronto), update (token_pronto) on public.fichas to authenticated;
