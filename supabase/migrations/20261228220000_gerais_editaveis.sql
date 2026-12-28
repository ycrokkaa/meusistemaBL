-- As habilidades gerais saem do código do site e passam para o banco. Quem edita as classes (privado.editores) muda pela tela Editar gerais.

-- Uma linha só, com a lista inteira: [{ id, nome, custo, efeito, anteriores }].
create table public.habilidades_gerais (
  id            boolean primary key default true check (id),
  lista         jsonb not null,
  atualizada_em timestamptz not null default now()
);

-- Como a lista era antes de cada mudança, para poder voltar.
create table public.habilidades_gerais_historico (
  id       bigint generated always as identity primary key,
  lista    jsonb not null,
  mudou_em timestamptz not null default clock_timestamp()
);

alter table public.habilidades_gerais enable row level security;
alter table public.habilidades_gerais_historico enable row level security;
revoke all on public.habilidades_gerais, public.habilidades_gerais_historico from anon, authenticated;
grant select on public.habilidades_gerais to anon, authenticated;
grant update (lista) on public.habilidades_gerais to authenticated;
grant select on public.habilidades_gerais_historico to authenticated;
create policy "todos leem as gerais" on public.habilidades_gerais for select to anon, authenticated using (true);
create policy "só quem edita muda" on public.habilidades_gerais for update to authenticated
  using ((select public.edita_classes())) with check ((select public.edita_classes()));
create policy "só quem edita vê o histórico" on public.habilidades_gerais_historico for select to authenticated
  using ((select public.edita_classes()));

-- { nome, custo, efeito } dentro dos limites.
create function privado.habilidade_certa(h jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(h) = 'object'
    and jsonb_typeof(h->'nome') = 'string' and char_length(btrim(h->>'nome')) between 1 and 80
    and jsonb_typeof(h->'efeito') = 'string' and char_length(h->>'efeito') <= 2000
    and jsonb_typeof(h->'custo') = 'string' and h->>'custo' ~ '^\d{1,2}(/\d{1,2})*$' and char_length(h->>'custo') <= 20, false);
$$;

-- Uma lista com defeito quebraria a ficha de todos, então o banco confere, também quando a mudança vem do painel do Supabase.
create function privado.conferir_gerais() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  h      jsonb;
  velha  jsonb;
  agora  jsonb;
  versoes jsonb;
  prontas jsonb := '[]';
begin
  if tg_op = 'UPDATE' and new.lista = old.lista then return old; end if;
  if jsonb_typeof(new.lista) is distinct from 'array' then raise exception 'gerais_invalidas:precisa ser uma lista'; end if;
  if jsonb_array_length(new.lista) not between 1 and 100 then raise exception 'gerais_invalidas:a lista vai de 1 a 100 habilidades'; end if;

  for h in select * from jsonb_array_elements(new.lista) loop
    if not privado.habilidade_certa(h) then
      raise exception 'gerais_invalidas:cada habilidade precisa de nome, custo (9 ou 9/11) e efeito'; end if;
    if jsonb_typeof(coalesce(h->'anteriores', '[]')) <> 'array' then
      raise exception 'gerais_invalidas:versões anteriores com formato errado'; end if;
    if exists (select 1 from jsonb_array_elements(coalesce(h->'anteriores', '[]')) x where not privado.habilidade_certa(x)) then
      raise exception 'gerais_invalidas:versões anteriores com formato errado'; end if;

    -- O id fica igual quando o nome muda. "anteriores" guarda tudo o que ela já foi: é assim que a ficha pronta a reconhece.
    if coalesce(h->>'id', '') = '' then h := h || jsonb_build_object('id', gen_random_uuid()); end if;
    agora := jsonb_build_object('nome', h->'nome', 'custo', h->'custo', 'efeito', h->'efeito');
    velha := null;
    if tg_op = 'UPDATE' then
      select x into velha from jsonb_array_elements(old.lista) x where x->>'id' = h->>'id';
    end if;
    select jsonb_agg(distinct v) into versoes from (
      select x v from jsonb_array_elements(coalesce(h->'anteriores', '[]')) x
      union all select x from jsonb_array_elements(coalesce(velha->'anteriores', '[]')) x
      union all select jsonb_build_object('nome', velha->'nome', 'custo', velha->'custo', 'efeito', velha->'efeito') where velha is not null) t
     where v <> agora;
    h := agora || jsonb_build_object('id', h->'id');
    if versoes is not null then h := h || jsonb_build_object('anteriores', versoes); end if;
    prontas := prontas || jsonb_build_array(h);
  end loop;
  if exists (select 1 from jsonb_array_elements(prontas) x group by lower(btrim(x->>'nome')) having count(*) > 1)
    or exists (select 1 from jsonb_array_elements(prontas) x group by x->>'id' having count(*) > 1) then
    raise exception 'gerais_invalidas:há duas habilidades com o mesmo nome'; end if;

  new.lista := prontas;
  new.atualizada_em := clock_timestamp();
  if tg_op = 'UPDATE' then insert into public.habilidades_gerais_historico (lista) values (old.lista); end if;
  return new;
end $$;
revoke all on function privado.conferir_gerais(), privado.habilidade_certa(jsonb) from public, anon, authenticated;
create trigger conferir_gerais before insert or update on public.habilidades_gerais
  for each row execute function privado.conferir_gerais();

-- As 30 que estavam no código. É só o ponto de partida: não use para atualizar um banco em uso.
insert into public.habilidades_gerais (lista) values ($gerais$[
 {
  "nome": "Chute direto simples",
  "custo": "4",
  "efeito": "+2 em chute ou pontaria, fora da vez, na hora em que você recebe um passe. +1 para cada passe seguido do time neste turno, até +2 a mais.",
  "anteriores": [
   {
    "nome": "Chute direto simples",
    "custo": "4",
    "efeito": "+2 em chute ou pontaria, fora da vez."
   }
  ]
 },
 {
  "nome": "Cavadinha",
  "custo": "4",
  "efeito": "+2 em enganação contra DT 20. Se passar, +3 em pontaria, e o goleiro é sorteado 2 vezes: vale o menor número.",
  "anteriores": [
   {
    "nome": "Cavadinha",
    "custo": "4",
    "efeito": "+2 em enganação. Se passar, +3 em pontaria."
   }
  ]
 },
 {
  "nome": "Domínio simples",
  "custo": "4",
  "efeito": "+1 dado em domínio. Se passar, você anda 3 m com a bola sem gastar ação.",
  "anteriores": [
   {
    "nome": "Domínio simples",
    "custo": "4",
    "efeito": "+1 dado em domínio."
   }
  ]
 },
 {
  "nome": "Toque leve",
  "custo": "4",
  "efeito": "Passe imediato a um aliado a 10 até 20 m, fora da vez, sem rolar: chega limpo, mas não dá bônus.",
  "anteriores": [
   {
    "nome": "Toque leve",
    "custo": "4",
    "efeito": "Passe imediato ao aliado próximo, fora da vez."
   },
   {
    "nome": "Toque leve",
    "custo": "4",
    "efeito": "Passe imediato a um aliado a 10 até 20 m, fora da vez."
   }
  ]
 },
 {
  "nome": "Passe longo",
  "custo": "5",
  "efeito": "+3 em passe, de 21 a 35 m, fora da vez. Os rivais a até 10 m de você não andam a metade nesse passe.",
  "anteriores": [
   {
    "nome": "Passe longo",
    "custo": "5",
    "efeito": "+3 em passe, de 60 a 120 m, fora da vez."
   },
   {
    "nome": "Passe longo",
    "custo": "5",
    "efeito": "+3 em passe, de 21 a 35 m, fora da vez."
   }
  ]
 },
 {
  "nome": "Triangulação",
  "custo": "6",
  "efeito": "3 jogadores: +4 em passe entre si. Se a bola passar pelos 3 no mesmo turno, o último tem +3 na próxima ação.",
  "anteriores": [
   {
    "nome": "Triangulação",
    "custo": "6",
    "efeito": "3 jogadores: +5 em passe entre si."
   },
   {
    "nome": "Triangulação",
    "custo": "6",
    "efeito": "3 jogadores: +4 em passe entre si."
   }
  ]
 },
 {
  "nome": "Defesa contra sorte",
  "custo": "6",
  "efeito": "Quando um rival chuta, escolha 2 números de 1 a 5. Se o goleiro sorteado for um deles, ele rola 1 dado a mais.",
  "anteriores": [
   {
    "nome": "Defesa contra sorte",
    "custo": "6",
    "efeito": "Escolhe 2 números na sorte."
   }
  ]
 },
 {
  "nome": "Bola giratória",
  "custo": "7",
  "efeito": "+3 em enganação e +3 em passe. Quem interceptar rola de novo e fica com o pior resultado.",
  "anteriores": [
   {
    "nome": "Bola giratória",
    "custo": "7",
    "efeito": "+3 em enganação, +3 em passe e segunda chance."
   }
  ]
 },
 {
  "nome": "Chute de calcanhar",
  "custo": "7",
  "efeito": "+2 em pontaria, e você não perde os 5 por estar marcado.",
  "anteriores": [
   {
    "nome": "Chute de calcanhar",
    "custo": "7",
    "efeito": "+5 em pontaria. Requer Chute direto."
   },
   {
    "nome": "Chute de calcanhar",
    "custo": "7",
    "efeito": "+4 em pontaria. Requer Chute direto."
   }
  ]
 },
 {
  "nome": "Poder de salto",
  "custo": "7",
  "efeito": "+4 em acrobacia. Você pode usar acrobacia para pular um carrinho ou um corpo a corpo.",
  "anteriores": [
   {
    "nome": "Poder de salto",
    "custo": "7",
    "efeito": "+6 em acrobacia."
   },
   {
    "nome": "Poder de salto",
    "custo": "7",
    "efeito": "+4 em acrobacia."
   }
  ]
 },
 {
  "nome": "Desarme rápido",
  "custo": "7",
  "efeito": "+4 em roubo de bola. Se roubar, pode passar na hora até 10 m, sem gastar ação.",
  "anteriores": [
   {
    "nome": "Desarme rápido",
    "custo": "7",
    "efeito": "+6 em roubo de bola."
   },
   {
    "nome": "Desarme rápido",
    "custo": "7",
    "efeito": "+4 em roubo de bola."
   }
  ]
 },
 {
  "nome": "Físico de diamante",
  "custo": "7",
  "efeito": "+4 em corpo a corpo. Você não cai nem é empurrado até o fim do turno.",
  "anteriores": [
   {
    "nome": "Físico de diamante",
    "custo": "7",
    "efeito": "+5 em corpo a corpo."
   },
   {
    "nome": "Físico de diamante",
    "custo": "7",
    "efeito": "+4 em corpo a corpo."
   }
  ]
 },
 {
  "nome": "Controle avançado",
  "custo": "7",
  "efeito": "+4 em domínio. Se passar, guarda +4 para usar em qualquer teste até o fim do próximo turno.",
  "anteriores": [
   {
    "nome": "Controle avançado",
    "custo": "7",
    "efeito": "+5 em domínio. Se passar, +5 na próxima."
   },
   {
    "nome": "Controle avançado",
    "custo": "7",
    "efeito": "+4 em domínio. Se passar, +4 na próxima."
   }
  ]
 },
 {
  "nome": "Shield Zone",
  "custo": "8",
  "efeito": "+6 em defesa e +1 dado para bloquear chute na sua grande área. Mesmo se falhar, o goleiro ganha +2.",
  "anteriores": [
   {
    "nome": "Shield Zone",
    "custo": "8",
    "efeito": "+10 de defesa física na área defensiva e +1 dado."
   },
   {
    "nome": "Shield Zone",
    "custo": "8",
    "efeito": "+6 de defesa física na área defensiva e +1 dado."
   }
  ]
 },
 {
  "nome": "Chute de precisão",
  "custo": "8",
  "efeito": "Escolha antes de rolar: +4 em chute ou pontaria, ou +6 no ângulo, mas se algum dado cair 1 a bola vai para fora.",
  "anteriores": [
   {
    "nome": "Chute de precisão",
    "custo": "8",
    "efeito": "+6 em chute ou pontaria."
   },
   {
    "nome": "Chute de precisão",
    "custo": "8",
    "efeito": "+4 em chute ou pontaria."
   }
  ]
 },
 {
  "nome": "Drible evasivo",
  "custo": "8",
  "efeito": "+4 em drible. Se passar, você anda 5 m para o lado ou para trás, e quem foi driblado não pode te acompanhar.",
  "anteriores": [
   {
    "nome": "Drible evasivo",
    "custo": "8",
    "efeito": "+6 em drible e deslocamento curto."
   },
   {
    "nome": "Drible evasivo",
    "custo": "8",
    "efeito": "+4 em drible e deslocamento curto."
   }
  ]
 },
 {
  "nome": "Passos sombrios",
  "custo": "9",
  "efeito": "+4 em furtividade, -4 para acharem você e +3 em qualquer teste na saída. Ao ficar furtivo, você se solta de quem te marca.",
  "anteriores": [
   {
    "nome": "Passos sombrios",
    "custo": "9",
    "efeito": "+5 em furtividade, -5 para acharem você e +3 em pontaria na saída."
   },
   {
    "nome": "Passos sombrios",
    "custo": "9",
    "efeito": "+4 em furtividade, -4 para acharem você e +3 em pontaria na saída."
   }
  ]
 },
 {
  "nome": "Mid air elástico",
  "custo": "9",
  "efeito": "+4 em drible ou acrobacia com a bola no ar: você dribla direto do passe alto, sem dominar.",
  "anteriores": [
   {
    "nome": "Mid air elástico",
    "custo": "9",
    "efeito": "+7 em drible."
   },
   {
    "nome": "Mid air elástico",
    "custo": "9",
    "efeito": "+5 em drible."
   }
  ]
 },
 {
  "nome": "Tesoura",
  "custo": "9",
  "efeito": "+5 em carrinho. Se falhar, você não fica caído.",
  "anteriores": [
   {
    "nome": "Tesoura",
    "custo": "9",
    "efeito": "+7 em carrinho."
   },
   {
    "nome": "Tesoura",
    "custo": "9",
    "efeito": "+5 em carrinho."
   }
  ]
 },
 {
  "nome": "Rabona",
  "custo": "9",
  "efeito": "+3 em enganação. Se passar, você escolhe depois se era chute, drible ou passe, com +4.",
  "anteriores": [
   {
    "nome": "Rabona",
    "custo": "9",
    "efeito": "+5 em enganação e +5 em pontaria ou drible."
   },
   {
    "nome": "Rabona",
    "custo": "9",
    "efeito": "+4 em enganação e +4 em pontaria ou drible."
   }
  ]
 },
 {
  "nome": "Golden Zone",
  "custo": "10",
  "efeito": "+4 em chute, pontaria ou cabeceio e +1 dado na sua área de gol, que cresce 3 m nesse chute.",
  "anteriores": [
   {
    "nome": "Golden Zone",
    "custo": "9",
    "efeito": "+7 em chute, pontaria ou cabeceio e +1 dado na área de gol."
   },
   {
    "nome": "Golden Zone",
    "custo": "9",
    "efeito": "+5 em chute, pontaria ou cabeceio e +1 dado na área de gol."
   }
  ]
 },
 {
  "nome": "Drible imóvel",
  "custo": "10",
  "efeito": "Parado com a bola, +4 em enganação. Se passar, o rival perde a reação. Se falhar, você ainda dribla com +4 em drible.",
  "anteriores": [
   {
    "nome": "Drible imóvel",
    "custo": "10",
    "efeito": "+6 em drible e enganação."
   },
   {
    "nome": "Drible imóvel",
    "custo": "10",
    "efeito": "+4 em drible e enganação."
   }
  ]
 },
 {
  "nome": "Emular arma",
  "custo": "10",
  "efeito": "Copia a última habilidade que alguém usou neste turno ou no anterior, com os bônus 2 menores. 2 usos por jogo.",
  "anteriores": [
   {
    "nome": "Emular arma",
    "custo": "10",
    "efeito": "Copia armas, 2 usos por jogo."
   }
  ]
 },
 {
  "nome": "Enfiada",
  "custo": "10",
  "efeito": "+4 em visão de jogo e +5 em passe. Se passar na visão de jogo, os rivais entre você e quem recebe contam como superados.",
  "anteriores": [
   {
    "nome": "Enfiada",
    "custo": "10",
    "efeito": "+5 em visão de jogo e +7 em passe."
   },
   {
    "nome": "Enfiada",
    "custo": "10",
    "efeito": "+4 em visão de jogo e +5 em passe."
   }
  ]
 },
 {
  "nome": "Passes chaves",
  "custo": "10",
  "efeito": "+4 em passe. O companheiro ganha +2 dados na próxima ação dele. Se ele tiver sucesso nela, você recupera 4 de fôlego. Em ação sem adversário, como correr, sucesso é tirar mais que o próprio deslocamento no teste de corrida.",
  "anteriores": [
   {
    "nome": "Passes chaves",
    "custo": "10",
    "efeito": "+6 em passe. O companheiro ganha +2 dados."
   },
   {
    "nome": "Passes chaves",
    "custo": "10",
    "efeito": "+4 em passe. O companheiro ganha +2 dados."
   },
   {
    "nome": "Passes chaves",
    "custo": "10",
    "efeito": "+4 em passe. O companheiro ganha +2 dados se finalizar. Se for gol, você recupera 4 de fôlego."
   }
  ]
 },
 {
  "nome": "Interceptação de mestre",
  "custo": "10",
  "efeito": "+5 em reflexo ou roubo de bola para interceptar. Se conseguir, domina sem teste e começa com 2 ações novas.",
  "anteriores": [
   {
    "nome": "Interceptação de mestre",
    "custo": "10",
    "efeito": "+7 em reflexo, domínio e roubo de bola."
   },
   {
    "nome": "Interceptação de mestre",
    "custo": "10",
    "efeito": "+5 em reflexo, domínio e roubo de bola."
   }
  ]
 },
 {
  "nome": "Chute estrondoso",
  "custo": "12",
  "efeito": "+4 em chute ou pontaria mesmo marcado. Rivais: -4 em reflexo. Se o goleiro defender, a bola rebate e sobra a até 10 m, na sorte.",
  "anteriores": [
   {
    "nome": "Chute estrondoso",
    "custo": "12",
    "efeito": "+6 em chute ou pontaria mesmo marcado. Rivais: -5 em reflexo. Goleiro: -5 em reflexo e -2 em defesa."
   },
   {
    "nome": "Chute estrondoso",
    "custo": "12",
    "efeito": "+4 em chute ou pontaria mesmo marcado. Rivais: -4 em reflexo. Goleiro: -4 em reflexo e -2 em defesa."
   }
  ]
 },
 {
  "nome": "Velocidade aumentada",
  "custo": "12",
  "efeito": "+5 em corrida e +5 em drible. Você pode driblar no meio da corrida, sem gastar outra ação.",
  "anteriores": [
   {
    "nome": "Velocidade aumentada",
    "custo": "12",
    "efeito": "+7 em corrida e +8 em drible."
   },
   {
    "nome": "Velocidade aumentada",
    "custo": "12",
    "efeito": "+5 em corrida e +5 em drible."
   }
  ]
 },
 {
  "nome": "Jogo aéreo",
  "custo": "12",
  "efeito": "+4 em acrobacia e +6 em cabeceio. Você cabeceia até passe ruim, sem domínio.",
  "anteriores": [
   {
    "nome": "Jogo aéreo",
    "custo": "12",
    "efeito": "+6 em acrobacia e +11 em cabeceio."
   },
   {
    "nome": "Jogo aéreo",
    "custo": "12",
    "efeito": "+4 em acrobacia e +6 em cabeceio."
   }
  ]
 },
 {
  "nome": "Técnica espacial de drible",
  "custo": "12",
  "efeito": "1 teste só, com +5 em drible, contra até 3 rivais no caminho. Você passa por quem perder.",
  "anteriores": [
   {
    "nome": "Técnica espacial de drible",
    "custo": "12",
    "efeito": "+8 em enganação ou drible."
   },
   {
    "nome": "Técnica espacial de drible",
    "custo": "12",
    "efeito": "+5 em enganação ou drible."
   }
  ]
 }
]$gerais$::jsonb);
