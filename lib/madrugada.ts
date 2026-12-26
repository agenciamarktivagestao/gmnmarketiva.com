// Resumo da última execução da rotina da madrugada.
// Função pura: sem rede, sem banco, sem imports. Os nomes de entrada seguem as colunas da tabela historico
// (tipo, ok, ocorreu_em). Números nulos, ausentes, negativos ou não finitos nunca entram como zero: viram "sem dado".

export const TIPO_RESPOSTA = "resposta";
export const TIPO_FOTO = "foto";

export type RegistroHistorico = {
  tipo: string;
  ok: boolean | null; // false = falha; true = deu certo; null/ausente = não dá para saber
  ocorreu_em: string | null; // ISO 8601
};

export type AvaliacoesDoCliente = {
  cliente_id: string;
  recebidas: number | null; // avaliações recebidas no período
  respondidas: number | null; // dessas, quantas têm resposta publicada
};

// Limites incluídos. Quando informada, só conta registro cuja data cai dentro dela.
export type Janela = { inicio: string; fim: string };

export type ResumoMadrugada = {
  respostasPublicadas: number;
  fotosImportadas: number;
  falhas: number; // ok === false, de qualquer tipo
  registrosIndeterminados: number; // ok nulo ou ausente: não entra em falhas nem em sucessos
  ignoradosPorJanela: number; // fora da janela, ou com data inválida quando há janela
  avaliacoesRecebidas: number | null; // null = nenhum cliente com dado completo
  avaliacoesRespondidas: number;
  clientesSemDado: number; // recebidas ou respondidas ausentes/inválidas: o cliente fica de fora do índice
  indiceResposta: number | "sem dado"; // respondidas / recebidas em %, 1 casa decimal
};

const contavel = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

export function resumirMadrugada(
  historico: readonly RegistroHistorico[],
  avaliacoes: readonly AvaliacoesDoCliente[],
  janela?: Janela,
): ResumoMadrugada {
  let inicio = -Infinity;
  let fim = Infinity;
  if (janela) {
    inicio = Date.parse(janela.inicio);
    fim = Date.parse(janela.fim);
    if (Number.isNaN(inicio) || Number.isNaN(fim) || inicio > fim) {
      throw new RangeError("janela inválida: use duas datas ISO, com início antes ou igual ao fim");
    }
  }

  let respostasPublicadas = 0;
  let fotosImportadas = 0;
  let falhas = 0;
  let registrosIndeterminados = 0;
  let ignoradosPorJanela = 0;

  for (const r of historico) {
    if (janela) {
      const quando = r.ocorreu_em == null ? NaN : Date.parse(r.ocorreu_em);
      if (!(quando >= inicio && quando <= fim)) {
        ignoradosPorJanela++;
        continue;
      }
    }
    if (r.ok === false) {
      falhas++;
    } else if (r.ok !== true) {
      registrosIndeterminados++;
    } else if (r.tipo === TIPO_RESPOSTA) {
      respostasPublicadas++;
    } else if (r.tipo === TIPO_FOTO) {
      fotosImportadas++;
    }
  }

  // Só entra no índice o cliente com recebidas E respondidas válidas, para não misturar números de clientes diferentes
  let recebidas = 0;
  let respondidas = 0;
  let clientesComDado = 0;
  let clientesSemDado = 0;
  for (const a of avaliacoes) {
    if (contavel(a.recebidas) && contavel(a.respondidas)) {
      recebidas += a.recebidas;
      respondidas += a.respondidas;
      clientesComDado++;
    } else {
      clientesSemDado++;
    }
  }

  return {
    respostasPublicadas,
    fotosImportadas,
    falhas,
    registrosIndeterminados,
    ignoradosPorJanela,
    avaliacoesRecebidas: clientesComDado > 0 ? recebidas : null,
    avaliacoesRespondidas: respondidas,
    clientesSemDado,
    indiceResposta: recebidas > 0 ? Math.round((respondidas / recebidas) * 1000) / 10 : "sem dado",
  };
}

// Texto para o painel: "66,7%" ou "sem dado". Nunca mostra 0 no lugar de dado ausente.
export function formatarIndiceResposta(indice: number | "sem dado"): string {
  return indice === "sem dado" ? "sem dado" : `${indice.toFixed(1).replace(".", ",")}%`;
}
