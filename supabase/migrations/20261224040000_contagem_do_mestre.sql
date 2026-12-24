-- Dribles e roubos de bola por jogador em cada partida. Só o mestre lê e conta:
-- fica fora de partidas.dados porque os jogadores leem aquela tabela inteira.
create table public.contagens (
  partida_id uuid not null references public.partidas (id) on delete cascade,
  jogador_id uuid not null, -- o id que está em partidas.dados: de uma ficha ou de um personagem sem ficha
  dribles    smallint not null default 0 check (dribles between 0 and 999),
  roubos     smallint not null default 0 check (roubos between 0 and 999),
  primary key (partida_id, jogador_id)
);

create function privado.eh_mestre_da_partida(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.partidas p join public.campanhas c on c.id = p.campanha_id
    where p.id = pid and c.mestre_id = auth.uid()
  );
$$;
revoke all on function privado.eh_mestre_da_partida(uuid) from public, anon;
grant execute on function privado.eh_mestre_da_partida(uuid) to authenticated;

alter table public.contagens enable row level security;
revoke all on public.contagens from anon, authenticated;
grant select, insert, update on public.contagens to authenticated;

create policy "só o mestre lê a contagem" on public.contagens
  for select to authenticated using (privado.eh_mestre_da_partida(partida_id));
create policy "só o mestre começa a contagem" on public.contagens
  for insert to authenticated with check (privado.eh_mestre_da_partida(partida_id));
create policy "só o mestre muda a contagem" on public.contagens
  for update to authenticated using (privado.eh_mestre_da_partida(partida_id)) with check (privado.eh_mestre_da_partida(partida_id));

-- Soma no banco, e não na tela: cliques rápidos ou em dois aparelhos não se apagam. Número negativo desfaz.
create function public.contar(pid uuid, jid uuid, mais_dribles int, mais_roubos int) returns public.contagens
language sql volatile set search_path = '' as $$
  insert into public.contagens as c (partida_id, jogador_id, dribles, roubos)
  values (pid, jid, greatest(0, mais_dribles), greatest(0, mais_roubos))
  on conflict (partida_id, jogador_id) do update
    set dribles = greatest(0, c.dribles + mais_dribles), roubos = greatest(0, c.roubos + mais_roubos)
  returning *;
$$;
revoke all on function public.contar(uuid, uuid, int, int) from public, anon;
grant execute on function public.contar(uuid, uuid, int, int) to authenticated;
