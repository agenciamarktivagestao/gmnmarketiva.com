import type { Midia } from "./tipos";

// As iniciais do nome, sem títulos (Dr., Dra.) nem separadores: "Dra. Ana Luiza" vira "AL".
export function iniciais(nome: string): string {
  const palavras = nome.split(/\s+/).filter((p) => /[\p{L}\p{N}]/u.test(p) && !p.endsWith("."));
  const letras = palavras
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("");
  return letras || "?";
}

// A mídia mais recente de uma categoria do cliente (capa, foto de perfil...), sem as canceladas.
export function midiaDaCategoria(midias: Midia[], clienteId: string, categoria: Midia["categoria"]): string | null {
  const achadas = midias
    .filter((m) => m.cliente_id === clienteId && m.categoria === categoria && m.status !== "cancelada")
    .sort((a, b) => (b.enviada_em ?? b.criado_em).localeCompare(a.enviada_em ?? a.criado_em));
  return achadas[0]?.url ?? null;
}

// A foto de perfil do cliente: a mídia da categoria PROFILE mais recente.
export function fotoDoPerfil(midias: Midia[], clienteId: string): string | null {
  return midiaDaCategoria(midias, clienteId, "PROFILE");
}
