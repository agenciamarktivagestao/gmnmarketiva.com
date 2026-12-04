-- Avaliação ruim com resposta pronta: a rotina grava, no próprio alerta, a resposta sugerida
-- (no tom do cliente) e, quando a empresa já respondeu no Google, o texto que está no ar.
alter table public.alertas_avaliacao
  add column if not exists resposta_sugerida text check (resposta_sugerida is null or char_length(resposta_sugerida) <= 1500),
  add column if not exists resposta_atual    text check (resposta_atual is null or char_length(resposta_atual) <= 4096);

comment on column public.alertas_avaliacao.resposta_sugerida is 'Resposta montada pela rotina no tom do cliente. A equipe edita e aprova no painel; só então a rotina publica.';
comment on column public.alertas_avaliacao.resposta_atual    is 'Texto da resposta da empresa que já está no Google (null = sem resposta).';

-- Índices nas chaves estrangeiras que ainda não tinham (apontado pelo verificador do Supabase)
create index if not exists alertas_avaliacao_execucao_idx on public.alertas_avaliacao (execucao_id);
create index if not exists conteudos_midia_idx on public.conteudos (midia_id);
