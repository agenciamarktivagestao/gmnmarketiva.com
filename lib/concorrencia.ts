import type { SupabaseClient } from "@supabase/supabase-js";
import type { Executor } from "./gbp-publicar.ts";

export const SLUG_BUSCA_LUGARES = "GOOGLE_MAPS_TEXT_SEARCH";
const CAMPOS = "places.id,places.displayName,places.rating,places.userRatingCount,places.formattedAddress,places.businessStatus";

export type Lugar = { lugar_id: string; nome: string; nota: number | null; total_avaliacoes: number | null; endereco: string | null };

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const normalizarNome = (s: string) => semAcento(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Um lugar da busca do Google, já no formato da tabela. Lugares fechados ou sem id ficam de fora.
export function lugarDaBusca(p: Record<string, unknown>): Lugar | null {
  const id = typeof p.id === "string" ? p.id : null;
  const nome = (p.displayName as { text?: string } | undefined)?.text ?? "";
  if (!id || !nome || p.businessStatus !== "OPERATIONAL") return null;
  return {
    lugar_id: id,
    nome,
    nota: typeof p.rating === "number" ? p.rating : null,
    total_avaliacoes: typeof p.userRatingCount === "number" ? p.userRatingCount : null,
    endereco: typeof p.formattedAddress === "string" ? p.formattedAddress : null,
  };
}

// Tira o próprio cliente da lista: pelo nome, já que a busca devolve também a empresa que estamos analisando
export function soConcorrentes(lugares: Lugar[], nomeDoCliente: string): Lugar[] {
  const eu = normalizarNome(nomeDoCliente);
  return lugares.filter((l) => {
    const n = normalizarNome(l.nome);
    return !(n === eu || (eu.length >= 6 && (n.includes(eu) || eu.includes(n))));
  });
}

// Onde a empresa está entre os concorrentes, pela nota e pelo número de avaliações
export function posicaoDaEmpresa(minha: { nota: number | null; total: number | null }, concorrentes: Lugar[]) {
  const comNota = concorrentes.filter((c) => c.nota !== null);
  const comTotal = concorrentes.filter((c) => c.total_avaliacoes !== null);
  const media = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
  return {
    total_concorrentes: concorrentes.length,
    posicao_nota: minha.nota === null ? null : 1 + comNota.filter((c) => (c.nota ?? 0) > minha.nota!).length,
    posicao_avaliacoes: minha.total === null ? null : 1 + comTotal.filter((c) => (c.total_avaliacoes ?? 0) > minha.total!).length,
    media_nota: media(comNota.map((c) => c.nota!)),
    media_avaliacoes: comTotal.length ? Math.round(comTotal.reduce((a, c) => a + c.total_avaliacoes!, 0) / comTotal.length) : null,
  };
}

const respostaDe = (r: unknown): Record<string, unknown> => {
  const d = (r as { data?: Record<string, unknown> } | null)?.data ?? {};
  return (d.data as Record<string, unknown> | undefined) ?? d;
};

// Uma busca por cliente (categoria + cidade) por semana. Quem roda isso só é chamado na segunda-feira, pela rotina.
export async function atualizarConcorrentes(sb: SupabaseClient, executar: Executor, diaDaSemana: string, limite = 30): Promise<{ clientes: number; gravados: number; falhas: number }> {
  const resumo = { clientes: 0, gravados: 0, falhas: 0 };
  const { data: clientes, error } = await sb.from("clientes").select("id,nome,categoria,cidade").not("categoria", "is", null).not("cidade", "is", null).limit(limite);
  if (error) throw new Error(error.message);

  for (const c of clientes ?? []) {
    resumo.clientes += 1;
    const r = await executar(SLUG_BUSCA_LUGARES, {
      arguments: { textQuery: `${c.categoria} em ${c.cidade}`, maxResultCount: 10, fieldMask: CAMPOS },
    });
    if (!r.successful) {
      resumo.falhas += 1;
      continue;
    }
    const brutos = (respostaDe(r).places as Record<string, unknown>[] | undefined) ?? [];
    const lugares = soConcorrentes(brutos.map(lugarDaBusca).filter((x): x is Lugar => !!x), c.nome);
    if (!lugares.length) continue;
    const linhas = lugares.map((l) => ({ cliente_id: c.id, lugar_id: l.lugar_id, nome: l.nome, categoria: c.categoria, endereco: l.endereco, nota: l.nota, total_avaliacoes: l.total_avaliacoes, dia: diaDaSemana }));
    const { error: eUp } = await sb.from("concorrentes").upsert(linhas, { onConflict: "cliente_id,lugar_id,dia" });
    if (eUp) resumo.falhas += 1;
    else resumo.gravados += linhas.length;
  }
  return resumo;
}
