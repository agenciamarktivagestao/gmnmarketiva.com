import { test } from "node:test";
import assert from "node:assert/strict";
import {
  avaliacoesDoMes,
  coberturaDoMes,
  diasNoMes,
  mesAnterior,
  mesesDisponiveis,
  montarResultado,
  nomeDoArquivo,
  rankingDoMes,
  rotuloDoMes,
  ultimoDiaDoMes,
} from "./resultados.ts";
import type { DiaDesempenho } from "./desempenho.ts";
import type { Medicao } from "./ranking.ts";

const somarDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

// Um dia com números simples: 10 aparições (3 + 3 + 2 + 2), 1 ligação, 1 rota e 2 cliques no site
const umDia = (dia: string, extra: Partial<DiaDesempenho> = {}): DiaDesempenho => ({
  dia,
  maps_pc: 3,
  busca_pc: 3,
  maps_cel: 2,
  busca_cel: 2,
  ligacoes: 1,
  rotas: 1,
  cliques_site: 2,
  reservas: 0,
  ...extra,
});

const intervalo = (de: string, ate: string, extra: Partial<DiaDesempenho> = {}): DiaDesempenho[] => {
  const dias: DiaDesempenho[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) dias.push(umDia(d, extra));
  return dias;
};

test("meses: o último dia conta ano bissexto e virada de ano", () => {
  assert.equal(ultimoDiaDoMes("2026-11"), "2026-11-30");
  assert.equal(ultimoDiaDoMes("2026-12"), "2026-12-31");
  assert.equal(ultimoDiaDoMes("2027-02"), "2027-02-28");
  assert.equal(ultimoDiaDoMes("2028-02"), "2028-02-29");
  assert.equal(diasNoMes("2028-02"), 29);
  assert.equal(mesAnterior("2027-01"), "2026-12");
  assert.equal(mesAnterior("2026-11"), "2026-10");
  assert.equal(rotuloDoMes("2026-11"), "novembro de 2026");
});

test("cobertura: um dia faltando deixa o mês incompleto", () => {
  const completo = intervalo("2026-11-01", "2026-11-30");
  assert.deepEqual(coberturaDoMes(completo, "2026-11"), { diasComDado: 30, diasDoMes: 30, completa: true });
  const furado = completo.filter((d) => d.dia !== "2026-11-24");
  const c = coberturaDoMes(furado, "2026-11");
  assert.equal(c.diasComDado, 29);
  assert.equal(c.completa, false);
});

test("meses disponíveis: só os meses com todos os dias, do mais novo para o mais antigo", () => {
  // Como o banco hoje: começa em 28/10 e vai até 04/12
  const dias = intervalo("2026-10-28", "2026-12-04");
  assert.deepEqual(mesesDisponiveis(dias), ["2026-11"]);
  const maisUm = intervalo("2026-10-01", "2026-12-31");
  assert.deepEqual(mesesDisponiveis(maisUm), ["2026-12", "2026-11", "2026-10"]);
  assert.deepEqual(mesesDisponiveis([]), []);
});

test("montarResultado: mês incompleto ou inválido não vira relatório", () => {
  const dias = intervalo("2026-11-01", "2026-11-29");
  assert.equal(montarResultado({ mes: "2026-11", dias }), null);
  assert.equal(montarResultado({ mes: "2026-13", dias }), null);
  assert.equal(montarResultado({ mes: "novembro", dias }), null);
});

test("montarResultado: soma o mês e não compara quando o mês anterior está incompleto", () => {
  // Outubro só tem de 28 a 31: não dá para dizer que novembro subiu ou caiu
  const dias = intervalo("2026-10-28", "2026-11-30");
  const r = montarResultado({ mes: "2026-11", dias });
  assert.ok(r);
  assert.equal(r.rotulo, "novembro de 2026");
  assert.equal(r.de, "2026-11-01");
  assert.equal(r.ate, "2026-11-30");
  assert.equal(r.totais.aparicoes, 300);
  assert.equal(r.totais.ligacoes, 30);
  assert.equal(r.totais.rotas, 30);
  assert.equal(r.totais.cliques_site, 60);
  assert.equal(r.totais.contatos, 120);
  assert.equal(r.anterior, null);
  assert.equal(r.comparativo, null);
  assert.equal(r.anteriorRotulo, "outubro de 2026");
  assert.equal(r.porDia.length, 30);
  assert.equal(r.porDia[0].dia, "2026-11-01");
  assert.equal(r.porDia[0].valor, 10);
});

test("montarResultado: com o mês anterior completo, compara cada número", () => {
  const outubro = intervalo("2026-10-01", "2026-10-31", { ligacoes: 1, rotas: 0, cliques_site: 0 });
  const novembro = intervalo("2026-11-01", "2026-11-30", { maps_pc: 6, ligacoes: 1, rotas: 0, cliques_site: 0 });
  const r = montarResultado({ mes: "2026-11", dias: [...outubro, ...novembro] });
  assert.ok(r?.comparativo);
  assert.ok(r.anterior);
  assert.equal(r.anterior.aparicoes, 310); // 31 dias x 10
  assert.equal(r.totais.aparicoes, 390); // 30 dias x 13
  assert.equal(r.comparativo.aparicoes.sentido, "subiu");
  assert.equal(r.comparativo.aparicoes.delta, 80);
  assert.equal(r.comparativo.aparicoes.pct, 26);
  assert.equal(r.comparativo.ligacoes.sentido, "caiu"); // 30 contra 31
  assert.equal(r.comparativo.ligacoes.delta, -1);
  assert.equal(r.comparativo.rotas.sentido, "igual"); // zero contra zero
});

test("montarResultado: de onde vieram as aparições, em porcentagem que fecha com o total", () => {
  const r = montarResultado({ mes: "2026-11", dias: intervalo("2026-11-01", "2026-11-30") });
  assert.ok(r);
  assert.equal(r.origens.length, 4);
  assert.equal(r.origens.reduce((t, o) => t + o.n, 0), r.totais.aparicoes);
  const maior = r.origens[0];
  assert.equal(maior.n, 90); // maps_pc e busca_pc empatam em 3 por dia; o primeiro da ordenação fica no topo
  assert.equal(maior.pct, 30);
});

test("montarResultado: de cada 100 aparições só aparece com base suficiente", () => {
  const pouco = montarResultado({ mes: "2026-11", dias: intervalo("2026-11-01", "2026-11-30", { maps_pc: 1, busca_pc: 1, maps_cel: 0, busca_cel: 1 }) });
  assert.ok(pouco);
  assert.equal(pouco.totais.aparicoes, 90);
  assert.equal(pouco.taxa, null);
  const bastante = montarResultado({ mes: "2026-11", dias: intervalo("2026-11-01", "2026-11-30") });
  assert.ok(bastante?.taxa);
  assert.equal(bastante.taxa.ligacoes, 10);
  assert.equal(bastante.taxa.cliques_site, 20);
});

test("avaliações: soma o mês e avisa quando só parte dos dias foi lida", () => {
  const linhas = [
    { dia: "2026-11-09", recebidas: 2, respondidas: 2 },
    { dia: "2026-11-10", recebidas: 0, respondidas: 0 },
    { dia: "2026-11-18", recebidas: 4, respondidas: 3 },
    { dia: "2026-12-01", recebidas: 9, respondidas: 9 },
  ];
  const nov = avaliacoesDoMes(linhas, "2026-11");
  assert.ok(nov);
  assert.equal(nov.recebidas, 6);
  assert.equal(nov.respondidas, 5);
  assert.equal(nov.de, "2026-11-09");
  assert.equal(nov.ate, "2026-11-18");
  assert.equal(nov.completa, false);
  assert.equal(avaliacoesDoMes(linhas, "2026-10"), null);
});

test("avaliações: com todos os dias do mês lidos, a leitura é completa", () => {
  const linhas = [];
  for (let d = "2026-11-01"; d <= "2026-11-30"; d = somarDias(d, 1)) linhas.push({ dia: d, recebidas: 1, respondidas: 1 });
  const nov = avaliacoesDoMes(linhas, "2026-11");
  assert.ok(nov);
  assert.equal(nov.completa, true);
  assert.equal(nov.recebidas, 30);
});

const medicao = (dia: string, posicoes: (number | null)[], palavra = "dentista londrina"): Medicao => ({
  cliente_id: "c1",
  dia,
  palavra,
  grade: 3,
  espacamento_km: 4,
  posicoes,
  fonte: "geogrid",
});

test("ranking: sem medição no mês não aparece", () => {
  assert.equal(rankingDoMes([], "2026-11"), null);
  // medição de outubro não vale para novembro
  assert.equal(rankingDoMes([medicao("2026-10-20", [1, 1, 1, 1, 1, 1, 1, 1, 1])], "2026-11"), null);
});

test("ranking: usa a medição mais recente até o fim do mês e ignora as de depois", () => {
  const r = rankingDoMes(
    [
      medicao("2026-11-05", [1, 2, 4, 3, 1, 6, 8, 12, 21]),
      medicao("2026-11-20", [1, 1, 2, 3, 1, 2, 8, 12, 21]),
      medicao("2026-12-05", [1, 1, 1, 1, 1, 1, 1, 1, 1]),
    ],
    "2026-11",
  );
  assert.ok(r);
  assert.equal(r.palavras.length, 1);
  const p = r.palavras[0];
  assert.equal(p.dia, "2026-11-20");
  assert.equal(p.noTop3, 66.7); // 6 dos 9 pontos no top 3
  assert.equal(p.aparece, 88.9); // 8 dos 9 entre os 20 primeiros
  assert.equal(r.noTop3Medio, 66.7);
  assert.notEqual(p.mudanca, "primeira medição"); // há a de 05/11 para comparar
});

test("ranking: a primeira medição da palavra diz que é a primeira", () => {
  const r = rankingDoMes([medicao("2026-11-20", [1, 2, 4, 3, 1, 6, 8, 12, 21])], "2026-11");
  assert.ok(r);
  assert.equal(r.palavras[0].mudanca, "primeira medição");
});

test("ranking: a média de presença junta todas as palavras", () => {
  const r = rankingDoMes(
    [
      medicao("2026-11-20", [1, 1, 1, 1, 1, 1, 1, 1, 1], "dentista londrina"), // 100%
      medicao("2026-11-20", [9, 9, 9, 9, 9, 9, 9, 9, 9], "clareamento dental"), // 0%
    ],
    "2026-11",
  );
  assert.ok(r);
  assert.equal(r.palavras.length, 2);
  assert.equal(r.noTop3Medio, 50);
});

test("nome do arquivo: sem acento, sem espaço e com o mês", () => {
  assert.equal(nomeDoArquivo("clinica-central-norte", "2026-11"), "resultados-2026-11-clinica-central-norte.pdf");
  assert.equal(nomeDoArquivo("Ótica João Cândido", "2026-11"), "resultados-2026-11-otica-joao-candido.pdf");
  assert.equal(nomeDoArquivo("///", "2026-11"), "resultados-2026-11-cliente.pdf");
});
