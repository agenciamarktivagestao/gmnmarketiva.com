import { renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";
import { listarAvaliacoesPorDia, listarClientes, listarDesempenho, listarRanking } from "@/lib/dados";
import { somarDiasNaData } from "@/lib/desempenho";
import { MES_VALIDO, mesesDisponiveis, montarResultado, nomeDoArquivo } from "@/lib/resultados";
import { ResultadosPdf } from "@/lib/resultados-pdf";
import { diaChave } from "@/lib/semana";

// Baixa o PDF de resultados de um mês fechado: /clientes/<cliente>/resultados.pdf?mes=2026-11
// Sem ?mes, entrega o mês fechado mais recente. A rota fica atrás do login do painel (proxy.ts) e só lê o que a equipe pode ver.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DIAS_BUSCADOS = 400; // mais de um ano de números diários

const texto = (mensagem: string, status: number) => new Response(mensagem, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pedido = new URL(request.url).searchParams.get("mes");
  if (pedido !== null && !MES_VALIDO.test(pedido)) return texto("Mês inválido. Use o formato AAAA-MM, por exemplo 2026-11.", 400);

  const clientes = await listarClientes();
  const cliente = clientes.find((c) => c.slug === slug);
  if (!cliente) return texto("Cliente não encontrado.", 404);

  const desde = somarDiasNaData(diaChave(new Date()), -DIAS_BUSCADOS);
  const [dias, avaliacoes, medicoes] = await Promise.all([
    listarDesempenho(desde, cliente.id),
    listarAvaliacoesPorDia(desde, cliente.id),
    listarRanking(desde, cliente.id),
  ]);

  const mes = pedido ?? mesesDisponiveis(dias)[0];
  if (!mes) return texto(`Ainda não há um mês completo de números do Google para ${cliente.nome}.`, 404);

  const resultado = montarResultado({ mes, dias, avaliacoes, medicoes });
  if (!resultado) return texto(`O mês ${mes} ainda não está completo para ${cliente.nome}: faltam dias de números do Google. O relatório só sai com o mês inteiro.`, 409);

  try {
    const pdf = await renderToBuffer(createElement(ResultadosPdf, { cliente, resultado, geradoEm: new Date() }) as Parameters<typeof renderToBuffer>[0]);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${nomeDoArquivo(cliente.slug, mes)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    console.error("pdf de resultados:", e instanceof Error ? e.message : e);
    return texto("Não foi possível gerar o PDF agora. Tente de novo em instantes.", 500);
  }
}
