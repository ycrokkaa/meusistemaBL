-- "escolher", no bônus da passiva, ganha quatro números opcionais (o que cada um faz está em site/js/regras.js).
-- Troca só a lista de nomes aceitos em conferir_classe; o resto da função fica como está.
do $$
declare
  antes  text := pg_get_functiondef('privado.conferir_classe()'::regprocedure);
  depois text := replace(antes, $a$array['quantas','bonus','porDespertar','minimo']$a$,
    $a$array['quantas','bonus','porDespertar','minimo','porNivel','bonusPorNivel','critico','somaDoCritico']$a$);
begin
  if depois = antes then raise exception 'conferir_classe mudou: a lista de números não foi achada'; end if;
  execute depois;
end $$;

-- Só acrescenta os números: o resto da classe é editado pelo site.
update public.classes
   set dados = jsonb_set(dados, '{bonusDaPassiva}', coalesce(dados->'bonusDaPassiva', '{}')
     || '{"escolher": {"quantas": 1, "bonus": 1, "porNivel": 1, "bonusPorNivel": 1, "critico": 19, "somaDoCritico": 5}}')
 where slug = '24-atacante-especializado';
