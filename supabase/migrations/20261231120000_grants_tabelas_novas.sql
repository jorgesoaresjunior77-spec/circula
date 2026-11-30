-- Rodada 2026-11-29: tabelas criadas na rodada de 27/11 ficaram sem GRANT para usuárias logadas,
-- então o Painel dava "permission denied for table home_decor / fluir_packages" e o Casamento não
-- abria (weddings). As políticas de RLS já existem; aqui só liberamos o acesso que elas filtram.
begin;

grant select, insert, update, delete on table public.home_decor to authenticated;
grant select, insert, update, delete on table public.fluir_packages to authenticated;

grant select, insert, update, delete on table public.weddings to authenticated;
grant select, delete on table public.wedding_members to authenticated;
grant select, insert, update, delete on table public.wedding_guests to authenticated;
grant select, insert, update, delete on table public.wedding_gifts to authenticated;
grant select, insert, update, delete on table public.wedding_budget_items to authenticated;
grant select, insert, update, delete on table public.wedding_vendors to authenticated;
grant select, insert, update, delete on table public.wedding_tasks to authenticated;

commit;

-- Rollback:
-- revoke all on public.home_decor, public.fluir_packages, public.weddings, public.wedding_members,
--   public.wedding_guests, public.wedding_gifts, public.wedding_budget_items, public.wedding_vendors,
--   public.wedding_tasks from authenticated;
