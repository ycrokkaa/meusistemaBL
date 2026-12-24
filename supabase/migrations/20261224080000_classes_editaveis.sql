-- As classes saem do arquivo do site e passam para o banco. Quem está em privado.editores muda pela tela Classes.

create table privado.editores (usuario_id uuid primary key references public.perfis (id) on delete cascade);
revoke all on privado.editores from public, anon, authenticated;

create function public.edita_classes() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from privado.editores e where e.usuario_id = (select auth.uid()));
$$;
revoke all on function public.edita_classes() from public, anon;
grant execute on function public.edita_classes() to authenticated;

-- O slug liga a ficha à classe e dá nome à imagem: não muda, mesmo que o nome mude.
create table public.classes (
  slug          text primary key check (slug ~ '^[a-z0-9-]{1,80}$'),
  ordem         int not null, -- na lista do site
  dados         jsonb not null,
  atualizada_em timestamptz not null default now()
);
create unique index classes_nome_idx on public.classes (lower(btrim(dados->>'nome')));

-- Como a classe era antes de cada mudança, para poder voltar.
create table public.classes_historico (
  id     bigint generated always as identity primary key,
  slug   text not null references public.classes (slug) on delete cascade,
  dados  jsonb not null,
  mudou_em timestamptz not null default clock_timestamp()
);
create index classes_historico_slug_idx on public.classes_historico (slug, id desc);

alter table public.classes enable row level security;
alter table public.classes_historico enable row level security;
revoke all on public.classes, public.classes_historico from anon, authenticated;
grant select on public.classes to anon, authenticated;
grant update (dados) on public.classes to authenticated;
grant select on public.classes_historico to authenticated;
create policy "todos leem as classes" on public.classes for select to anon, authenticated using (true);
create policy "só quem edita muda" on public.classes for update to authenticated
  using ((select public.edita_classes())) with check ((select public.edita_classes()));
create policy "só quem edita vê o histórico" on public.classes_historico for select to authenticated
  using ((select public.edita_classes()));

-- { "id": número } com ids conhecidos e valores dentro do limite.
create function privado.pontos_certos(pontos jsonb, ids text[], maximo int) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(pontos) is distinct from 'object' then false else not exists (
    select 1 from jsonb_each(pontos) p
     where p.key <> all (ids) or not case when jsonb_typeof(p.value) = 'number'
       then p.value::numeric between 1 and maximo and p.value::numeric % 1 = 0 else false end) end;
$$;

-- Uma classe com defeito quebraria a ficha de todos, então o banco confere tudo, também quando a mudança vem do painel do Supabase.
create function privado.conferir_classe() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  atributos constant text[] := array['potencia','tecnica','velocidade','agilidade','presenca','conhecimento'];
  pericias  constant text[] := array['corpo','cabeceio','chute','pontaria','dominio','passe','drible','intuicao','corrida','furtividade','roubo',
    'carrinho','acrobacia','reflexo','defesa','percepcao','intimidacao','diplomacia','enganacao','visao','mira','estrela','predar'];
  d     jsonb := new.dados;
  b     jsonb := new.dados->'bonusDaPassiva';
  parte jsonb;
  h     jsonb;
  velha jsonb;
  prontas jsonb := '[]';
  nomes text[];
begin
  if tg_op = 'UPDATE' then
    if new.slug <> old.slug then raise exception 'classe_invalida:o slug não muda'; end if;
    if new.dados = old.dados then return old; end if;
  end if;

  if jsonb_typeof(d) is distinct from 'object' then raise exception 'classe_invalida:dados precisa ser um objeto'; end if;
  if jsonb_typeof(d->'nome') is distinct from 'string' or char_length(btrim(d->>'nome')) not between 1 and 60 then
    raise exception 'classe_invalida:o nome precisa ter de 1 a 60 letras'; end if;
  if jsonb_typeof(d->'passiva') is distinct from 'string' or char_length(d->>'passiva') > 3000 then
    raise exception 'classe_invalida:a passiva precisa ser um texto de até 3000 letras'; end if;
  if not privado.pontos_certos(d->'atributos', atributos, 20) then
    raise exception 'classe_invalida:os atributos vão de 1 a 20'; end if;
  if not privado.pontos_certos(d->'pericias', pericias, 20) then
    raise exception 'classe_invalida:as perícias vão de 1 a 20'; end if;
  if d ? 'livres' and not privado.pontos_certos(jsonb_build_object('n', d->'livres'), array['n'], 20) then
    raise exception 'classe_invalida:as perícias livres vão de 1 a 20'; end if;

  if b is not null then
    if jsonb_typeof(b) <> 'object' or (b - array['pericias','escolher','comMinimo']) <> '{}' then
      raise exception 'classe_invalida:bônus da passiva com formato errado'; end if;
    if b ? 'pericias' and not privado.pontos_certos(b->'pericias', pericias, 20) then
      raise exception 'classe_invalida:o bônus da passiva vai de 1 a 20'; end if;
    foreach parte in array array[b->'escolher', b->'comMinimo'] loop
      continue when parte is null;
      if not privado.pontos_certos(parte - 'de', array['quantas','bonus','porDespertar','minimo'], 20) or not parte ? 'bonus' then
        raise exception 'classe_invalida:os números do bônus da passiva vão de 1 a 20'; end if;
      if parte ? 'de' and (jsonb_typeof(parte->'de') <> 'array'
        or exists (select 1 from jsonb_array_elements(parte->'de') x where jsonb_typeof(x) <> 'string' or (x #>> '{}') <> all (pericias))) then
        raise exception 'classe_invalida:perícia desconhecida no bônus da passiva'; end if;
    end loop;
    if b ? 'escolher' and not b->'escolher' ? 'quantas' or b ? 'comMinimo' and not (b->'comMinimo' ? 'minimo' and b->'comMinimo' ? 'de') then
      raise exception 'classe_invalida:falta um número no bônus da passiva'; end if;
  end if;

  if jsonb_typeof(d->'habilidades') is distinct from 'array' or jsonb_array_length(d->'habilidades') > 30 then
    raise exception 'classe_invalida:habilidades precisa ser uma lista de até 30'; end if;
  for h in select * from jsonb_array_elements(d->'habilidades') loop
    if jsonb_typeof(h) <> 'object' or jsonb_typeof(h->'nome') is distinct from 'string' or char_length(btrim(h->>'nome')) not between 1 and 80
      or jsonb_typeof(h->'efeito') is distinct from 'string' or char_length(h->>'efeito') > 2000
      or jsonb_typeof(h->'custo') is distinct from 'string' or h->>'custo' !~ '^\d{1,2}(/\d{1,2})*$' or char_length(h->>'custo') > 20 then
      raise exception 'classe_invalida:cada habilidade precisa de nome, custo (9 ou 9/11) e efeito'; end if;
    -- O id fica igual quando o nome muda. "antes" guarda os nomes que ela já teve: é por eles que a ficha pronta a reconhece.
    if coalesce(h->>'id', '') = '' then h := h || jsonb_build_object('id', gen_random_uuid()); end if;
    velha := null;
    if tg_op = 'UPDATE' then
      select x into velha from jsonb_array_elements(old.dados->'habilidades') x where x->>'id' = h->>'id';
    end if;
    select array_agg(distinct n) into nomes from (
      select jsonb_array_elements_text(coalesce(h->'antes', '[]')) n
      union select jsonb_array_elements_text(coalesce(velha->'antes', '[]')) union select velha->>'nome') t
     where n is not null and n <> h->>'nome';
    h := h - 'antes';
    if nomes is not null then h := h || jsonb_build_object('antes', to_jsonb(nomes)); end if;
    prontas := prontas || jsonb_build_array(h);
  end loop;
  if exists (select 1 from jsonb_array_elements(prontas) x group by lower(btrim(x->>'nome')) having count(*) > 1)
    or exists (select 1 from jsonb_array_elements(prontas) x group by x->>'id' having count(*) > 1) then
    raise exception 'classe_invalida:há duas habilidades com o mesmo nome'; end if;
  if exists (select 1 from jsonb_array_elements(prontas) x, jsonb_array_elements(prontas) y
              where x->>'id' <> y->>'id' and coalesce(y->'antes', '[]') ? (x->>'nome')) then
    raise exception 'classe_invalida:um dos nomes já foi de outra habilidade desta classe, e as fichas se confundiriam. Use um nome diferente'; end if;

  new.dados := jsonb_set(d, '{habilidades}', prontas);
  new.atualizada_em := clock_timestamp();
  if tg_op = 'UPDATE' then
    insert into public.classes_historico (slug, dados) values (old.slug, old.dados);
    -- As fichas guardam o nome da classe.
    if new.dados->>'nome' <> old.dados->>'nome' then
      update public.fichas f set dados = jsonb_set(f.dados, '{classe}', new.dados->'nome') where f.dados->>'classeSlug' = new.slug;
    end if;
  end if;
  return new;
end $$;
revoke all on function privado.conferir_classe(), privado.pontos_certos(jsonb, text[], int) from public, anon, authenticated;
create trigger conferir_classe before insert or update on public.classes
  for each row execute function privado.conferir_classe();

-- Trocar só o nome da classe não é trocar de classe: quem já a tem não é barrado.
create or replace function privado.conferir_repetida() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  mestre  uuid;
  entrou  boolean := tg_op = 'INSERT' or new.campanha_id is distinct from old.campanha_id;
  slug_   text := nullif(new.dados->>'classeSlug', '');
  classe_ text := nullif(lower(btrim(new.dados->>'classe')), '');
  numero_mudou boolean := entrou or new.numero is distinct from old.numero;
  classe_mudou boolean := entrou or new.dados->>'classeSlug' is distinct from old.dados->>'classeSlug'
                                 or slug_ is null and new.dados->>'classe' is distinct from old.dados->>'classe';
begin
  -- auth.uid() nulo é o painel do Supabase, não alguém pelo site.
  if new.campanha_id is null or auth.uid() is null or not (numero_mudou or classe_mudou) then return new; end if;
  select c.mestre_id into mestre from public.campanhas c where c.id = new.campanha_id;
  if mestre in (new.dono_id, auth.uid()) then return new; end if;

  -- Uma gravação por vez na campanha: dois jogadores não pegam a mesma classe no mesmo instante.
  perform pg_advisory_xact_lock(hashtextextended(new.campanha_id::text, 0));
  if numero_mudou and exists (
    select 1 from public.fichas f
     where f.campanha_id = new.campanha_id and f.id <> new.id and f.dono_id <> mestre and f.numero = new.numero
  ) then
    raise exception 'numero_repetido:%', new.numero using errcode = 'unique_violation';
  end if;
  if classe_mudou and exists (
    select 1 from public.fichas f
     where f.campanha_id = new.campanha_id and f.id <> new.id and f.dono_id <> mestre
       and (f.dados->>'classeSlug' = slug_ or lower(btrim(f.dados->>'classe')) = classe_)
  ) then
    raise exception 'classe_repetida:%', btrim(new.dados->>'classe') using errcode = 'unique_violation';
  end if;
  return new;
end $$;

-- Na campanha, a marca muda também quando uma classe muda.
create or replace function public.novidades(cid uuid default null) returns text
language sql stable security invoker set search_path = '' as $$
  select md5(concat_ws('|',
    (select string_agg(concat_ws(',', c.id, c.nome, c.descricao), ';' order by c.id) from public.campanhas c where cid is null or c.id = cid),
    (select string_agg(concat_ws(',', f.id, f.atualizada_em), ';' order by f.id) from public.fichas f
      where case when cid is null then f.dono_id = (select auth.uid()) else f.campanha_id = cid end),
    'p', (select string_agg(p.jogador_id::text, ';' order by p.jogador_id) from public.participantes p where p.campanha_id = cid),
    't', (select string_agg(t::text, ';' order by t.id) from public.times t where t.campanha_id = cid),
    'j', (select string_agg(concat_ws(',', j.id, j.atualizada_em), ';' order by j.id) from public.partidas j where j.campanha_id = cid),
    'r', (select r.resultados::text from public.provas r where r.campanha_id = cid),
    'n', (select string_agg(n::text, ';' order by n.partida_id, n.jogador_id) from public.contagens n
           join public.partidas j on j.id = n.partida_id where j.campanha_id = cid),
    'k', (select string_agg(concat_ws(',', k.slug, k.nome), ';' order by k.slug, k.nome) from public.classes_pegas(cid) k),
    'c', (select max(c.atualizada_em) from public.classes c where cid is not null)));
$$;
