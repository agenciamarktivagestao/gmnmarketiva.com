-- A leitura de auth.jwt() passa a ser calculada uma vez por consulta, não por linha
-- (aviso "auth_rls_initplan" do verificador do Supabase). Mesma regra de acesso de antes.
alter policy mudancas_vistas_ler on public.mudancas_vistas
  using (email = lower(((select auth.jwt()) ->> 'email')) and (select private.eh_equipe()));

alter policy mudancas_vistas_criar on public.mudancas_vistas
  with check (email = lower(((select auth.jwt()) ->> 'email')) and (select private.eh_equipe()));

alter policy mudancas_vistas_mudar on public.mudancas_vistas
  using (email = lower(((select auth.jwt()) ->> 'email')) and (select private.eh_equipe()))
  with check (email = lower(((select auth.jwt()) ->> 'email')) and (select private.eh_equipe()));
