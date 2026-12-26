-- Marktiva · Permissões: quem é só "leitura" não altera a ligação do perfil ao Google (gbp_conexoes).
-- Antes, a política de atualização usava private.eh_equipe(), que vale para qualquer papel da equipe (inclusive leitura).
-- Agora usa private.pode_editar() (papéis admin e editor), o mesmo critério das outras tabelas que a equipe escreve.
-- Só troca a política de atualização. Leitura continua valendo para a equipe; inserir e apagar continuam só para admin.
-- A rotina de publicação (app/gbp/publicar) usa a chave de serviço e não passa por esta regra.
-- Para reverter, veja o bloco comentado no fim do arquivo.

drop policy if exists gbp_conexoes_mudar on public.gbp_conexoes;

create policy gbp_conexoes_mudar on public.gbp_conexoes
  for update to authenticated
  using ((select private.pode_editar()))
  with check ((select private.pode_editar()));

-- Reversão (volta à regra anterior, em que qualquer papel da equipe altera a ligação). Não rodar junto com a migração:
--
-- drop policy if exists gbp_conexoes_mudar on public.gbp_conexoes;
-- create policy gbp_conexoes_mudar on public.gbp_conexoes
--   for update to authenticated
--   using ((select private.eh_equipe()))
--   with check ((select private.eh_equipe()));
