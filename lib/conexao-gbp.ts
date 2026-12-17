// Situação da conexão de um perfil com o Google (Composio). Sem imports: os testes rodam direto no Node.

export type ConexaoGbp = {
  conectado_em: string;
  ultima_leitura: string | null;
  ultimo_erro: string | null;
};

export type SituacaoConexao = "sem_conexao" | "erro" | "nunca_lida" | "parada" | "ok";

export const HORAS_ATE_PARADA = 48; // sem leitura há mais que isso, o painel avisa

export function situacaoDaConexao(conexao: ConexaoGbp | null, agora: Date): SituacaoConexao {
  if (!conexao) return "sem_conexao";
  if (conexao.ultimo_erro) return "erro";
  if (!conexao.ultima_leitura) return "nunca_lida";
  const horas = (agora.getTime() - Date.parse(conexao.ultima_leitura)) / 3_600_000;
  return horas > HORAS_ATE_PARADA ? "parada" : "ok";
}

const TEXTO_DA_SITUACAO: Record<SituacaoConexao, string> = {
  sem_conexao: "Sem conexão com o Google",
  erro: "Última leitura falhou",
  nunca_lida: "Conectado, ainda sem leitura",
  parada: "Sem leitura há mais de 2 dias",
  ok: "Conectado e lido",
};

export const textoDaSituacao = (s: SituacaoConexao) => TEXTO_DA_SITUACAO[s];

// Data e hora no horário de Brasília, no formato dd/mm às hh:mm.
export function dataHoraBR(iso: string): string {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const pegar = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${pegar("day")}/${pegar("month")} às ${pegar("hour")}:${pegar("minute")}`;
}
