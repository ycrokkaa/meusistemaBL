-- Uma marca que muda quando muda algo que a pessoa pode ver: o site pergunta de tempos em tempos e só então busca o resto.
-- Roda com o acesso de quem chama. Para o jogador, ela não se mexe com NPC, dribles ou roubos.
-- Sem campanha, vale para a tela inicial: as campanhas e as fichas da própria pessoa.
create function public.novidades(cid uuid default null) returns text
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
    'k', (select string_agg(concat_ws(',', k.slug, k.nome), ';' order by k.slug, k.nome) from public.classes_pegas(cid) k)));
$$;
revoke all on function public.novidades(uuid) from public, anon;
grant execute on function public.novidades(uuid) to authenticated;
