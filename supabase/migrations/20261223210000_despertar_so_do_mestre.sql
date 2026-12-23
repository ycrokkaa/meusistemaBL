-- O despertar libera habilidades, então só o mestre da campanha em que a ficha está pode mudar.
-- Vale a campanha de antes da mudança: trocar de campanha e de despertar de uma vez não passa.
create function privado.conferir_despertar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  antes  jsonb := '0';
  depois jsonb := coalesce(new.dados -> 'despertar', '0');
  camp   uuid  := new.campanha_id;
begin
  if tg_op = 'UPDATE' then
    antes := coalesce(old.dados -> 'despertar', '0');
    camp := old.campanha_id;
  end if;
  -- auth.uid() nulo é o painel do Supabase, não alguém pelo site.
  if depois is distinct from antes and auth.uid() is not null and not privado.eh_mestre(camp) then
    raise exception 'despertar_so_o_mestre' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;

create trigger conferir_despertar before insert or update of dados on public.fichas
  for each row execute function privado.conferir_despertar();
