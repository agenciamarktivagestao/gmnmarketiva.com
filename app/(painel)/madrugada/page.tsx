import type { Metadata } from "next";
import { modoDemonstracao } from "@/lib/ambiente";
import { somarDiasNaData } from "@/lib/desempenho";
import { listarAvaliacoesPorDia, listarClientes, listarEventosDesde, listarExecucoes } from "@/lib/dados";
import { plural } from "@/lib/plural";
import { dataLonga, hora } from "@/lib/rotulos";
import { formatarIndiceResposta, resumirMadrugada, type AvaliacoesDoCliente } from "@/lib/madrugada";
import { diaChave, JANELA_ROTINA } from "@/lib/semana";

export const metadata: Metadata = { title: "Rotina da madrugada" };

const MS_POR_HORA = 3_600_000;
// Até quantas horas depois do início a rodada conta. A rotina roda das 02:30 às 04:30, então 4 horas não corta nada.
const HORAS_DA_JANELA = 4;
// Rodada mais velha que isso não é recente: a rotina roda todo dia
const HORAS_PARA_RECENTE = 36;
// A rotina regrava os últimos 30 dias de avaliações toda noite
const DIAS_DAS_AVALIACOES = 30;

// Sem banco, a lista de execuções vem vazia. Na demonstração, a rodada é a última das 02:30 (horário de Brasília),
// o mesmo horário dos exemplos do histórico. Brasília não tem horário de verão desde 2019, então o deslocamento é fixo.
function rodadaDeDemonstracao(agora: Date): { iniciada_em: string } {
  const hoje = diaChave(agora);
  const dia = Date.parse(`${hoje}T02:30:00-03:00`) <= agora.getTime() ? hoje : somarDiasNaData(hoje, -1);
  return { iniciada_em: new Date(Date.parse(`${dia}T02:30:00-03:00`)).toISOString() };
}

export default async function Madrugada() {
  const agora = new Date();
  const [clientes, execucoes] = await Promise.all([listarClientes(), listarExecucoes(30)]);

  // A última rodada da madrugada. A lista de execuções traz também as manuais, então filtra pelo tipo.
  const ultima = modoDemonstracao() ? rodadaDeDemonstracao(agora) : (execucoes.find((e) => e.tipo === "madrugada") ?? null);
  const inicio = ultima ? new Date(ultima.iniciada_em) : null;
  const fim = inicio ? new Date(inicio.getTime() + HORAS_DA_JANELA * MS_POR_HORA) : null;
  const janela = inicio && fim ? { inicio: inicio.toISOString(), fim: fim.toISOString() } : undefined;
  const historico = inicio ? await listarEventosDesde(inicio.toISOString()) : [];

  // Avaliações: a leitura é por cliente. Cliente sem nenhuma linha no período fica sem dado, não com zero.
  const desdeDia = somarDiasNaData(diaChave(agora), -(DIAS_DAS_AVALIACOES - 1));
  const avaliacoes: AvaliacoesDoCliente[] = await Promise.all(
    clientes.map(async (c) => {
      const linhas = await listarAvaliacoesPorDia(desdeDia, c.id);
      if (linhas.length === 0) return { cliente_id: c.id, recebidas: null, respondidas: null };
      return {
        cliente_id: c.id,
        recebidas: linhas.reduce((soma, l) => soma + l.recebidas, 0),
        respondidas: linhas.reduce((soma, l) => soma + l.respondidas, 0),
      };
    }),
  );

  const resumo = resumirMadrugada(historico, avaliacoes, janela);

  // Quantos registros caem dentro da janela da rodada. Sem nenhum, os contadores mostram "sem dado", nunca zero.
  const naRodada =
    inicio && fim
      ? historico.filter((e) => {
          const t = Date.parse(e.ocorreu_em);
          return t >= inicio.getTime() && t <= fim.getTime();
        }).length
      : 0;
  const horasDesde = inicio ? (agora.getTime() - inicio.getTime()) / MS_POR_HORA : null;
  const recente = horasDesde !== null && horasDesde <= HORAS_PARA_RECENTE;
  const quando = ultima ? `${dataLonga(ultima.iniciada_em)}, às ${hora(ultima.iniciada_em)}` : null;

  const numero = (n: number) => (naRodada === 0 ? "sem dado" : String(n));

  let aviso: string | null = null;
  if (!ultima) {
    aviso = "Ainda não há registro de nenhuma rodada da madrugada. Enquanto isso, os números da rodada aparecem como “sem dado”.";
  } else if (!recente) {
    aviso = `A última rodada foi registrada em ${quando}. Faz mais de um dia, então os números abaixo são dessa rodada e podem estar desatualizados.`;
  } else if (naRodada === 0) {
    aviso = `A rodada de ${quando} não deixou registros no histórico. Pode ser que não tenha publicado nem importado nada, ou que a leitura do histórico tenha falhado. Por isso os números aparecem como “sem dado”.`;
  }

  return (
    <>
      <section className="abertura">
        <h1>Rotina da madrugada</h1>
        <p className="lead">
          A rotina roda todo dia {JANELA_ROTINA}, no horário de Brasília. Aqui você vê o que ela fez na última rodada e como estão as respostas
          às avaliações dos clientes.
        </p>
      </section>

      {aviso && <p className="aviso">{aviso}</p>}

      <section aria-labelledby="t-rodada">
        <div className="secao-topo">
          <h2 id="t-rodada">Última rodada</h2>
        </div>
        <p className="dica-secao">{ultima ? `Registrada em ${quando}.` : "Nenhuma rodada registrada até agora."}</p>
        <section className="faixa-numeros" aria-label="O que a última rodada fez">
          <div className="faixa-numero">
            <strong>{numero(resumo.respostasPublicadas)}</strong>
            <span>respostas publicadas</span>
          </div>
          <div className="faixa-numero">
            <strong>{numero(resumo.fotosImportadas)}</strong>
            <span>fotos importadas</span>
          </div>
          <div className="faixa-numero">
            <strong>{numero(resumo.falhas)}</strong>
            <span>falhas</span>
          </div>
        </section>
        {naRodada > 0 && resumo.registrosIndeterminados > 0 && (
          <p className="dica-secao">
            {plural(resumo.registrosIndeterminados, "registro sem resultado claro ficou", "registros sem resultado claro ficaram")} de fora destes
            números.
          </p>
        )}
      </section>

      <section aria-labelledby="t-avaliacoes">
        <div className="secao-topo">
          <h2 id="t-avaliacoes">Respostas às avaliações</h2>
        </div>
        <section className="faixa-numeros" aria-label="Avaliações com resposta">
          <div className="faixa-numero">
            <strong>{formatarIndiceResposta(resumo.indiceResposta)}</strong>
            <span>das avaliações recebidas já têm resposta (últimos {DIAS_DAS_AVALIACOES} dias)</span>
          </div>
        </section>
        <p className="dica-secao">
          {resumo.avaliacoesRecebidas === null
            ? `Nos últimos ${DIAS_DAS_AVALIACOES} dias, nenhum cliente tem dado de avaliações. Por isso o número aparece como “sem dado”.`
            : `Nos últimos ${DIAS_DAS_AVALIACOES} dias: ${plural(resumo.avaliacoesRecebidas, "avaliação recebida", "avaliações recebidas")}, e ${resumo.avaliacoesRespondidas} com resposta.`}
          {resumo.clientesSemDado > 0 && ` ${plural(resumo.clientesSemDado, "cliente ficou", "clientes ficaram")} de fora por falta de dado.`}
        </p>
      </section>
    </>
  );
}
