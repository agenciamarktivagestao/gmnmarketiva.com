# Como a rotina da madrugada fala com o painel

A rotina **Ajustes diários GBP madrugada** é a única rotina agendada. Ela roda todos os dias, de madrugada (começa às 02:37, no horário de Brasília), e faz numa passada o que a equipe decidiu no painel, as avaliações novas, as imagens novas do Drive, os serviços com respaldo, a postagem semanal e o rodízio de melhorias nos clientes mais antigos. O texto completo dela (o prompt) fica na própria tarefa agendada: é a fonte única. Este arquivo resume o combinado entre a rotina e o painel, para quem for conferir ou recriar.

A rotina fala com o Google pelo Windsor.ai (conector `google_my_business`) e com o painel pelo conector **Supabase** (projeto `zfvutyhrehmwhzyfbfbv`). O painel nunca fala com o Google: ele grava a decisão da equipe no banco e a rotina executa. Os LIMITES do prompt valem acima de qualquer diretriz ou aprovação do painel. Sem o conector Supabase, a rotina segue só com o log do Drive e avisa no relatório. Nunca se grava segredo, senha ou chave em tabela nenhuma.

## O que ela lê no começo

- `clientes` (ativos, com `gbp_location`, que liga o cliente ao perfil do Windsor) e `diretrizes` (a linha com `cliente_id` nulo vale para todos; a de cada cliente refina: ideia principal, tom, tratamento, emojis, assinatura, usar, evitar, exemplos e `aprovacao`).
- O que a equipe aprovou: `pendencias` aprovadas (com `kind` e `resposta`), `servicos` aprovados, `midias` na fila e `conteudos` aprovados.
- `rotina_ajustes` e `rotina_clientes` (tela Rotina): a equipe só consegue **restringir** (pausar, limitar números, desligar tipos de ação por cliente). Nada ali libera o que os LIMITES proíbem.

## O que ela grava

| Tabela | O que entra |
| --- | --- |
| `execucoes` | uma linha por noite, com o resumo |
| `historico` | uma linha por ação (e por perfil olhado sem nada a fazer), com `conferido_em` |
| `perfis_leitura` | a prévia de cada perfil ativo, sobrescrita a cada rodada; no fim da noite a rotina confere se algum ficou com mais de 20 horas e corrige |
| `desempenho_diario`, `desempenho_termos`, `desempenho_reputacao` | os números do Google, só até hoje menos 4 dias |
| `desempenho_avaliacoes` | por cliente e por dia: quantas avaliações chegaram e quantas a empresa já respondeu; a rotina regrava os 29 dias que terminam ontem, todas as noites (abaixo) |
| `alertas_avaliacao` | as avaliações ruins, com a resposta pronta (abaixo) |
| `pendencias`, `servicos`, `midias`, `conteudos` | só o status, depois de conferir no Google |

## Avaliações ruins: alerta com resposta pronta

Toda noite, junto com as avaliações novas, a rotina lê os últimos 30 dias de todos os perfis. Conta como ruim a nota de 1 a 3 estrelas, ou o comentário negativo mesmo com 4 ou 5 estrelas. Para cada uma ainda não registrada, ela grava um alerta em `alertas_avaliacao` com:

- `resposta_sugerida`: uma resposta pronta no tom do cliente (diretrizes, assinatura), curta, que agradece pelo nome, não admite culpa, não promete nada e convida a falar pelo telefone ou WhatsApp do perfil;
- `resposta_atual`: o texto que a empresa já publicou no Google para aquela avaliação, quando houver.

A rotina **nunca publica sozinha** resposta a avaliação ruim. Na tela **Avaliações ruins** a equipe edita e clica em "Publicar resposta": o texto entra em `conteudos` (tipo `resposta`, status `aprovado`) e a rotina publica na madrugada seguinte, como se a empresa tivesse respondido, e confere no Google. Se a avaliação já tinha resposta, o cartão mostra a atual e oferece "Manter a resposta atual" ou "Trocar a resposta"; só a troca grava `conteudos.substitui_resposta = true`. Sem esse sinal, a rotina não escreve por cima de resposta existente: segura e avisa no relatório. "Reabrir" um alerta retira a resposta aprovada que ainda não foi publicada.

### Conferência dos alertas no Google

O alerta é uma foto do momento em que a rotina viu a avaliação; sem conferir, ele envelhece. Por isso, toda noite a rotina relê no Windsor cada alerta em aberto (`situacao = 'nova'`) e grava em `conferida_em` e `no_google` o que achou:

- `sem_resposta`: a avaliação está no perfil e a empresa não respondeu;
- `respondida`: está no perfil e a empresa já respondeu (o texto vai para `resposta_atual`);
- `sumiu`: não aparece mais. Só vale com uma leitura boa do perfil (que devolveu outras avaliações). Na primeira noite o alerta continua aberto, com aviso no painel e sem opção de responder. Se na noite seguinte continuar sumida, a rotina encerra o alerta sozinha (`tratada_por = 'rotina'`, desfecho "não aparece mais no Google") e recusa a resposta aprovada que ainda não saiu.

O Windsor lista avaliações antigas se `date_from` e `date_to` forem largos (testado em 04/12/2026), então a conferência e a publicação usam uma janela que começa na data da avaliação, e não só `last_30d`: uma avaliação ausente de uma leitura de 30 dias pode ser apenas antiga. Alerta lançado à mão, sem `review_id`, é procurado por avaliador, nota e data; achando exatamente uma, a rotina preenche o código.

## Folha mensal de Resultados (PDF)

Na página **Desempenho** de cada cliente, a equipe escolhe um mês fechado e clica em **Baixar PDF**. O arquivo sai de `/clientes/<slug>/resultados.pdf?mes=AAAA-MM` (rota que exige login, `runtime nodejs`, sem cache) e é montado com `@react-pdf/renderer`. Sem `mes`, usa o mês fechado mais recente.

- **Conteúdo**: aparições no Google, ligações, pedidos de rota e cliques no site, cada um comparado com o mês anterior; gráfico por dia; origem das aparições (Maps e busca, celular e computador); o que as pessoas fizeram depois de ver o perfil; avaliações respondidas (X de N recebidas); e, quando houver medição no mês, a posição no Google Maps (palavra, top 3, 20 primeiros e mudança). Nota em estrelas, termos de busca e ações da equipe ficam de fora por decisão do dono.
- **Mês fechado**: só vale quando todos os dias do mês têm linha em `desempenho_diario` para aquele cliente. A comparação com o mês anterior só aparece se o mês anterior também estiver completo; senão a folha avisa que é o primeiro mês acompanhado.
- **Avaliações**: vêm de `desempenho_avaliacoes`. Se faltarem dias, a folha mostra só o período coberto e avisa. A rotina grava essa tabela todas as noites (`historico` não serve para contar respostas: tem linhas agregadas e de correção).
- **Posição no Google Maps**: lida de `desempenho_ranking` (taxa de presença no top 3), alimentada pelas medições GeoGrid que a agência roda duas vezes por mês no computador dela. Sem medição no mês, o bloco não aparece.
- **Limite do Windsor**: o plano Trial só entrega os últimos 30 dias. O que não foi gravado na época não pode ser recuperado depois; por isso a folha de novembro de 2026 sai sem comparação (os dados começam em 28/10) e as avaliações de novembro cobrem só a partir de 09/11.

## Execução do que a equipe aprovou

- Pendências aprovadas: faz o que pedem, se couber nos LIMITES, confere no Google e só então marca como `concluida`.
- Serviços aprovados: reenvia a lista inteira (a ação substitui tudo), relê e marca `no_perfil`.
- Mídias na fila: sobe a foto, confere que apareceu na galeria e marca `enviada`.
- Conteúdos aprovados: postagem com `create_local_post`; resposta com `reply_to_review` (regra da troca acima). Marca `publicado` só depois de conferir.

## Conferência no Google

Regra do dono: o painel é a fonte única, e tudo o que ele registra precisa ter acontecido de verdade no Google.

- `historico.conferido_em` (migration `20261119000010_historico_conferencia.sql`) fica vazio até alguém reler o perfil no Google e confirmar. A rotina preenche com `now()` só quando a releitura bate com o que foi enviado.
- Como conferir, por tipo: resposta (`review_reply_comment` do `review_id`), postagem (`post_state` LIVE), foto (`media_id` novos na galeria), serviços (contagem e descrições), categorias (ids), área (lugares) e descrição (texto igual).
- Se o Google ainda não mostra, `conferido_em` fica vazio e o detalhe explica. Se mostra algo diferente, a linha vai com `ok = false`.
- No começo de cada noite a rotina refaz a conferência do que ficou pendente (`conferido_em is null and ok`, fora `analise`, `decisao` e `outro`).
- Pendências, serviços, mídias e conteúdos só passam para `concluida`, `no_perfil`, `enviada` ou `publicado` depois de conferidos.
- No painel (Últimos 7 dias, Histórico e a página do cliente), cada ação que mexe no Google mostra "Conferido no Google" ou "Falta conferir". Decisões, análises e ações que falharam não ganham selo. O relatório do cliente e o link público não mostram a conferência.
- A leitura deve separar os perfis pelo id do local: a Clínica Dentária Central Norte aparece duas vezes no Windsor com o mesmo título (o segundo perfil é duplicado e não deve ser alterado).

## Como recriar

1. Crie a tarefa agendada no Claude (uma vez por dia, de madrugada) com o prompt da rotina e ligue os conectores Windsor.ai, Google Drive, Google Sheets e **Supabase**.
2. Rode as migrations de `supabase/migrations` em ordem e carregue os dados iniciais (`supabase/seed*.sql`).
3. Confira na rodada seguinte: o painel mostra as linhas novas em **Últimos 7 dias** e em **Histórico**, e imagens, serviços e conteúdo aprovados mudam de situação.
