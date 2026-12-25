-- feitos ganha fase1: as partidas encerradas da 1ª fase que o personagem jogou.
-- Cada uma dá um treino na ficha (site/js/regras.js, TREINO).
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
  )
  select jsonb_build_object(
    'partidas', (select count(*) from jogados),
    'fase1', (select count(*) from jogados where fase = 1),
    'gols', (select count(*) from gols where g ->> 'autor' = fid::text),
    'assistencias', (select count(*) from gols where g ->> 'assistencia' = fid::text),
    'dribles', (select coalesce(sum(c.dribles), 0) from public.contagens c join jogos j on j.id = c.partida_id where c.jogador_id = fid),
    'roubos', (select coalesce(sum(c.roubos), 0) from public.contagens c join jogos j on j.id = c.partida_id where c.jogador_id = fid));
$$;

-- Quem já tinha algo contado recebe o número novo. Ficha sem campanha fica como está.
update public.fichas set feitos = privado.feitos_da_ficha(id, campanha_id)
 where campanha_id is not null and feitos <> '{}';
