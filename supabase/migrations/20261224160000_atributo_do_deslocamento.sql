-- "deslocamento" na classe: {"atributo": "agilidade"} troca a Velocidade por outro atributo na conta do deslocamento.
alter table public.classes add constraint deslocamento_valido check (
  case when dados ? 'deslocamento' then coalesce(
    dados->'deslocamento' = jsonb_build_object('atributo', dados->'deslocamento'->'atributo')
    and dados->'deslocamento'->>'atributo' in ('potencia','tecnica','velocidade','agilidade','presenca','conhecimento'), false)
  else true end);
