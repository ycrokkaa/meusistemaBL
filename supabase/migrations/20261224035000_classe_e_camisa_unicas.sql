-- Entre as fichas dos jogadores de uma campanha, camisa e classe não se repetem.
-- NPC (ficha do próprio mestre) não ocupa nem é barrado. O mestre pode repetir na ficha de um jogador: a tela só avisa.

-- Quais classes já têm jogador. Quem joga não lê a ficha dos outros, então recebe só a classe, sem o dono.
create function public.classes_pegas(cid uuid) returns table (slug text, nome text)
language sql stable security definer set search_path = '' as $$
  select distinct coalesce(f.dados->>'classeSlug', ''), btrim(f.dados->>'classe')
    from public.fichas f join public.campanhas c on c.id = f.campanha_id
   where f.campanha_id = cid and f.dono_id <> c.mestre_id and privado.participa(cid) and btrim(f.dados->>'classe') <> '';
$$;
revoke all on function public.classes_pegas(uuid) from public, anon;
grant execute on function public.classes_pegas(uuid) to authenticated;

create function privado.conferir_repetida() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  mestre  uuid;
  entrou  boolean := tg_op = 'INSERT' or new.campanha_id is distinct from old.campanha_id;
  slug_   text := nullif(new.dados->>'classeSlug', '');
  classe_ text := nullif(lower(btrim(new.dados->>'classe')), '');
  numero_mudou boolean := entrou or new.numero is distinct from old.numero;
  classe_mudou boolean := entrou or new.dados->>'classeSlug' is distinct from old.dados->>'classeSlug'
                                 or new.dados->>'classe' is distinct from old.dados->>'classe';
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
revoke all on function privado.conferir_repetida() from public, anon;

create trigger conferir_repetida before insert or update of numero, dados, campanha_id on public.fichas
  for each row execute function privado.conferir_repetida();
