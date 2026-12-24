-- "comBola" na classe: quantos metros o deslocamento muda ao conduzir a bola, no lugar da regra geral (-5, ou -2 em linha reta).
-- Os dois números são inteiros de -20 a 20: {"normal": 0, "reta": 0} é quem anda o deslocamento inteiro para qualquer lado.
alter table public.classes add constraint com_bola_valido check (
  case when dados ? 'comBola' then coalesce(
    jsonb_typeof(dados->'comBola') = 'object'
    and dados->'comBola' = jsonb_build_object('normal', dados->'comBola'->'normal', 'reta', dados->'comBola'->'reta')
    and jsonb_typeof(dados->'comBola'->'normal') = 'number' and dados->'comBola'->>'normal' ~ '^-?(1?\d|20)$'
    and jsonb_typeof(dados->'comBola'->'reta') = 'number' and dados->'comBola'->>'reta' ~ '^-?(1?\d|20)$', false)
  else true end);
