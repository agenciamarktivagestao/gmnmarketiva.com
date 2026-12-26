-- Marktiva · Perguntas para a equipe: cada linha é uma pergunta sobre um cliente que a equipe responde pelo painel.
-- Ex.: sugestão de categoria secundária ou subcategoria (vem de lib/sugestoes-categoria.ts).
-- Segue o padrão de RLS de gbp_conexoes e perfis_leitura: leitura pela equipe, escrita por quem pode editar, apagar só admin.
-- Tabela nova e aditiva: não mexe em nenhuma tabela que já existe.

create table public.perguntas_equipe (
  id            uuid primary key default gen_random_uuid(),
  cliente_id    uuid not null references public.clientes (id) on delete cascade,
  -- Tipo da pergunta. Hoje: sugestão de categoria secundária ou de subcategoria. Nunca troca nem remoção da principal.
  tipo          text not null check (tipo in ('categoria_secundaria', 'subcategoria')),
  -- Pergunta pronta para a equipe
  texto         text not null check (length(trim(texto)) > 0),
  -- Por que a rotina sugeriu. O módulo de sugestões descarta candidata sem motivo, então a coluna também não aceita vazio.
  motivo        text not null check (length(trim(motivo)) > 0),
  status        text not null default 'aberta' check (status in ('aberta', 'respondida')),
  -- O que a equipe respondeu pelo painel
  resposta      text,
  criada_em     timestamptz not null default now(),
  respondida_em timestamptz,
  -- Aberta não tem data de resposta; respondida tem data e resposta
  check (
    (status = 'aberta' and respondida_em is null)
    or (status = 'respondida' and respondida_em is not null and resposta is not null)
  )
);

comment on table public.perguntas_equipe is
  'Perguntas à equipe sobre um cliente (ex.: categoria secundária sugerida). A rotina cria; a equipe responde. Nada muda no perfil do Google por esta tabela.';

create index perguntas_equipe_cliente_status_idx on public.perguntas_equipe (cliente_id, status);

alter table public.perguntas_equipe enable row level security;

create policy perguntas_equipe_ler    on public.perguntas_equipe for select to authenticated using ((select private.eh_equipe()));
create policy perguntas_equipe_criar  on public.perguntas_equipe for insert to authenticated with check ((select private.pode_editar()));
create policy perguntas_equipe_mudar  on public.perguntas_equipe for update to authenticated using ((select private.pode_editar())) with check ((select private.pode_editar()));
create policy perguntas_equipe_apagar on public.perguntas_equipe for delete to authenticated using ((select private.eh_admin()));

-- Pelo painel, a equipe só mexe em status, resposta e respondida_em. Pergunta, tipo e cliente ficam fixos.
revoke update on public.perguntas_equipe from authenticated;
grant update (status, resposta, respondida_em) on public.perguntas_equipe to authenticated;
