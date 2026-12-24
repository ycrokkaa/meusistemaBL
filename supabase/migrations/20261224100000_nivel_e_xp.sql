-- O que cada personagem fez nas partidas encerradas da campanha dele. O site transforma em XP e nível (site/js/regras.js).
-- Sempre recontado do zero: reabrir, corrigir ou apagar uma partida acerta o XP sozinho.
alter table public.fichas add column feitos jsonb not null default '{}'::jsonb; -- {gols, assistencias, dribles, roubos}
-- Sem grant de insert nem update: só as funções abaixo escrevem.

create function privado.feitos_da_ficha(fid uuid, cid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with jogos as (
    select p.id, p.dados from public.partidas p where p.campanha_id = cid and p.encerrada_em is not null
  ), gols as (
    select g from jogos j cross join lateral jsonb_array_elements(
      case when jsonb_typeof(j.dados -> 'gols') = 'array' then j.dados -> 'gols' else '[]' end) g
     where g -> 'contra' is distinct from 'true'
  )
  select jsonb_build_object(
    'gols', (select count(*) from gols where g ->> 'autor' = fid::text),
    'assistencias', (select count(*) from gols where g ->> 'assistencia' = fid::text),
    'dribles', (select coalesce(sum(c.dribles), 0) from public.contagens c join jogos j on j.id = c.partida_id where c.jogador_id = fid),
    'roubos', (select coalesce(sum(c.roubos), 0) from public.contagens c join jogos j on j.id = c.partida_id where c.jogador_id = fid));
$$;

create function privado.recontar_feitos(cid uuid) returns void
language sql volatile security definer set search_path = '' as $$
  update public.fichas f set feitos = n.feitos
    from (select x.id, privado.feitos_da_ficha(x.id, cid) as feitos from public.fichas x where x.campanha_id = cid) n
   where f.id = n.id and f.feitos is distinct from n.feitos
     -- Ao apagar a campanha, as partidas somem junto, mas o personagem fica com o que ganhou.
     and exists (select 1 from public.campanhas c where c.id = cid);
$$;

create function privado.partida_muda_feitos() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' and old.encerrada_em is not null or tg_op <> 'DELETE' and new.encerrada_em is not null then
    perform privado.recontar_feitos(coalesce(new.campanha_id, old.campanha_id));
  end if;
  return null;
end $$;
create trigger partida_muda_feitos after insert or update or delete on public.partidas
  for each row execute function privado.partida_muda_feitos();

create function privado.contagem_muda_feitos() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  select p.campanha_id into cid from public.partidas p where p.id = new.partida_id and p.encerrada_em is not null;
  if cid is not null then perform privado.recontar_feitos(cid); end if;
  return null;
end $$;
create trigger contagem_muda_feitos after insert or update on public.contagens
  for each row execute function privado.contagem_muda_feitos();

-- Em outra campanha valem as partidas dela. Quem só sai fica com o que tinha.
create function privado.campanha_muda_feitos() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.campanha_id is not null and new.campanha_id is distinct from old.campanha_id then
    new.feitos := privado.feitos_da_ficha(new.id, new.campanha_id);
  end if;
  return new;
end $$;
create trigger campanha_muda_feitos before update of campanha_id on public.fichas
  for each row execute function privado.campanha_muda_feitos();

-- O XP que o mestre dá ou tira à mão fica em dados.xpDoMestre, com a mesma trava do despertar.
create or replace function privado.conferir_despertar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  antes jsonb := '{}';
  camp  uuid  := new.campanha_id;
begin
  if tg_op = 'UPDATE' then
    antes := old.dados;
    camp := old.campanha_id;
  end if;
  -- auth.uid() nulo é o painel do Supabase, não alguém pelo site.
  if auth.uid() is null or privado.eh_mestre(camp) then return new; end if;
  if coalesce(new.dados -> 'despertar', '0') is distinct from coalesce(antes -> 'despertar', '0') then
    raise exception 'despertar_so_o_mestre' using errcode = 'insufficient_privilege';
  end if;
  if coalesce(new.dados -> 'xpDoMestre', '0') is distinct from coalesce(antes -> 'xpDoMestre', '0') then
    raise exception 'xp_so_o_mestre' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;

revoke all on function privado.feitos_da_ficha(uuid, uuid), privado.recontar_feitos(uuid), privado.partida_muda_feitos(),
  privado.contagem_muda_feitos(), privado.campanha_muda_feitos() from public, anon, authenticated;
