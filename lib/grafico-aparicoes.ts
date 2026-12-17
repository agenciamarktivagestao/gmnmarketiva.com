import { somarDiasNaData, type DiaDesempenho } from "./desempenho.ts";

// Aparições por dia (Maps e Busca, celular e computador) nos `n` dias até `ate`. Dia sem dado vira null.
export function serieDeAparicoes(dias: DiaDesempenho[], ate: string, n: number): (number | null)[] {
  const porDia = new Map(dias.map((d) => [d.dia, d.maps_pc + d.busca_pc + d.maps_cel + d.busca_cel]));
  return Array.from({ length: n }, (_, i) => porDia.get(somarDiasNaData(ate, i - (n - 1))) ?? null);
}

// Pontos de uma linha em SVG. A escala começa em zero, para a altura ser honesta.
// Dia sem dado não tem ponto: a linha pula por ele.
export function pontosDoGrafico(valores: (number | null)[], largura: number, altura: number): { linha: string; area: string } {
  const presentes = valores.flatMap((v, i) => (v === null ? [] : [{ v, i }]));
  if (presentes.length === 0) return { linha: "", area: "" };
  const max = Math.max(...presentes.map((p) => p.v));
  const passo = valores.length > 1 ? largura / (valores.length - 1) : 0;
  const pontos = presentes.map(({ v, i }) => {
    const y = max === 0 ? altura : altura - (v / max) * altura;
    return `${(i * passo).toFixed(1)},${y.toFixed(1)}`;
  });
  const primeiroX = (presentes[0].i * passo).toFixed(1);
  const ultimoX = (presentes[presentes.length - 1].i * passo).toFixed(1);
  return { linha: pontos.join(" "), area: `${pontos.join(" ")} ${ultimoX},${altura} ${primeiroX},${altura}` };
}
