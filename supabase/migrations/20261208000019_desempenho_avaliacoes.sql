-- Marktiva · Avaliações por dia: quantas avaliações o perfil recebeu em cada dia e quantas delas já têm resposta do dono.
-- Alimenta o relatório mensal de resultados (PDF). O histórico do painel não serve para contar respostas: algumas linhas
-- juntam várias respostas e outras são correções. Aqui o número vem do próprio Google, avaliação por avaliação.
-- Tabela nova e aditiva: não mexe em nenhuma tabela que já existe.
-- Mesmo molde de desempenho_diario: uma linha por cliente e dia, inclusive dias sem avaliação (zero), para o painel
-- saber que o dia foi lido. O Windsor só devolve os últimos 30 dias, então a rotina regrava essa janela toda noite.

create table public.desempenho_avaliacoes (
  cliente_id    uuid not null references public.clientes (id) on delete cascade,
  -- O dia em que a avaliação foi escrita
  dia           date not null,
  recebidas     integer not null check (recebidas >= 0),
  -- Dessas, quantas têm resposta do dono do perfil na hora da leitura
  respondidas   integer not null check (respondidas >= 0 and respondidas <= recebidas),
  atualizado_em timestamptz not null default now(),
  primary key (cliente_id, dia)
);

comment on table public.desempenho_avaliacoes is
  'Avaliações escritas em cada dia e quantas já têm resposta do dono, lidas do Google. Uma linha por cliente e dia, com zero nos dias sem avaliação. A rotina regrava os últimos 30 dias toda noite, porque uma avaliação pode ser respondida dias depois.';

alter table public.desempenho_avaliacoes enable row level security;

create policy desempenho_avaliacoes_ler    on public.desempenho_avaliacoes for select to authenticated using ((select private.eh_equipe()));
create policy desempenho_avaliacoes_criar  on public.desempenho_avaliacoes for insert to authenticated with check ((select private.pode_editar()));
create policy desempenho_avaliacoes_mudar  on public.desempenho_avaliacoes for update to authenticated using ((select private.pode_editar())) with check ((select private.pode_editar()));
create policy desempenho_avaliacoes_apagar on public.desempenho_avaliacoes for delete to authenticated using ((select private.eh_admin()));
