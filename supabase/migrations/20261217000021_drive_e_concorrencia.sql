-- Pasta do Google Drive de cada cliente: a rotina lê as imagens novas dela e coloca na fila de envio
alter table public.clientes
  add column if not exists drive_pasta_id text;

comment on column public.clientes.drive_pasta_id is 'ID da pasta no Google Drive com as fotos novas do cliente. A rotina só lê; nunca altera nem apaga arquivos.';

-- Concorrentes próximos, um retrato por semana (dia = segunda-feira em que a busca foi feita)
create table if not exists public.concorrentes (
  id                uuid primary key default gen_random_uuid(),
  cliente_id        uuid not null references public.clientes (id) on delete cascade,
  lugar_id          text not null,
  nome              text not null,
  categoria         text,
  endereco          text,
  nota              numeric(2,1),
  total_avaliacoes  integer,
  dia               date not null,
  criado_em         timestamptz not null default now(),
  unique (cliente_id, lugar_id, dia)
);

create index if not exists concorrentes_cliente_dia_idx on public.concorrentes (cliente_id, dia desc);

alter table public.concorrentes enable row level security;

create policy concorrentes_ler on public.concorrentes for select to authenticated
  using ((select private.eh_equipe()));
-- Gravação só pela rotina do servidor (chave de serviço), que ignora o RLS
