-- "sorteio" { bonus, minimo } numa habilidade da classe: ao usar, a ficha sorteia um atributo e a duração, de no mínimo "minimo" turnos.
-- A lista de sorteios precisa ser igual à lista dos que estão certos.
alter table public.classes add constraint sorteio_valido check (
  jsonb_path_query_array(dados, '$.habilidades[*].sorteio') = jsonb_path_query_array(dados, '$.habilidades[*].sorteio ? (
    @.bonus.type() == "number" && @.bonus >= 1 && @.bonus <= 20 && @.bonus % 1 == 0
    && @.minimo.type() == "number" && @.minimo >= 1 && @.minimo <= 6 && @.minimo % 1 == 0)'));

-- Só acrescenta o campo: textos e custos são editados pelo site.
update public.classes c set dados = jsonb_set(c.dados, '{habilidades}', (
  select jsonb_agg(case when h->>'nome' = 'Modo Aleatório' then h || '{"sorteio": {"bonus": 3, "minimo": 2}}' else h end order by n)
    from jsonb_array_elements(c.dados->'habilidades') with ordinality t(h, n)))
 where c.slug = '11-heroi';
