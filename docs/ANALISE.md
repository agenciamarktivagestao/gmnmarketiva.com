# Análise do sistema (fase 0)

Mapa do "Marktiva · Perfis" antes de qualquer alteração. Nada aqui muda código; a ordem de entrega e as decisões ficam para aprovação.

Estado verificado em 22/12/2026: branch `integracao-google-direta` no commit `7244698`. Testes: 290 passando. `tsc`: sem erros. Build: concluído. Produção (Vercel): ainda no código antigo (último deploy de produção registrado no GitHub: `bf91719`), porque os commits novos só chegaram ao GitHub agora.

## 1. Estrutura

- `app/`: rotas (App Router, Next 16).
  - `app/(painel)/`: telas do painel, protegidas por login.
  - `app/login/`, `app/auth/confirm/`: entrada e confirmação.
  - `app/p/[token]/`: link de acompanhamento do cliente, sem login, com token secreto.
  - `app/gbp/publicar/`, `app/gbp/sincronizar/`: rotas de agendamento (ver seção 3).
  - `app/actions.ts`: ações do servidor (Publicar agora, Atualizar agora).
- `components/`: 57 componentes de interface.
- `lib/`: regras de negócio, leitura do Google, dados, demonstração. Cerca de 70 arquivos, 30 deles com teste.
- `supabase/migrations/`: 22 migrações. `supabase/seed.sql` e `data/seed.json`: dados de exemplo.
- `docs/`: documentação de rotina, painel, ranking e link do cliente.
- `proxy.ts`: renova a sessão do Supabase e manda quem não entrou para `/login`.
- `vercel.json`: um cron, `/gbp/publicar`, às 06:00 UTC (03:00 em Brasília).

## 2. Telas e rotas

Telas do painel (todas em `app/(painel)/`):

| Rota | O que é |
|---|---|
| `/` | Clientes: lista com situação de cada conta, resumo de decisões |
| `/pendencias`, `/pendencias/triagem` | Decisões: o que espera aprovação |
| `/semana` | Números da semana |
| `/rotina` | Sistema: estado da rotina diária |
| `/clientes/[slug]` | Visão geral do cliente |
| `/clientes/[slug]/perfil` | Perfil no Google (âncoras: nome, horário, atributos, fotos, avaliações, posts) |
| `/clientes/[slug]/desempenho`, `/semana`, `/diretrizes`, `/servicos`, `/imagens` | Partes do cliente |
| `/clientes/[slug]/resultados.pdf` | PDF de resultados (rota de API) |
| `/conteudo`, `/historico`, `/novidades`, `/equipe`, `/diretrizes`, `/desempenho`, `/avaliacoes-ruins`, `/relatorio/[slug]` | Demais telas |

Fora do painel: `/login`, `/auth/confirm`, `/p/[token]`.

## 3. Rotas de API e agendamento

- `/gbp/publicar`: cron da Vercel, às 03:00 de Brasília. Exige `CRON_SECRET`. Roda, em ordem: importação do Drive, fotos, respostas aprovadas e concorrentes (segundas).
- `/gbp/sincronizar`: grava métricas diárias e o estado da conexão do Google.
- `/clientes/[slug]/resultados.pdf`: gera o PDF.
- `/auth/confirm`: confirmação de conta.

Há também uma rotina externa (Windsor + Supabase, 02:37), documentada em `docs/rotina-sistema.md`. Ela grava `perfis_leitura` e publica respostas aprovadas. Não está neste repositório.

## 4. Dados

Tabelas (25 nas migrações): `clientes`, `gbp_conexoes`, `perfis_leitura`, `diagnosticos`, `midias`, `conteudos`, `pendencias`, `historico`, `alertas_avaliacao`, `desempenho_avaliacoes`, `desempenho_diario`, `desempenho_ranking`, `desempenho_reputacao`, `desempenho_termos`, `concorrentes`, `diretrizes`, `equipe`, `servicos`, `acessos_cliente`, `comentarios`, `execucoes`, `mudancas_sistema`, `mudancas_vistas`, `rotina_ajustes`, `rotina_clientes`.

## 5. Integrações e variáveis

- Google Business Profile e Google Drive: via Composio (`COMPOSIO_API_KEY`, `COMPOSIO_DRIVE_CONEXAO_ID`). Leituras ao vivo em `lib/gbp-composio.ts`. Escritas (resposta, foto) em `lib/gbp-publicar.ts` e `lib/drive-imagens.ts`, bloqueadas até a versão do toolkit ser fixada.
- Supabase: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (ou `..._PUBLISHABLE_KEY`), `SUPABASE_SERVICE_ROLE_KEY` (só no servidor).
- Cron: `CRON_SECRET`.
- Windsor: rotina externa, fora do código.
- WhatsApp: só links `wa.me` nos cartões. Nenhum envio de mensagem.
- Modo demonstração: quando faltam as chaves do Supabase, `proxy.ts` deixa passar e as telas usam dados de `*-demo.ts`.

## 6. Autenticação

- Supabase Auth por e-mail e senha (`/login`).
- `proxy.ts` manda para `/login` quem não entrou. Públicas: `/login`, `/auth`, `/p/`, `/gbp/publicar` (esta última confere `CRON_SECRET` na própria rota).

## 7. Verificação atual

- `npm test`: 290 passam, 0 falham.
- `npx tsc --noEmit`: sem erros.
- `npx next build`: concluído.
- Teste de ponta a ponta: não feito. Exige preview com login de teste (o preview atual pede login).

## 8. O que está quebrado (validado no código ou em produção)

1. **Leitura ao vivo do Google não chega à produção.** O site em produção mostra o erro "for user ID default", que é do commit `bf91719`. Solução: promover `7244698`. Verificado.
2. **Publicar no Google está bloqueado.** A versão do toolkit não está fixada (`COMPOSIO_TOOLKIT_VERSION_GOOGLE_BUSINESS_PROFILE`). Resposta, foto e "Publicar agora" falham com mensagem legível. Verificado no código; ainda não em produção.
3. **Dois publicadores possíveis de respostas.** A rotina externa (`docs/rotina-sistema.md`, linha 32) e o cron `/gbp/publicar` publicam respostas aprovadas. Pode haver publicação duplicada. Decisão pendente.
4. **"Leitura de 16/11/2026" não é data fixa.** Vem de `diagnosticos.lido_em` (`app/(painel)/page.tsx:137` e `:309`), pegando o último registro. A data é antiga porque a tabela não é atualizada desde 16/11. Causa: dados desatualizados, não código.
5. **"Ver a lista das 1" e "1 decisão espera por você" têm concordância errada.** `app/(painel)/page.tsx:248`.
6. **A agência aparece como cliente.** A consulta filtra só `ativo = true` (`lib/dados.ts:126`), e a linha da própria Marktiva está ativa (`data/seed.json`, `supabase/seed.sql`). Decisão pendente: marcar como interna, ou excluir da lista.
7. **Nome diferente na lista e no perfil.** A lista usa `clientes.nome`; o perfil usa o título do Google. Ex.: "Dra. Ana Luiza" x "Dra. Ana Luiza Gonçalves". Decisão pendente: qual nome é o canônico.
8. **Clínica duplicada.** `Clínica Dentária Central Norte`, com dois identificadores de local (`5133814843473666058` e `7456402941893137139`). Pelo código, um deles é de outra conta. Não verificado no banco.
9. **Conexão antiga do Composio ainda ativa** (`yom-stroil`). Três linhas de `gbp_conexoes` podem ainda apontar para ela. Não verificado no banco.

## 9. Dívida técnica

- Leitura do Google: cada carga da home faz várias chamadas por cliente. Com 17 clientes, o custo é alto. Leituras incompletas não são guardadas, então são refeitas a cada carga.
- Leituras usam `dangerouslySkipVersionCheck` (atalho). Trocar pela versão fixada e remover o atalho.
- Código de demonstração (`*-demo.ts`) junto do código de produção.
- Duas rotas publicam respostas (rotina externa e cron da Vercel), com regras que podem divergir.
- Arquivos sem rastreamento na raiz: `.agents/`, `.claude/`, `skills-lock.json`. Decidir se entram no `.gitignore`.
- `supabase/seed.sql` e `data/seed.json` com dados reais de clientes (nomes, endereços, IDs de local do Google).

## 10. Só aparência

- "Capa não lida agora" e "Logo não lida" repetidos em quase todo card. Hoje a causa é a leitura ao vivo (item 8.1). Some quando ela funcionar em produção.
- Bolinhas de status da tabela comparativa: verificar se o rótulo de texto sempre acompanha a cor (QA).
- Espaçamento e hierarquia dos cards: a rever com a estética.

## 11. Decisões que dependem de você

1. Qual publicador de respostas fica: rotina do Windsor ou cron da Vercel (item 8.3).
2. A agência deve sair da lista de clientes, ou ser marcada como interna (item 8.6).
3. Qual nome é o canônico do cliente (item 8.7).
4. Versão do toolkit a fixar na Vercel (item 8.2).
5. Suspender a resposta automática a avaliações de 4 e 5 estrelas, pela política do Google (ver `docs/rotina-sistema.md`).

## 12. Não verificado nesta fase

- Banco: contagens, duplicatas e as linhas de `gbp_conexoes`.
- Windsor: contas ativas e sessões expiradas.
- Rotina externa: existência e última execução.
- Produção após promoção.
- Teste visual de todas as telas, em desktop e mobile (fase QA).
