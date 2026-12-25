-- O mestre empresta um NPC a um jogador da campanha, que controla a ficha até o mestre tirar ou a partida dela ser encerrada.
-- Quem recebe não passa pela tabela fichas: lê e grava só pelas funções daqui. Assim as anotações (a história do NPC)
-- nunca saem do banco, e só mudam o fôlego e o sorteio de habilidade.
create table public.emprestimos (
  ficha_id    uuid primary key references public.fichas (id) on delete cascade, -- uma pessoa por vez
  campanha_id uuid not null,
  jogador_id  uuid not null references public.perfis (id) on delete cascade,
  criado_em   timestamptz not null default now(),
  foreign key (campanha_id, jogador_id) references public.participantes (campanha_id, jogador_id) on delete cascade -- saiu da campanha, perdeu
);
create index emprestimos_jogador_idx on public.emprestimos (jogador_id, campanha_id);
create index emprestimos_campanha_idx on public.emprestimos (campanha_id, jogador_id);

alter table public.emprestimos enable row level security;
revoke all on public.emprestimos from anon, authenticated;
grant select on public.emprestimos to authenticated;
create policy "mestre e quem recebeu veem o empréstimo" on public.emprestimos
  for select to authenticated using (jogador_id = (select auth.uid()) or privado.eh_mestre(campanha_id));

-- ============ MESTRE ============

-- Todas ou nenhuma. Sem jogador, as fichas voltam para o mestre.
create function public.emprestar_fichas(fids uuid[], jid uuid default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if exists (
    select 1 from unnest(fids) x(id)
      left join public.fichas f on f.id = x.id and f.dono_id = auth.uid() and privado.eh_mestre(f.campanha_id)
      left join public.participantes p on p.campanha_id = f.campanha_id and p.jogador_id = jid
     where f.id is null or (jid is not null and p.jogador_id is null)
  ) then
    raise exception 'emprestimo_invalido' using errcode = 'insufficient_privilege';
  end if;
  if jid is null then
    delete from public.emprestimos where ficha_id = any (fids);
  else
    insert into public.emprestimos (ficha_id, campanha_id, jogador_id)
    select f.id, f.campanha_id, jid from public.fichas f where f.id = any (fids)
    on conflict (ficha_id) do update set campanha_id = excluded.campanha_id, jogador_id = excluded.jogador_id, criado_em = now();
  end if;
end $$;

-- ============ QUEM RECEBEU ============

-- Leve, para a tela perguntar toda hora se algo mudou.
create function public.versoes_emprestadas() returns table (id uuid, campanha_id uuid, atualizada_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.id, f.campanha_id, f.atualizada_em
    from public.emprestimos e join public.fichas f on f.id = e.ficha_id and f.campanha_id = e.campanha_id
   where e.jogador_id = auth.uid();
$$;

create function public.fichas_emprestadas() returns setof public.fichas
language sql stable security definer set search_path = '' as $$
  select (jsonb_populate_record(f, '{"anotacoes": ""}')).*
    from public.emprestimos e join public.fichas f on f.id = e.ficha_id and f.campanha_id = e.campanha_id
   where e.jogador_id = auth.uid();
$$;

-- Devolve a versão nova, ou nulo se a ficha mudou desde a versão da tela ou o empréstimo acabou.
create function public.gravar_emprestada(fid uuid, versao timestamptz, novos jsonb) returns timestamptz
language plpgsql volatile security definer set search_path = '' as $$
declare
  nova timestamptz;
begin
  if jsonb_typeof(novos -> 'folego') is distinct from 'object'
     or coalesce(jsonb_typeof(novos -> 'sorteio'), 'null') not in ('object', 'null')
     or pg_column_size(novos -> 'folego') + coalesce(pg_column_size(novos -> 'sorteio'), 0) > 2000 then
    raise exception 'emprestimo_invalido' using errcode = 'check_violation';
  end if;
  update public.fichas f
     set dados = f.dados || jsonb_build_object('folego', novos -> 'folego', 'sorteio', novos -> 'sorteio')
   where f.id = fid and f.atualizada_em = versao
     and exists (select 1 from public.emprestimos e where e.ficha_id = f.id and e.campanha_id = f.campanha_id and e.jogador_id = auth.uid())
  returning f.atualizada_em into nova;
  return nova;
end $$;

-- ============ QUANDO ACABA SOZINHO ============

-- Encerrar a partida devolve os NPCs que jogaram nela. Reabrir não empresta de novo.
create function privado.partida_devolve() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.encerrada_em is null and new.encerrada_em is not null then
    delete from public.emprestimos e
     where e.campanha_id = new.campanha_id and exists (
       select 1 from unnest(array['a', 'b']) lado
        where new.dados -> lado -> 'jogadores' @> jsonb_build_array(jsonb_build_object('id', e.ficha_id)));
  end if;
  return null;
end $$;
create trigger partida_devolve after update of encerrada_em on public.partidas
  for each row execute function privado.partida_devolve();

create function privado.saida_devolve() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.campanha_id is distinct from old.campanha_id then
    delete from public.emprestimos where ficha_id = new.id;
  end if;
  return null;
end $$;
create trigger saida_devolve after update of campanha_id on public.fichas
  for each row execute function privado.saida_devolve();

-- Emprestar e devolver mudam a versão da ficha: é por ela que as telas e o Owlbear percebem.
create function privado.emprestimo_toca_ficha() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.fichas set atualizada_em = clock_timestamp() where id = coalesce(new.ficha_id, old.ficha_id);
  return null;
end $$;
create trigger emprestimo_toca_ficha after insert or update or delete on public.emprestimos
  for each row execute function privado.emprestimo_toca_ficha();

revoke all on function privado.partida_devolve(), privado.saida_devolve(), privado.emprestimo_toca_ficha() from public, anon, authenticated;
revoke all on function public.emprestar_fichas(uuid[], uuid), public.versoes_emprestadas(), public.fichas_emprestadas(),
  public.gravar_emprestada(uuid, timestamptz, jsonb) from public, anon;
grant execute on function public.emprestar_fichas(uuid[], uuid), public.versoes_emprestadas(), public.fichas_emprestadas(),
  public.gravar_emprestada(uuid, timestamptz, jsonb) to authenticated;

-- A marca de novidades passa a contar as fichas emprestadas a quem pergunta. O resto é igual ao de antes.
create or replace function public.novidades(cid uuid default null) returns text
language sql stable security invoker set search_path = '' as $$
  select md5(concat_ws('|',
    (select string_agg(concat_ws(',', c.id, c.nome, c.descricao), ';' order by c.id) from public.campanhas c where cid is null or c.id = cid),
    (select string_agg(concat_ws(',', f.id, f.atualizada_em), ';' order by f.id) from public.fichas f
      where case when cid is null then f.dono_id = (select auth.uid()) else f.campanha_id = cid end),
    'e', (select string_agg(concat_ws(',', v.id, v.atualizada_em), ';' order by v.id) from public.versoes_emprestadas() v where cid is null or v.campanha_id = cid),
    'p', (select string_agg(p.jogador_id::text, ';' order by p.jogador_id) from public.participantes p where p.campanha_id = cid),
    't', (select string_agg(t::text, ';' order by t.id) from public.times t where t.campanha_id = cid),
    'j', (select string_agg(concat_ws(',', j.id, j.atualizada_em), ';' order by j.id) from public.partidas j where j.campanha_id = cid),
    'r', (select r.resultados::text from public.provas r where r.campanha_id = cid),
    'n', (select string_agg(n::text, ';' order by n.partida_id, n.jogador_id) from public.contagens n
           join public.partidas j on j.id = n.partida_id where j.campanha_id = cid),
    'k', (select string_agg(concat_ws(',', k.slug, k.nome), ';' order by k.slug, k.nome) from public.classes_pegas(cid) k)));
$$;
