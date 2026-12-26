import type { Cliente } from "./tipos";

// Alertas de avaliação ruim. Este arquivo só importa tipos de outros: os testes rodam direto no Node.
// Quem decide o que é "ruim" é a rotina da madrugada: nota de 3 estrelas ou menos, ou comentário negativo mesmo com nota 4 ou 5.
// O painel só mostra o que a rotina gravou e deixa a equipe marcar como tratada.

export const DIAS_DAS_TRATADAS = 30; // quanto tempo uma avaliação tratada continua na lista
export const LIMITE_DESFECHO = 300;
export const LIMITE_RESPOSTA = 4000; // o mesmo teto que o painel aceita para qualquer resposta a avaliação
// Texto gravado como desfecho quando a equipe aprova a resposta sugerida no próprio cartão
export const DESFECHO_RESPOSTA = "Resposta aprovada no painel. A rotina publica na próxima rodada e confere no Google.";
// Texto gravado como desfecho quando a equipe troca uma resposta que a empresa já tinha publicado no Google
export const DESFECHO_TROCA = "Nova resposta aprovada no painel. Ela substitui a que está no Google; a rotina troca na próxima rodada e confere.";
// Texto gravado como desfecho quando a empresa já tinha respondido no Google e a equipe deixa essa resposta como está
export const DESFECHO_MANTIDA = "A empresa já respondeu no Google e a resposta foi mantida.";

// Texto gravado como desfecho quando a avaliação deixou de aparecer no perfil do Google (apagada, removida ou denunciada por outro caminho)
export const DESFECHO_SUMIU = "A avaliação não aparece mais no Google, então não há o que responder.";

export type MotivoAlerta = "nota" | "comentario" | "nota_e_comentario";
export type SituacaoAlerta = "nova" | "tratada";
// Resultado da última conferência da rotina no Google: existe sem resposta, existe e a empresa já respondeu, ou não aparece mais
export type NoGoogle = "sem_resposta" | "respondida" | "sumiu";

export type AlertaAvaliacao = {
  id: string;
  cliente_id: string;
  review_id: string | null;
  avaliador: string;
  estrelas: number;
  texto: string | null;
  avaliada_em: string | null; // AAAA-MM-DD
  motivo: MotivoAlerta;
  motivo_detalhe: string | null;
  situacao: SituacaoAlerta;
  detectada_em: string; // ISO
  tratada_em: string | null;
  tratada_por: string | null;
  desfecho: string | null;
  resposta_sugerida: string | null; // montada pela rotina no tom do cliente; a equipe edita e aprova
  resposta_atual: string | null; // o que a empresa já respondeu no Google (null = sem resposta)
  conferida_em: string | null; // ISO: última vez que a rotina releu esta avaliação no Google (null = nunca)
  no_google: NoGoogle | null; // o que a rotina encontrou nessa conferência
};

export const MOTIVOS: Record<MotivoAlerta, string> = {
  nota: "Nota baixa",
  comentario: "Comentário negativo",
  nota_e_comentario: "Nota baixa e comentário negativo",
};

export const motivoRotulo = (m: MotivoAlerta) => MOTIVOS[m] ?? MOTIVOS.nota;

// O que o cartão diz sobre a última conferência no Google. Sem conferência ou com a avaliação sumida, o tom é de atenção:
// a equipe não deve agir como se a avaliação ainda estivesse lá.
export function conferenciaDoAlerta(a: Pick<AlertaAvaliacao, "conferida_em" | "no_google">): {
  conferido: boolean;
  texto: string;
  tom: "ok" | "atencao";
} {
  if (!a.conferida_em || !a.no_google) return { conferido: false, texto: "Ainda não conferido no Google.", tom: "atencao" };
  if (a.no_google === "sumiu") return { conferido: true, texto: "a avaliação não aparece mais no perfil.", tom: "atencao" };
  if (a.no_google === "respondida") return { conferido: true, texto: "a avaliação está no perfil e a empresa já respondeu.", tom: "ok" };
  return { conferido: true, texto: "a avaliação está no perfil e a empresa ainda não respondeu.", tom: "ok" };
}

// Primeiro a nota mais baixa, depois a mais antiga: quem espera há mais tempo vai antes
const maisUrgente = (a: AlertaAvaliacao, b: AlertaAvaliacao) =>
  a.estrelas - b.estrelas || Date.parse(a.detectada_em) - Date.parse(b.detectada_em);

export type GrupoDoCliente = { cliente: Cliente; novas: AlertaAvaliacao[]; tratadas: AlertaAvaliacao[] };

// Separa o que espera decisão do que já foi tratado (as tratadas só até DIAS_DAS_TRATADAS atrás)
export function separarAlertas(alertas: AlertaAvaliacao[], agora: Date | string | number = Date.now()) {
  const limite = new Date(agora).getTime() - DIAS_DAS_TRATADAS * 86_400_000;
  const novas = alertas.filter((a) => a.situacao === "nova").sort(maisUrgente);
  const tratadas = alertas
    .filter((a) => a.situacao === "tratada" && Date.parse(a.tratada_em ?? a.detectada_em) >= limite)
    .sort((a, b) => Date.parse(b.tratada_em ?? b.detectada_em) - Date.parse(a.tratada_em ?? a.detectada_em));
  return { novas, tratadas };
}

// Um grupo por cliente que tem alerta (clientes sem alerta ficam de fora): quem tem mais novas vem primeiro
export function agruparPorCliente(alertas: AlertaAvaliacao[], clientes: Cliente[], agora?: Date | string | number): GrupoDoCliente[] {
  const { novas, tratadas } = separarAlertas(alertas, agora);
  return clientes
    .map((cliente) => ({
      cliente,
      novas: novas.filter((a) => a.cliente_id === cliente.id),
      tratadas: tratadas.filter((a) => a.cliente_id === cliente.id),
    }))
    .filter((g) => g.novas.length + g.tratadas.length > 0)
    .sort((a, b) => b.novas.length - a.novas.length || a.cliente.nome.localeCompare(b.cliente.nome, "pt-BR"));
}

// Quantas esperam decisão, por nota: serve para o resumo no topo da página
export function contarPorNota(novas: AlertaAvaliacao[]) {
  const porNota: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  novas.forEach((a) => {
    porNota[a.estrelas] = (porNota[a.estrelas] ?? 0) + 1;
  });
  return porNota;
}

// Primeiro nome de quem avaliou, com a inicial maiúscula ("deisy mery" vira "Deisy"). Vazio se o nome não tiver letras.
export function primeiroNome(avaliador: string): string {
  const palavra = String(avaliador ?? "").trim().split(/\s+/)[0] ?? "";
  const limpa = palavra.replace(/[^\p{L}'-]/gu, "");
  if (!limpa) return "";
  return limpa.charAt(0).toLocaleUpperCase("pt-BR") + limpa.slice(1).toLocaleLowerCase("pt-BR");
}

// A resposta sugerida para uma avaliação ruim. Segue o padrão da rotina: lamenta sem admitir culpa, diz que quer
// entender o caso e manda para o telefone ou WhatsApp do perfil. Sem preço, prazo, garantia, promessa ou dado de
// saúde, e sem pronome de tratamento, para servir a qualquer cliente. A equipe pode editar antes de publicar.
export function gerarRespostaPadrao(d: { avaliador: string; texto?: string | null; assinatura?: string | null }): string {
  const nome = primeiroNome(d.avaliador);
  const agradece = d.texto?.trim() ? "agradecemos o relato" : "agradecemos a avaliação";
  const corpo = `${nome ? `${nome}, ` : ""}${agradece} e lamentamos que a experiência não tenha sido boa. Queremos entender o que aconteceu. Por favor, fale com a nossa equipe pelo telefone ou WhatsApp do perfil.`;
  const texto = corpo.charAt(0).toLocaleUpperCase("pt-BR") + corpo.slice(1);
  const assinatura = d.assinatura?.trim();
  return assinatura ? `${texto}\n\n${assinatura}` : texto;
}

// O que o campo da equipe mostra de início: a resposta que a rotina montou no tom do cliente ou, quando ela não gravou
// nenhuma (alerta antigo ou lançado à mão), a resposta padrão
export function respostaInicial(a: Pick<AlertaAvaliacao, "avaliador" | "texto" | "resposta_sugerida">, assinatura?: string | null): string {
  const montada = a.resposta_sugerida?.trim();
  return montada || gerarRespostaPadrao({ avaliador: a.avaliador, texto: a.texto, assinatura });
}

// O que a equipe escreve ao marcar como tratada: sem espaços sobrando e no máximo LIMITE_DESFECHO caracteres
export function limparDesfecho(texto: unknown): string {
  return String(texto ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LIMITE_DESFECHO);
}
