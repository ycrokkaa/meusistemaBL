-- Partidas, times das duas fases e anotações do mestre.
-- Só o mestre cria e muda; quem joga na campanha lê os times e as partidas.
-- A tabela de pontos e os elencos da 2ª fase não são gravados: o site calcula pelas partidas (site/js/fases.js).

create table public.times (
  id          uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  fase        smallint not null check (fase in (1, 2)),
  grupo       text not null default '' check (char_length(grupo) <= 40),
  nome        text not null check (char_length(btrim(nome)) between 1 and 40),
  jogadores   jsonb not null default '[]'::jsonb check (jsonb_typeof(jogadores) = 'array' and pg_column_size(jogadores) <= 20000), -- [{id, nome, numero, ficha}]
  criado_em   timestamptz not null default now(),
  unique (id, campanha_id, fase)
);
create index times_campanha_idx on public.times (campanha_id);

create table public.partidas (
  id            uuid primary key default gen_random_uuid(),
  campanha_id   uuid not null references public.campanhas (id) on delete cascade,
  fase          smallint not null check (fase in (1, 2)),
  time_a        uuid not null,
  time_b        uuid not null,
  dados         jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 60000), -- escalações, gols, destaque e quem foi roubado
  criada_em     timestamptz not null default now(),
  encerrada_em  timestamptz,
  atualizada_em timestamptz not null default now(),
  check (time_a <> time_b),
  -- Os dois times são desta campanha e desta fase. Time com partida não pode ser apagado.
  foreign key (time_a, campanha_id, fase) references public.times (id, campanha_id, fase),
  foreign key (time_b, campanha_id, fase) references public.times (id, campanha_id, fase)
);
create index partidas_campanha_idx on public.partidas (campanha_id);
create index partidas_time_a_idx on public.partidas (time_a, campanha_id, fase);
create index partidas_time_b_idx on public.partidas (time_b, campanha_id, fase);

-- 1ª etapa da 2ª fase: cada um sozinho contra o goleiro. Uma lista por campanha.
create table public.provas (
  campanha_id uuid primary key references public.campanhas (id) on delete cascade,
  resultados  jsonb not null default '[]'::jsonb check (jsonb_typeof(resultados) = 'array' and pg_column_size(resultados) <= 60000) -- [{id, nome, numero, ficha, gols, minuto}]
);

create table public.notas_do_mestre (
  campanha_id uuid primary key references public.campanhas (id) on delete cascade,
  texto       text not null default '' check (char_length(texto) <= 20000)
);

create function privado.carimbar_partida() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizada_em := clock_timestamp();
  return new;
end $$;
create trigger carimbar_partida before insert or update on public.partidas
  for each row execute function privado.carimbar_partida();
revoke all on function privado.carimbar_partida() from public, anon;

alter table public.times           enable row level security;
alter table public.partidas        enable row level security;
alter table public.provas          enable row level security;
alter table public.notas_do_mestre enable row level security;

revoke all on public.times, public.partidas, public.provas, public.notas_do_mestre from anon, authenticated;

grant select, delete, insert (campanha_id, fase, grupo, nome, jogadores), update (grupo, nome, jogadores)
  on public.times to authenticated;
grant select, delete, insert (campanha_id, fase, time_a, time_b, dados), update (dados, encerrada_em)
  on public.partidas to authenticated;
grant select, insert (campanha_id, resultados), update (campanha_id, resultados) on public.provas to authenticated;
grant select, insert (campanha_id, texto), update (campanha_id, texto) on public.notas_do_mestre to authenticated;

create policy "quem está na campanha vê os times" on public.times
  for select to authenticated using (privado.participa(campanha_id));
create policy "mestre cria time" on public.times
  for insert to authenticated with check (privado.eh_mestre(campanha_id));
create policy "mestre edita time" on public.times
  for update to authenticated using (privado.eh_mestre(campanha_id)) with check (privado.eh_mestre(campanha_id));
create policy "mestre apaga time" on public.times
  for delete to authenticated using (privado.eh_mestre(campanha_id));

create policy "quem está na campanha vê as partidas" on public.partidas
  for select to authenticated using (privado.participa(campanha_id));
create policy "mestre cria partida" on public.partidas
  for insert to authenticated with check (privado.eh_mestre(campanha_id));
create policy "mestre edita partida" on public.partidas
  for update to authenticated using (privado.eh_mestre(campanha_id)) with check (privado.eh_mestre(campanha_id));
create policy "mestre apaga partida" on public.partidas
  for delete to authenticated using (privado.eh_mestre(campanha_id));

create policy "quem está na campanha vê a prova" on public.provas
  for select to authenticated using (privado.participa(campanha_id));
create policy "mestre cria a prova" on public.provas
  for insert to authenticated with check (privado.eh_mestre(campanha_id));
create policy "mestre edita a prova" on public.provas
  for update to authenticated using (privado.eh_mestre(campanha_id)) with check (privado.eh_mestre(campanha_id));

create policy "só o mestre lê as notas" on public.notas_do_mestre
  for select to authenticated using (privado.eh_mestre(campanha_id));
create policy "só o mestre cria as notas" on public.notas_do_mestre
  for insert to authenticated with check (privado.eh_mestre(campanha_id));
create policy "só o mestre edita as notas" on public.notas_do_mestre
  for update to authenticated using (privado.eh_mestre(campanha_id)) with check (privado.eh_mestre(campanha_id));
