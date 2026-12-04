-- Conferência dos alertas de avaliação ruim com o que existe de verdade no Google.
-- A rotina da madrugada relê cada alerta em aberto e grava aqui o resultado, para o painel nunca mostrar como
-- "sem resposta" uma avaliação que já foi respondida ou que sumiu do perfil.
alter table public.alertas_avaliacao
  add column if not exists conferida_em timestamptz,
  add column if not exists no_google text
    check (no_google in ('sem_resposta', 'respondida', 'sumiu'));

comment on column public.alertas_avaliacao.conferida_em is
  'Última vez em que a rotina releu esta avaliação no Google. Nulo = nunca conferida.';
comment on column public.alertas_avaliacao.no_google is
  'Resultado da última conferência: sem_resposta (existe e a empresa não respondeu), respondida (existe e a empresa já respondeu) ou sumiu (não aparece mais no perfil).';
