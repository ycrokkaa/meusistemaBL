-- Chute a gol que não entrou passa a dar XP. O valor fica em GANHOS_DE_XP, em site/js/regras.js.
alter table public.contagens add column chutes smallint not null default 0 check (chutes between 0 and 999); -- a gol, sem virar gol

-- mais_chutes é opcional: o site aberto numa versão antiga ainda chama sem ele.
drop function public.contar(uuid, uuid, int, int);
create function public.contar(pid uuid, jid uuid, mais_dribles int, mais_roubos int, mais_chutes int default 0) returns public.contagens
language sql volatile set search_path = '' as $$
  insert into public.contagens as c (partida_id, jogador_id, dribles, roubos, chutes)
  values (pid, jid, greatest(0, mais_dribles), greatest(0, mais_roubos), greatest(0, mais_chutes))
  on conflict (partida_id, jogador_id) do update
    set dribles = greatest(0, c.dribles + mais_dribles), roubos = greatest(0, c.roubos + mais_roubos), chutes = greatest(0, c.chutes + mais_chutes)
  returning *;
$$;
revoke all on function public.contar(uuid, uuid, int, int, int) from public, anon;
grant execute on function public.contar(uuid, uuid, int, int, int) to authenticated;

-- feitos ganha chutes. O resto é igual ao de antes.
create or replace function privado.feitos_da_ficha(fid uuid, cid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with jogos as (
    select p.id, p.fase, p.dados from public.partidas p where p.campanha_id = cid and p.encerrada_em is not null
  ), jogados as (
    select j.fase from jogos j where exists (
      select 1 from unnest(array['a', 'b']) lado
       where j.dados -> lado -> 'jogadores' @> jsonb_build_array(jsonb_build_object('id', fid)))
  ), gols as (
    select g from jogos j cross join lateral jsonb_array_elements(
      case when jsonb_typeof(j.dados -> 'gols') = 'array' then j.dados -> 'gols' else '[]' end) g
     where g -> 'contra' is distinct from 'true'
  ), contado as (
    select coalesce(sum(c.dribles), 0) as dribles, coalesce(sum(c.roubos), 0) as roubos, coalesce(sum(c.chutes), 0) as chutes
      from public.contagens c join jogos j on j.id = c.partida_id where c.jogador_id = fid
  )
  select jsonb_build_object(
    'partidas', (select count(*) from jogados),
    'fase1', (select count(*) from jogados where fase = 1),
    'gols', (select count(*) from gols where g ->> 'autor' = fid::text),
    'assistencias', (select count(*) from gols where g ->> 'assistencia' = fid::text),
    'dribles', c.dribles, 'roubos', c.roubos, 'chutes', c.chutes) from contado c;
$$;

-- Quem já tinha algo contado recebe o número novo. Ficha sem campanha fica como está.
update public.fichas set feitos = privado.feitos_da_ficha(id, campanha_id)
 where campanha_id is not null and feitos <> '{}';
