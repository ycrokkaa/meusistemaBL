-- A ordem da lista deixava deduzir de quem era cada classe. Agora vem embaralhada a cada leitura.
create or replace function public.classes_pegas(cid uuid) returns table (slug text, nome text)
language sql volatile security definer set search_path = '' as $$
  select x.slug, x.nome from (
    select distinct coalesce(f.dados->>'classeSlug', '') as slug, btrim(f.dados->>'classe') as nome
      from public.fichas f join public.campanhas c on c.id = f.campanha_id
     where f.campanha_id = cid and f.dono_id <> c.mestre_id and privado.participa(cid) and btrim(f.dados->>'classe') <> ''
  ) x order by random();
$$;
