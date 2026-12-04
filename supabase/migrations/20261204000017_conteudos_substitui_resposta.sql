-- Resposta aprovada no painel só substitui uma resposta que a empresa já publicou no Google quando a equipe
-- escolheu trocar (botão "Trocar a resposta"). Sem isso, a rotina não escreve por cima de resposta existente.
alter table public.conteudos
  add column if not exists substitui_resposta boolean not null default false;

comment on column public.conteudos.substitui_resposta is 'true = a equipe pediu para trocar a resposta que já está no Google; false = a rotina só publica se a avaliação ainda estiver sem resposta da empresa.';
