-- Marktiva · Conexão direta com o Google Business Profile (substitui o Windsor aos poucos).
-- Uma linha por perfil conectado: guarda o refresh token que permite à rotina ler e escrever no perfil.
-- Tabela nova e aditiva: não mexe em nenhuma tabela que já existe.
-- O refresh token é dado sensível. Só administradores leem a tabela. Antes de ir para produção, mover o token
-- para o Supabase Vault ou cifrá-lo com uma chave que fique fora do banco.

create table public.gbp_conexoes (
  cliente_id       uuid primary key references public.clientes (id) on delete cascade,
  -- Conta Google que autorizou o acesso ao perfil (só para a equipe saber quem conectou)
  conta_google     text not null,
  -- Conta de negócio que contém o perfil, no formato accounts/123 (necessária para a API de avaliações e postagens)
  conta_gbp        text not null,
  refresh_token    text not null,
  escopos          text not null default 'https://www.googleapis.com/auth/business.manage',
  conectado_em     timestamptz not null default now(),
  -- Última leitura bem-sucedida das métricas, para o painel mostrar se a conexão está parada
  ultima_leitura   timestamptz,
  ultimo_erro      text,
  constraint gbp_conta_minuscula check (conta_google = lower(conta_google))
);

comment on table public.gbp_conexoes is
  'Conexão direta com o Google Business Profile, uma por cliente. Guarda o refresh token: só admin lê.';

alter table public.gbp_conexoes enable row level security;

create policy gbp_conexoes_ler    on public.gbp_conexoes for select to authenticated using ((select private.eh_admin()));
create policy gbp_conexoes_criar  on public.gbp_conexoes for insert to authenticated with check ((select private.eh_admin()));
create policy gbp_conexoes_mudar  on public.gbp_conexoes for update to authenticated using ((select private.eh_admin())) with check ((select private.eh_admin()));
create policy gbp_conexoes_apagar on public.gbp_conexoes for delete to authenticated using ((select private.eh_admin()));
