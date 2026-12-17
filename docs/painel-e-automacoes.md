# Painel de clientes e automações

Especificação de funcionamento. Versão 1, 17/12/2026. Branch `integracao-google-direta`.

## 1. Para que serve

Painel interno da Marktiva para cuidar dos perfis de Google Business de clientes locais. Quatro objetivos:

1. Entender cada cliente numa tela: a nota da conta e o que a sustenta.
2. Dizer o que fazer agora: pendências, avaliações a responder, fotos a subir.
3. Operar a rotina (respostas, fotos do Drive, melhorias do perfil), com aprovação humana onde a regra exige.
4. Prestar contas: relatório exportável por cliente e visão geral da carteira.

## 2. Como funciona hoje

- **Leitura do Google:** Composio para perfil, avaliações e métricas diárias do Google Business Profile. Windsor ficou com números históricos, mas está bloqueado pelo plano (ver riscos). Google Maps dá a concorrência próxima. Google Drive guarda as fotos por cliente.
- **Banco:** Supabase. As tabelas principais são `clientes` (com `drive_pasta_id`), `desempenho_diario`, `desempenho_avaliacoes`, `alertas_avaliacao`, `midias`, `pendencias`, `concorrentes` e `diagnosticos`.
- **Rotina:** o cron da Vercel roda `0 6 * * *`, ou seja 06:00 UTC, que são 03:00 em Brasília. Ele chama `/gbp/publicar` com `CRON_SECRET`. A rotina publica as respostas aprovadas e as fotos da fila (sem capa, perfil nem logo), importa fotos novas do Drive para a fila e atualiza as métricas.
- **Painel:** a home mostra um cartão por cliente. A página do cliente tem visão geral, perfil no Google, desempenho, imagens e tom e diretrizes. Também há a tela de decisões e de pendências.

## 3. Nota da conta (lib/saude.ts)

A nota vai de 0 a 100 e junta cinco partes. Uma parte sem dado não entra na conta, e a nota só sai com pelo menos duas partes.

| Parte | Peso | Como é medida |
|---|---|---|
| Perfil completo | 30 | Campos em ordem, com meio ponto para cada "rever", sobre o total |
| Avaliações respondidas | 25 | Respondidas sobre recebidas nos últimos 30 dias |
| Posição na nota | 20 | Lugar entre as empresas próximas |
| Tendência de aparições | 15 | Variação de 7 dias contra os 7 anteriores. Queda de 20% vale 0, alta de 20% vale 100 |
| Sem decisão parada | 10 | 1 dividido por (1 + pendências de prioridade alta + avaliações ruins sem tratamento) |

Faixas: 80 ou mais é "Em dia"; de 60 a 79 é "Atenção"; abaixo de 60 é "Precisa de você".

Cada cartão mostra a foto do perfil (a mídia de categoria PROFILE mais recente) ou as iniciais, quando não há foto. Cores: verde-menta para "em dia", âmbar para atenção, coral para "precisa de você". O azul da marca fica reservado para botões e links.

## 4. Avaliações

Regras de resposta por estrelas:

- **1 e 2 estrelas:** o sistema prepara um rascunho e a resposta só vai ao ar depois de aprovada pela equipe (status `aprovado`). É a regra que vale hoje.
- **3 estrelas:** a definir (pergunta aberta na seção 9).
- **4 e 5 estrelas:** resposta automática, diariamente, entre 01:30 e 03:30 (horário de Brasília). A equipe confirmou que essa resposta pode ir ao ar sem aprovação prévia, desde que haja limite durante a janela. O limite ainda será definido (seção 9).

As respostas seguem o tom e as diretrizes do cliente (tabela `diretrizes`). Toda resposta publicada fica registrada no histórico. Avaliações ruins sem tratamento aparecem na área "A verificar" e no cartão do cliente.

## 5. Fotos do Drive

- A rotina lê a pasta do cliente no Drive e coloca as imagens novas na fila (`na_fila`).
- Só entram imagens adicionais (categoria `ADDITIONAL`). Capa (`COVER`), foto de perfil (`PROFILE`) e logo (`LOGO`) nunca são trocadas sem pedido explícito. O código já impõe isso em `podeEnviarFoto`.
- As fotos da fila saem na mesma janela da rotina e só depois de aprovadas.
- A validação das fotos junto com o Claude nesta conversa é o passo de revisão humana antes do envio. Os critérios de validação ainda precisam ser fechados com a equipe.

## 6. Otimização do perfil

- O diagnóstico por campo (`ok`, `rever`, `falta`) alimenta a parte "Perfil completo" da nota e as pendências.
- Serviços e produtos: o sistema sugere itens a partir da concorrência próxima e do tipo de negócio (serviço ou produto). Toda sugestão é aprovada pela equipe, e nada é criado sozinho.
- Segmento principal: nunca é alterado sem sugestão. A execução na conta do Google fica com a equipe, fora da automação, como você pediu.

## 7. Regras que não podem quebrar

1. Nada vai ao ar no Google sem a regra aplicável: aprovação humana, ou a regra de estrelas que for confirmada.
2. Capa, foto de perfil e logo só mudam com pedido explícito.
3. Segmento e nome do negócio só mudam com sugestão e aprovação.
4. Nada é apagado no banco sem confirmação. Cliente não é removido.
5. Segredos (`CRON_SECRET`, chaves de serviço, tokens) nunca vão para o chat nem para o código.
6. Mudanças vão para `integracao-google-direta`. `main` só recebe merge com confirmação.

## 8. Riscos e pendências

- **Leitura bloqueada:** a rotina do Windsor falhou em 15/12 com a leitura do Google bloqueada pelo plano. Os números de aparições e ligações dependem dela para os clientes sem conexão direta. Decidir se essas métricas passam a vir só do Composio.
- **Perfil sem conexão:** clientes sem conexão com o Google (por exemplo, Clínica Central Norte, na tela de hoje) mostram apenas os dados da rotina. Isso precisa aparecer com clareza no cartão.
- **Migrações:** confirmar que `20261217000021_drive_e_concorrencia.sql` e `20261217000022_gbp_contas_dos_perfis.sql` rodaram no banco de produção.
- **Clientes sem ação:** o cartão já sinaliza quem não teve nenhuma ação nos últimos 7 dias. Isso vira pauta operacional, não é defeito do sistema.

## 9. Perguntas em aberto

1. Avaliação de 3 estrelas: aprova antes de publicar ou responde sozinho?
2. Respostas automáticas para 4 e 5 estrelas: podem ir ao ar sem aprovação prévia, com limite. Limite em aberto: por cliente, no total da noite, ou os dois. Proposta: 5 por cliente e 50 no total, parando às 03:30.
3. Foto do perfil: espelhar a que está no Google ou a que foi enviada do Drive? Hoje vale a mídia PROFILE mais recente.
4. Paleta e tipografia da versão atual: validar com a equipe.

## 10. Fases

- **Fase 1 (feita nesta versão):** nota da conta, cartões com foto ou iniciais, dashboard sem repetições, exportação da aba de desempenho.
- **Fase 2:** fila de avaliações por estrelas, com rascunho e aprovação. Publicação só depois de confirmação.
- **Fase 3:** rotina noturna das 4 e 5 estrelas, depois de definido o limite (pergunta 2). Validação das fotos do Drive com a equipe.
- **Fase 4:** sugestões de serviços e produtos a partir da concorrência, sempre com aprovação.
- **Fase 5:** relatório da carteira (visão macro) junto com o PDF de cada cliente (visão micro).
