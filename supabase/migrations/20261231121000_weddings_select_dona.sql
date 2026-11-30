-- O insert do casamento devolve a linha (RETURNING) antes do gatilho que põe a dona em wedding_members;
-- por isso a política de leitura também aceita a própria dona.
drop policy if exists weddings_select on public.weddings;
create policy weddings_select on public.weddings for select to authenticated
  using (owner_id = auth.uid() or public.is_wedding_member(id));
