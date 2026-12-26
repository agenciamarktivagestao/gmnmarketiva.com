// Alertas de avaliação ruim: quais alertas abertos entram, em que ordem, e quais estão atrasados.
// Função pura: sem rede, sem banco, sem imports. "Agora" entra como parâmetro; a função não lê o relógio.
// Entrada no formato de alertas_avaliacao (estrelas, texto, detectada_em, situacao).

// Regra: avaliação ruim = nota de 1 a 3, ou comentário negativo com nota 4 ou 5.
export const NOTA_RUIM_ATE = 3;

// Destaca alerta aberto há MAIS de 3 dias (exatamente 3 dias não destaca).
export const DIAS_PARA_DESTACAR = 3;

const MS_POR_DIA = 86_400_000;

// Palavras de corte do comentário negativo. Lista explícita. Esta é a primeira versão aprovada.
// Comparação sem maiúsculas e sem acentos, e só no início de uma palavra:
// "pior" pega "piorou"; "ruim" não pega "superruim".
// Pendência: negação ainda não é tratada. "não é ruim" conta como negativo (a regra não entende a negação).
export const PALAVRAS_NEGATIVAS: readonly string[] = [
  "péssim",
  "horrív",
  "ruim",
  "pior",
  "decepc",
  "golpe",
  "fraude",
  "enganad",
  "reclam",
  "vergonh",
  "absurd",
  "lixo",
  "nunca mais",
  "não recomendo",
  "demorou muito",
];

export type MotivoAlerta = "nota" | "comentario" | "nota_e_comentario";
export type SituacaoAlerta = "nova" | "tratada";

export type AvaliacaoEntrada = {
  id: string;
  avaliador: string;
  estrelas: number | null; // nulo ou fora de 1 a 5: não é avaliado
  texto: string | null; // nulo, vazio ou só espaços: sem comentário
  detectada_em: string | null; // ISO 8601; é a data de abertura do alerta
  situacao: SituacaoAlerta; // só "nova" (aberto) entra; "tratada" é ignorado
};

export type Alerta = {
  id: string;
  avaliador: string;
  estrelas: number;
  motivo: MotivoAlerta;
  detectada_em: string | null;
  dataValida: boolean; // false = data ausente, não lida ou no futuro
  diasAberto: number | null; // dias inteiros desde a abertura; null se a data é inválida
  destacado: boolean; // aberto há mais de DIAS_PARA_DESTACAR dias
};

export type ResultadoAlertas = {
  alertas: Alerta[];
  semNotaValida: number; // alertas abertos sem nota de 1 a 5: não entram na lista
};

const normalizar = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const escaparRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PADROES_NEGATIVOS = PALAVRAS_NEGATIVAS.map(
  (p) => new RegExp(`(?:^|[^a-z0-9])${escaparRegex(normalizar(p))}`),
);

// Verdadeiro se o comentário contém alguma palavra de corte. Nulo ou vazio é sempre falso.
export function comentarioNegativo(texto: string | null | undefined): boolean {
  if (typeof texto !== "string") return false;
  const limpo = normalizar(texto.trim());
  if (!limpo) return false;
  return PADROES_NEGATIVOS.some((re) => re.test(limpo));
}

const notaValida = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5;

// Alertas abertos que são avaliação ruim, do mais urgente ao menos urgente.
// agora: ISO 8601. Lança RangeError se for inválido, porque sem ele não há como calcular os dias.
export function alertasAbertos(avaliacoes: readonly AvaliacaoEntrada[], agora: string): ResultadoAlertas {
  const agoraMs = Date.parse(agora);
  if (Number.isNaN(agoraMs)) throw new RangeError("agora precisa ser uma data ISO válida");

  let semNotaValida = 0;
  const itens: { alerta: Alerta; momento: number }[] = [];

  for (const av of avaliacoes) {
    if (av.situacao !== "nova") continue;
    if (!notaValida(av.estrelas)) {
      semNotaValida++;
      continue;
    }
    const nota = av.estrelas;
    const negativo = comentarioNegativo(av.texto);
    let motivo: MotivoAlerta;
    if (nota <= NOTA_RUIM_ATE) motivo = negativo ? "nota_e_comentario" : "nota";
    else if (negativo) motivo = "comentario";
    else continue;

    const momento = av.detectada_em == null ? NaN : Date.parse(av.detectada_em);
    const dataValida = !Number.isNaN(momento) && momento <= agoraMs;
    const decorrido = dataValida ? agoraMs - momento : null;

    itens.push({
      momento: dataValida ? momento : NaN,
      alerta: {
        id: av.id,
        avaliador: av.avaliador,
        estrelas: nota,
        motivo,
        detectada_em: av.detectada_em,
        dataValida,
        diasAberto: decorrido === null ? null : Math.floor(decorrido / MS_POR_DIA),
        destacado: decorrido !== null && decorrido > DIAS_PARA_DESTACAR * MS_POR_DIA,
      },
    });
  }

  // Nota mais baixa primeiro; depois o mais antigo; alerta com data inválida vai para o fim da sua nota; por último o id
  itens.sort((a, b) => {
    if (a.alerta.estrelas !== b.alerta.estrelas) return a.alerta.estrelas - b.alerta.estrelas;
    const aSem = Number.isNaN(a.momento);
    const bSem = Number.isNaN(b.momento);
    if (aSem !== bSem) return aSem ? 1 : -1;
    if (!aSem && a.momento !== b.momento) return a.momento - b.momento;
    return a.alerta.id < b.alerta.id ? -1 : a.alerta.id > b.alerta.id ? 1 : 0;
  });

  return { alertas: itens.map((i) => i.alerta), semNotaValida };
}
