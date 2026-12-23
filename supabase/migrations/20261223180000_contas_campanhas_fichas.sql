-- Base do site: contas, campanhas, participantes e fichas.
-- No Supabase: SQL Editor > New query > cole tudo > Run. Rode uma vez só.
--
-- Regra geral de acesso:
--   * quem cria a campanha é o mestre dela; os outros entram com o código;
--   * cada pessoa vê e edita as próprias fichas;
--   * o mestre vê e edita as fichas que estão na campanha dele;
--   * um jogador não vê a ficha de outro (podem ser adversários na partida).

-- As funções deste esquema servem às regras de acesso e não aparecem na API.
create schema privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated;

-- ============ TABELAS ============

create table public.perfis (
  id        uuid primary key references auth.users (id) on delete cascade,
  usuario   text not null unique check (usuario ~ '^[a-z0-9_]{3,20}$'),
  criado_em timestamptz not null default now()
);

create table public.campanhas (
  id        uuid primary key default gen_random_uuid(),
  mestre_id uuid not null default auth.uid() references public.perfis (id) on delete cascade,
  nome      text not null check (char_length(btrim(nome)) between 1 and 60),
  descricao text not null default '' check (char_length(descricao) <= 2000),
  codigo    text not null unique default upper(left(replace(gen_random_uuid()::text, '-', ''), 8)),
  criada_em timestamptz not null default now()
);
create index campanhas_mestre_idx on public.campanhas (mestre_id);

create table public.participantes (
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  jogador_id  uuid not null references public.perfis (id) on delete cascade,
  entrou_em   timestamptz not null default now(),
  primary key (campanha_id, jogador_id)
);
create index participantes_jogador_idx on public.participantes (jogador_id);

create table public.fichas (
  id            uuid primary key default gen_random_uuid(),
  dono_id       uuid not null default auth.uid() references public.perfis (id) on delete cascade,
  campanha_id   uuid references public.campanhas (id) on delete set null,
  nome          text not null check (char_length(btrim(nome)) between 1 and 60),
  numero        smallint check (numero between 0 and 99),
  anotacoes     text not null default '' check (char_length(anotacoes) <= 20000),
  dados         jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object'),  -- atributos, perícias e classe entram aqui
  criada_em     timestamptz not null default now(),
  atualizada_em timestamptz not null default now()
);
create index fichas_dono_idx on public.fichas (dono_id);
create index fichas_campanha_idx on public.fichas (campanha_id);

-- ============ CONTAS ============

-- O site pede só usuário e senha. Por trás, o Supabase recebe usuario@<domínio fixo>;
-- o nome de usuário é sempre a parte antes do @, para ninguém se passar por outra pessoa.
create function privado.criar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, usuario) values (new.id, split_part(new.email, '@', 1));
  return new;
end $$;

create trigger criar_perfil after insert on auth.users
  for each row execute function privado.criar_perfil();

-- ============ QUEM É QUEM ============

create function privado.eh_mestre(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.campanhas c where c.id = cid and c.mestre_id = auth.uid());
$$;

create function privado.participa(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select privado.eh_mestre(cid)
      or exists (select 1 from public.participantes p where p.campanha_id = cid and p.jogador_id = auth.uid());
$$;

-- As duas pessoas estão em alguma campanha juntas (como mestre ou jogador)?
create function privado.joga_comigo(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with membros as (
    select id as campanha_id, mestre_id as pessoa from public.campanhas
    union all
    select campanha_id, jogador_id from public.participantes
  )
  select exists (
    select 1 from membros eu join membros outro using (campanha_id)
    where eu.pessoa = auth.uid() and outro.pessoa = pid
  );
$$;

-- ============ REGRAS QUE VALEM PARA QUALQUER UM ============

-- Uma ficha só fica em campanha da qual o dono dela participa.
create function privado.conferir_ficha() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.campanha_id is not null
     and not exists (select 1 from public.campanhas c where c.id = new.campanha_id and c.mestre_id = new.dono_id)
     and not exists (select 1 from public.participantes p where p.campanha_id = new.campanha_id and p.jogador_id = new.dono_id)
  then
    raise exception 'dono_fora_da_campanha' using errcode = 'check_violation';
  end if;
  new.atualizada_em := clock_timestamp();
  return new;
end $$;

create trigger conferir_ficha before insert or update on public.fichas
  for each row execute function privado.conferir_ficha();

-- Quem sai da campanha leva as fichas junto: elas continuam na conta, sem campanha.
create function privado.soltar_fichas() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.fichas set campanha_id = null
   where dono_id = old.jogador_id and campanha_id = old.campanha_id;
  return old;
end $$;

create trigger soltar_fichas after delete on public.participantes
  for each row execute function privado.soltar_fichas();

-- ============ ACESSO ============

alter table public.perfis        enable row level security;
alter table public.campanhas     enable row level security;
alter table public.participantes enable row level security;
alter table public.fichas        enable row level security;

revoke all on public.perfis, public.campanhas, public.participantes, public.fichas from anon, authenticated;

-- O código fica de fora da leitura: só o mestre o recebe, pela função codigo_da_campanha.
grant select on public.perfis to authenticated;
grant select (id, mestre_id, nome, descricao, criada_em), insert (nome, descricao), update (nome, descricao), delete
  on public.campanhas to authenticated;
grant select, delete on public.participantes to authenticated;
grant select, delete, insert (nome, numero, anotacoes, dados, campanha_id), update (nome, numero, anotacoes, dados, campanha_id)
  on public.fichas to authenticated;

create policy "ver a si mesmo e quem joga comigo" on public.perfis
  for select to authenticated using (id = (select auth.uid()) or privado.joga_comigo(id));

create policy "ver as campanhas em que estou" on public.campanhas
  for select to authenticated using (mestre_id = (select auth.uid()) or privado.participa(id));
create policy "criar campanha como mestre" on public.campanhas
  for insert to authenticated with check (mestre_id = (select auth.uid()));
create policy "mestre edita a campanha" on public.campanhas
  for update to authenticated using (mestre_id = (select auth.uid())) with check (mestre_id = (select auth.uid()));
create policy "mestre apaga a campanha" on public.campanhas
  for delete to authenticated using (mestre_id = (select auth.uid()));

create policy "ver quem está na campanha" on public.participantes
  for select to authenticated using (privado.participa(campanha_id));
create policy "sair, ou o mestre tirar alguém" on public.participantes
  for delete to authenticated using (jogador_id = (select auth.uid()) or privado.eh_mestre(campanha_id));

create policy "dono e mestre veem a ficha" on public.fichas
  for select to authenticated using (dono_id = (select auth.uid()) or privado.eh_mestre(campanha_id));
create policy "criar a própria ficha" on public.fichas
  for insert to authenticated with check (dono_id = (select auth.uid()));
create policy "dono e mestre editam a ficha" on public.fichas
  for update to authenticated
  using (dono_id = (select auth.uid()) or privado.eh_mestre(campanha_id))
  with check (dono_id = (select auth.uid()) or privado.eh_mestre(campanha_id));
create policy "só o dono apaga a ficha" on public.fichas
  for delete to authenticated using (dono_id = (select auth.uid()));

-- ============ CÓDIGO DE CONVITE ============

create function public.codigo_da_campanha(cid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select c.codigo from public.campanhas c where c.id = cid and c.mestre_id = auth.uid();
$$;

-- Troca o código: quem tinha o antigo não entra mais.
create function public.trocar_codigo(cid uuid) returns text
language sql volatile security definer set search_path = '' as $$
  update public.campanhas c
     set codigo = upper(left(replace(gen_random_uuid()::text, '-', ''), 8))
   where c.id = cid and c.mestre_id = auth.uid()
  returning c.codigo;
$$;

-- Devolve a campanha em que a pessoa entrou, ou nulo se o código não existe.
create function public.entrar_na_campanha(cod text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  c public.campanhas;
begin
  select * into c from public.campanhas where codigo = upper(btrim(cod));
  if not found then return null; end if;
  if c.mestre_id <> auth.uid() then
    insert into public.participantes (campanha_id, jogador_id) values (c.id, auth.uid())
    on conflict do nothing;
  end if;
  return c.id;
end $$;

revoke all on all functions in schema privado from public, anon;
grant execute on function privado.eh_mestre(uuid), privado.participa(uuid), privado.joga_comigo(uuid) to authenticated;
revoke all on function public.codigo_da_campanha(uuid), public.trocar_codigo(uuid), public.entrar_na_campanha(text) from public, anon;
grant execute on function public.codigo_da_campanha(uuid), public.trocar_codigo(uuid), public.entrar_na_campanha(text) to authenticated;
