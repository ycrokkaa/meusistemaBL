-- "trocaDePericia" na classe: o jogador escolhe "quantas" perícias básicas e pode rolar a perícia "por" no lugar delas.
alter table public.classes add constraint troca_de_pericia_valida check (
  case when dados ? 'trocaDePericia' then coalesce(
    jsonb_typeof(dados->'trocaDePericia') = 'object'
    and dados->'trocaDePericia' = jsonb_build_object('quantas', dados->'trocaDePericia'->'quantas', 'por', dados->'trocaDePericia'->'por')
    and jsonb_typeof(dados->'trocaDePericia'->'quantas') = 'number' and dados->'trocaDePericia'->>'quantas' ~ '^([1-9]|1\d)$'
    and dados->'trocaDePericia'->>'por' in ('corpo','cabeceio','chute','pontaria','dominio','passe','drible','intuicao','corrida','furtividade','roubo',
      'carrinho','acrobacia','reflexo','defesa','percepcao','intimidacao','diplomacia','enganacao','visao'), false)
  else true end);

-- Só acrescenta o campo: o resto da classe é editado pelo site.
update public.classes set dados = dados || '{"trocaDePericia": {"quantas": 2, "por": "enganacao"}}' where slug = '10-atacante-controlador';
