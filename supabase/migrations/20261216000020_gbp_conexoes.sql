-- Marktiva · Ligação de cada perfil do Google Business Profile à conta autorizada no Composio.
-- Uma linha por cliente. Não guarda token: o Composio mantém a conexão; aqui fica só o ID da conexão.
-- Tabela nova e aditiva: não mexe em nenhuma tabela que já existe.

create table public.gbp_conexoes (
  cliente_id           uuid primary key references public.clientes (id) on delete cascade,
  -- ID da conexão (connected account) criada no Composio para a conta Google que opera o perfil
  composio_conexao_id  text not null,
  -- Conta de negócio que contém o perfil, em accounts/123 (usada nas próximas ações de avaliações e postagens)
  conta_gbp            text,
  conectado_em         timestamptz not null default now(),
  -- Última leitura bem-sucedida das métricas, para o painel mostrar se a conexão está parada
  ultima_leitura       timestamptz,
  ultimo_erro          text
);

comment on table public.gbp_conexoes is
  'Ligação de cada perfil do Google Business Profile à conexão do Composio. Sem token guardado aqui.';

alter table public.gbp_conexoes enable row level security;

create policy gbp_conexoes_ler    on public.gbp_conexoes for select to authenticated using ((select private.eh_equipe()));
create policy gbp_conexoes_criar  on public.gbp_conexoes for insert to authenticated with check ((select private.eh_admin()));
create policy gbp_conexoes_mudar  on public.gbp_conexoes for update to authenticated using ((select private.eh_equipe())) with check ((select private.eh_equipe()));
create policy gbp_conexoes_apagar on public.gbp_conexoes for delete to authenticated using ((select private.eh_admin()));
