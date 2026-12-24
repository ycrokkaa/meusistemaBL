-- dados.trocas guarda, por classe, as perícias que o jogador confirmou na criação. Depois de confirmadas, só o mestre muda ou tira.
-- Confirmar pela primeira vez (chave nova) o jogador pode.
create function privado.conferir_trocas() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- auth.uid() nulo é o painel do Supabase, não alguém pelo site.
  if auth.uid() is null or jsonb_typeof(old.dados -> 'trocas') is distinct from 'object' or privado.eh_mestre(old.campanha_id) then return new; end if;
  if exists (select 1 from jsonb_each(old.dados -> 'trocas') t where new.dados -> 'trocas' -> t.key is distinct from t.value) then
    raise exception 'trocas_so_o_mestre' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
revoke all on function privado.conferir_trocas() from public, anon, authenticated;

create trigger conferir_trocas before update of dados on public.fichas
  for each row execute function privado.conferir_trocas();
