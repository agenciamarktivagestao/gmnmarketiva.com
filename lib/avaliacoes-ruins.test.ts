import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DESFECHO_MANTIDA,
  DESFECHO_RESPOSTA,
  DESFECHO_SUMIU,
  DESFECHO_TROCA,
  LIMITE_DESFECHO,
  agruparPorCliente,
  conferenciaDoAlerta,
  contarPorNota,
  gerarRespostaPadrao,
  respostaInicial,
  limparDesfecho,
  motivoRotulo,
  primeiroNome,
  separarAlertas,
} from "./avaliacoes-ruins.ts";
import type { AlertaAvaliacao } from "./avaliacoes-ruins.ts";

const AGORA = "2026-11-27T12:00:00Z";

const alerta = (id: string, extra: Partial<AlertaAvaliacao> = {}): AlertaAvaliacao => ({
  id,
  cliente_id: "c1",
  review_id: `r-${id}`,
  avaliador: `Pessoa ${id}`,
  estrelas: 1,
  texto: null,
  avaliada_em: "2026-11-26",
  motivo: "nota",
  motivo_detalhe: null,
  situacao: "nova",
  detectada_em: "2026-11-27T05:40:00Z",
  tratada_em: null,
  tratada_por: null,
  desfecho: null,
  resposta_sugerida: null,
  resposta_atual: null,
  conferida_em: null,
  no_google: null,
  ...extra,
});

const cliente = (id: string, nome: string) => ({
  id,
  slug: id,
  nome,
  categoria: null,
  cidade: null,
  gbp_location: null,
  servicos_padrao: 0,
  ordem: 0,
});

test("as novas vêm da nota mais baixa para a mais alta e, na mesma nota, da mais antiga", () => {
  const { novas } = separarAlertas(
    [
      alerta("a", { estrelas: 3 }),
      alerta("b", { estrelas: 1, detectada_em: "2026-11-25T05:40:00Z" }),
      alerta("c", { estrelas: 1, detectada_em: "2026-11-27T05:40:00Z" }),
    ],
    AGORA,
  );
  assert.deepEqual(
    novas.map((a) => a.id),
    ["b", "c", "a"],
  );
});

test("na mesma nota, de clientes diferentes, a avaliação mais antiga vem antes; nota menor sempre primeiro", () => {
  const { novas } = separarAlertas(
    [
      alerta("recente", { estrelas: 2, cliente_id: "c2", detectada_em: "2026-11-26T09:00:00Z" }),
      alerta("antiga", { estrelas: 2, cliente_id: "c1", detectada_em: "2026-11-20T09:00:00Z" }),
      alerta("nota-1", { estrelas: 1, detectada_em: "2026-11-27T09:00:00Z" }),
    ],
    AGORA,
  );
  assert.deepEqual(
    novas.map((a) => a.id),
    ["nota-1", "antiga", "recente"],
  );
});

test("uma avaliação tratada fica na lista só por 30 dias", () => {
  const { novas, tratadas } = separarAlertas(
    [
      alerta("a", { situacao: "tratada", tratada_em: "2026-11-20T10:00:00Z" }),
      alerta("b", { situacao: "tratada", tratada_em: "2026-10-20T10:00:00Z" }),
      alerta("c"),
    ],
    AGORA,
  );
  assert.deepEqual(
    novas.map((a) => a.id),
    ["c"],
  );
  assert.deepEqual(
    tratadas.map((a) => a.id),
    ["a"],
  );
});

test("o agrupamento deixa de fora o cliente sem alerta e põe primeiro quem tem mais novas", () => {
  const clientes = [cliente("c1", "Zero a Sete"), cliente("c2", "Clínica"), cliente("c3", "Brava Motors")];
  const grupos = agruparPorCliente(
    [alerta("a", { cliente_id: "c2" }), alerta("b", { cliente_id: "c2" }), alerta("c", { cliente_id: "c1" })],
    clientes,
    AGORA,
  );
  assert.deepEqual(
    grupos.map((g) => g.cliente.nome),
    ["Clínica", "Zero a Sete"],
  );
  assert.equal(grupos[0].novas.length, 2);
});

test("empate de novas desempata pelo nome do cliente, em ordem alfabética do português", () => {
  const clientes = [cliente("c1", "Óticas Gouveia"), cliente("c2", "Aline"), cliente("c3", "Brava")];
  const grupos = agruparPorCliente(
    [alerta("a", { cliente_id: "c1" }), alerta("b", { cliente_id: "c2" }), alerta("c", { cliente_id: "c3" })],
    clientes,
    AGORA,
  );
  assert.deepEqual(
    grupos.map((g) => g.cliente.nome),
    ["Aline", "Brava", "Óticas Gouveia"],
  );
});

test("cliente que só tem alerta tratado antigo não aparece", () => {
  const grupos = agruparPorCliente([alerta("a", { situacao: "tratada", tratada_em: "2026-09-01T10:00:00Z" })], [cliente("c1", "X")], AGORA);
  assert.equal(grupos.length, 0);
});

test("a contagem por nota inclui as notas 4 e 5 de comentário negativo", () => {
  const porNota = contarPorNota([alerta("a", { estrelas: 1 }), alerta("b", { estrelas: 1 }), alerta("c", { estrelas: 5, motivo: "comentario" })]);
  assert.equal(porNota[1], 2);
  assert.equal(porNota[5], 1);
  assert.equal(porNota[3], 0);
});

test("o desfecho perde espaços sobrando e respeita o limite", () => {
  assert.equal(limparDesfecho("  Respondida   pelo\ndono  "), "Respondida pelo dono");
  assert.equal(limparDesfecho(null), "");
  assert.equal(limparDesfecho("a".repeat(500)).length, LIMITE_DESFECHO);
});

test("cada motivo tem um rótulo em português", () => {
  assert.equal(motivoRotulo("nota"), "Nota baixa");
  assert.equal(motivoRotulo("comentario"), "Comentário negativo");
  assert.equal(motivoRotulo("nota_e_comentario"), "Nota baixa e comentário negativo");
});

test("o primeiro nome vem com a inicial maiúscula e sem sobras", () => {
  assert.equal(primeiroNome("deisy mery"), "Deisy");
  assert.equal(primeiroNome("  KETI   Xavier"), "Keti");
  assert.equal(primeiroNome("Maria Eduarda Mendes Martins"), "Maria");
  assert.equal(primeiroNome("123 ???"), "");
  assert.equal(primeiroNome(""), "");
});

test("a resposta sugerida lamenta, pede contato e não promete nada", () => {
  const r = gerarRespostaPadrao({ avaliador: "keti xavier", texto: "Passei por uma situação ruim." });
  assert.ok(r.startsWith("Keti, agradecemos o relato"));
  assert.match(r, /lamentamos que a experiência não tenha sido boa/);
  assert.match(r, /telefone ou WhatsApp do perfil/);
  assert.ok(r.length <= 300);
  // nada de preço, prazo, garantia, desconto, reembolso, culpa ou número
  assert.doesNotMatch(r, /pre[çc]o|prazo|garantia|desconto|reembolso|desculp|culpa|\d|\{nome\}/i);
});

test("sem comentário, a resposta agradece a avaliação; sem nome, começa com maiúscula", () => {
  const r = gerarRespostaPadrao({ avaliador: "???", texto: null });
  assert.ok(r.startsWith("Agradecemos a avaliação e lamentamos"));
  assert.doesNotMatch(r, /relato/);
});

test("a assinatura do cliente vai em um parágrafo à parte, e só quando existe", () => {
  const com = gerarRespostaPadrao({ avaliador: "Ana", texto: "x", assinatura: "  Equipe Óticas Gouveia " });
  assert.ok(com.endsWith("\n\nEquipe Óticas Gouveia"));
  assert.equal(gerarRespostaPadrao({ avaliador: "Ana", texto: "x", assinatura: "   " }).includes("\n"), false);
  assert.equal(gerarRespostaPadrao({ avaliador: "Ana", texto: "x" }).includes("\n"), false);
});

test("o desfecho da resposta aprovada cabe no limite e não fala em denúncia", () => {
  assert.ok(DESFECHO_RESPOSTA.length <= LIMITE_DESFECHO);
  assert.doesNotMatch(DESFECHO_RESPOSTA, /denunci/i);
});

test("o campo da equipe começa com a resposta que a rotina montou, e só cai no modelo padrão quando não há", () => {
  const montada = "Ana, lamentamos o ocorrido. Fale com a equipe da clínica pelo WhatsApp do perfil.\n\nEquipe da Clínica";
  const a = alerta("a1", { avaliador: "ana silva", texto: "ruim", resposta_sugerida: `  ${montada}  ` });
  assert.equal(respostaInicial(a, "Assinatura geral"), montada);
  // sem resposta montada (alerta antigo ou lançado à mão): modelo padrão, com a assinatura do cliente
  const sem = alerta("a2", { avaliador: "ana silva", texto: "ruim", resposta_sugerida: "   " });
  const r = respostaInicial(sem, "Assinatura geral");
  assert.ok(r.startsWith("Ana, agradecemos o relato"));
  assert.ok(r.endsWith("\n\nAssinatura geral"));
});

test("o desfecho de resposta mantida cabe no limite e não promete nada que não aconteceu", () => {
  assert.ok(DESFECHO_MANTIDA.length <= LIMITE_DESFECHO);
  assert.doesNotMatch(DESFECHO_MANTIDA, /denunci|publicad/i);
});

test("o desfecho de troca avisa que a resposta atual será substituída e cabe no limite", () => {
  assert.ok(DESFECHO_TROCA.length <= LIMITE_DESFECHO);
  assert.match(DESFECHO_TROCA, /substitui/);
  assert.notEqual(DESFECHO_TROCA, DESFECHO_RESPOSTA);
});

test("a conferência no Google diz o que a rotina achou e avisa quando nunca foi conferida ou a avaliação sumiu", () => {
  const nunca = conferenciaDoAlerta(alerta("n1"));
  assert.equal(nunca.conferido, false);
  assert.equal(nunca.tom, "atencao");
  assert.match(nunca.texto, /Ainda não conferido/);

  const quando = "2026-12-04T05:40:00Z";
  const sem = conferenciaDoAlerta(alerta("n2", { conferida_em: quando, no_google: "sem_resposta" }));
  assert.deepEqual([sem.conferido, sem.tom], [true, "ok"]);
  assert.match(sem.texto, /ainda não respondeu/);

  const resp = conferenciaDoAlerta(alerta("n3", { conferida_em: quando, no_google: "respondida" }));
  assert.deepEqual([resp.conferido, resp.tom], [true, "ok"]);
  assert.match(resp.texto, /já respondeu/);

  const sumiu = conferenciaDoAlerta(alerta("n4", { conferida_em: quando, no_google: "sumiu" }));
  assert.deepEqual([sumiu.conferido, sumiu.tom], [true, "atencao"]);
  assert.match(sumiu.texto, /não aparece mais/);

  // resultado sem data (ou data sem resultado) não vale como conferência
  assert.equal(conferenciaDoAlerta(alerta("n5", { no_google: "sem_resposta" })).conferido, false);
  assert.equal(conferenciaDoAlerta(alerta("n6", { conferida_em: quando })).conferido, false);
});

test("o desfecho de avaliação sumida cabe no limite e diz que não há o que responder", () => {
  assert.ok(DESFECHO_SUMIU.length <= LIMITE_DESFECHO);
  assert.match(DESFECHO_SUMIU, /não aparece mais/);
  assert.doesNotMatch(DESFECHO_SUMIU, /denunci/i);
});
