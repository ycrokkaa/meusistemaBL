-- "desativada": true esconde a classe de quem vai escolher. Quem já usa continua com ela.
alter table public.classes add constraint desativada_valido check (not dados ? 'desativada' or dados->'desativada' = 'true'::jsonb);
