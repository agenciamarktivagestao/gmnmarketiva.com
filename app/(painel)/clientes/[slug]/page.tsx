import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { DashboardCliente, type Panorama } from "@/components/DashboardCliente";
import { estadoConferencia } from "@/lib/conferencia";
import { contarPorGrupo } from "@/lib/semana";
import { estaAberta, ordenarPendencias } from "@/lib/rotulos";
import {
  comparar,
  reputacaoMaisRecente,
  somarDiasNaData,
  ultimoDiaComDado,
} from "@/lib/desempenho";
import {
  listarAlertasAvaliacao,
  listarClientes,
  listarDesempenho,
  listarDiagnosticos,
  listarEventosDesde,
  listarPendencias,
  listarReputacao,
  usuarioAtual,
} from "@/lib/dados";
import { diaChave, inicioDaBusca, paraOCliente } from "@/lib/semana";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const cliente = (await listarClientes()).find((c) => c.slug === slug);
  return { title: cliente?.nome ?? "Cliente" };
}

const DIAS_DO_FEITO = 30;

// Visão geral do cliente: como está, o que foi feito e o que falta.
export default async function PaginaCliente({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const agora = new Date();
  const hoje = diaChave(agora);
  const [usuario, clientes, pendencias, diagnosticos, eventos, alertas, reputacao] = await Promise.all([
    usuarioAtual(),
    listarClientes(),
    listarPendencias(),
    listarDiagnosticos(),
    listarEventosDesde(inicioDaBusca(agora, DIAS_DO_FEITO)),
    listarAlertasAvaliacao(),
    listarReputacao(somarDiasNaData(hoje, -45)),
  ]);
  const cliente = clientes.find((c) => c.slug === slug);
  if (!cliente) notFound();

  // Números: as duas últimas semanas completas do Google, para comparar 7 dias com os 7 anteriores
  const dias = await listarDesempenho(somarDiasNaData(hoje, -21), cliente.id);
  const ate = ultimoDiaComDado(dias);
  const comparacao = ate === null ? null : comparar(dias, ate);
  const rep = reputacaoMaisRecente(reputacao).get(cliente.id);

  const feitos = paraOCliente(eventos.filter((e) => e.cliente_id === cliente.id)).sort((a, b) => b.ocorreu_em.localeCompare(a.ocorreu_em));
  const conferiveis = feitos.filter((e) => estadoConferencia(e) !== null).length;
  const conferidos = feitos.filter((e) => estadoConferencia(e) === "conferido").length;

  const abertas = ordenarPendencias(pendencias.filter((p) => p.cliente_id === cliente.id && estaAberta(p)));
  const diagnostico = diagnosticos.get(cliente.id);

  const panorama: Panorama = {
    cliente,
    numeros: comparacao && ate ? { comparacao, ate } : null,
    nota: rep && rep.nota !== null ? { nota: rep.nota, total: rep.total_avaliacoes, dia: rep.dia } : null,
    feito: {
      recentes: feitos.slice(0, 5),
      grupos: contarPorGrupo(feitos).filter((g) => g.n > 0),
      conferidos,
      conferiveis,
    },
    pendencias: { abertas, altas: abertas.filter((p) => p.prioridade === "alta").length },
    avaliacoesRuins: alertas.filter((a) => a.cliente_id === cliente.id && a.situacao === "nova").length,
    camposFora: Object.values(diagnostico?.campos ?? {}).filter((c) => c.nivel !== "ok").length,
    podeEditar: usuario?.papel === "admin" || usuario?.papel === "editor",
  };

  return <DashboardCliente {...panorama} />;
}
