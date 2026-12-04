import Link from "next/link";
import type { Metadata } from "next";
import { AlertaAvaliacaoCartao } from "@/components/AlertaAvaliacaoCartao";
import { agruparPorCliente, contarPorNota, separarAlertas } from "@/lib/avaliacoes-ruins";
import { listarAlertasAvaliacao, listarClientes, listarDiretrizes, usuarioAtual } from "@/lib/dados";

export const metadata: Metadata = { title: "Avaliações ruins" };

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export default async function AvaliacoesRuins() {
  const agora = new Date();
  const [usuario, clientes, alertas, diretrizes] = await Promise.all([usuarioAtual(), listarClientes(), listarAlertasAvaliacao(), listarDiretrizes()]);
  const podeEditar = usuario?.papel === "admin" || usuario?.papel === "editor";
  // Só os clientes ativos entram (o painel não lista os que saíram da operação)
  const ativos = new Set(clientes.map((c) => c.id));
  const doPainel = alertas.filter((a) => ativos.has(a.cliente_id));
  const { novas } = separarAlertas(doPainel, agora);
  const porNota = contarPorNota(novas);
  const grupos = agruparPorCliente(doPainel, clientes, agora);
  // A assinatura da resposta sugerida: a do cliente, ou a geral quando o cliente não tem a sua
  const assinaturaGeral = diretrizes.find((d) => d.cliente_id === null)?.assinatura?.trim() ?? "";
  const assinaturaDe = (clienteId: string) => diretrizes.find((d) => d.cliente_id === clienteId)?.assinatura?.trim() || assinaturaGeral;

  return (
    <>
      <section className="abertura">
        <h1>
          {novas.length === 0 ? "Nenhuma avaliação ruim espera decisão" : `${plural(novas.length, "avaliação ruim espera", "avaliações ruins esperam")} decisão`}
        </h1>
        <p className="lead">
          A rotina da madrugada olha as avaliações de todos os perfis e avisa aqui quando a nota é 3 estrelas ou menos, ou quando o comentário é
          negativo, mesmo com nota alta. Ela não responde essas avaliações por conta própria: cada cartão já traz uma resposta pronta, no tom do cliente,
          que você edita e publica (a rotina envia como se fosse a empresa, na próxima madrugada, e confere no Google). Se a empresa já respondeu no Google, o
          cartão mostra essa resposta e você mantém ou troca. Também dá para marcar como tratada sem responder. Toda noite a rotina confere cada alerta em
          aberto no Google: o cartão mostra quando foi a última conferência e, se a avaliação sumiu do perfil, não deixa responder.
        </p>
        {novas.length > 0 && (
          <ul className="alerta-resumo" aria-label="Quantas esperam, por nota">
            {[1, 2, 3, 4, 5]
              .filter((n) => porNota[n] > 0)
              .map((n) => (
                <li key={n}>
                  <strong>{porNota[n]}</strong> {n === 1 ? "de 1 estrela" : `de ${n} estrelas`}
                </li>
              ))}
          </ul>
        )}
      </section>

      {grupos.length === 0 ? (
        <p className="vazio">
          Nada por aqui ainda. Quando a rotina achar uma avaliação ruim, ela aparece nesta página e no bloco “Pede atenção” do <Link href="/">Painel</Link>.
        </p>
      ) : (
        grupos.map((g) => (
          <section key={g.cliente.id} className="alerta-cliente" aria-labelledby={`cli-${g.cliente.id}`}>
            <div className="secao-topo">
              <h2 id={`cli-${g.cliente.id}`}>{g.cliente.nome}</h2>
              <Link href={`/clientes/${g.cliente.slug}`} className="chip">
                Abrir o cliente
              </Link>
            </div>
            <p className="dica-secao">
              {g.novas.length > 0 ? `${plural(g.novas.length, "espera", "esperam")} decisão` : "Nada espera decisão"}
              {g.tratadas.length > 0 && `; ${plural(g.tratadas.length, "tratada", "tratadas")} nos últimos 30 dias`}.
            </p>
            <div className="alerta-lista">
              {g.novas.map((a) => (
                <AlertaAvaliacaoCartao key={a.id} a={a} podeEditar={podeEditar} assinatura={assinaturaDe(a.cliente_id)} />
              ))}
              {g.tratadas.map((a) => (
                <AlertaAvaliacaoCartao key={a.id} a={a} podeEditar={podeEditar} assinatura={assinaturaDe(a.cliente_id)} />
              ))}
            </div>
          </section>
        ))
      )}
    </>
  );
}
