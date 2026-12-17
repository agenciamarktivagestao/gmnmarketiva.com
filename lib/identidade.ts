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

// A foto de perfil do cliente: a mídia da categoria PROFILE mais recente que não foi cancelada.
export function fotoDoPerfil(midias: Midia[], clienteId: string): string | null {
  const fotos = midias
    .filter((m) => m.cliente_id === clienteId && m.categoria === "PROFILE" && m.status !== "cancelada")
    .sort((a, b) => (b.enviada_em ?? b.criado_em).localeCompare(a.enviada_em ?? a.criado_em));
  return fotos[0]?.url ?? null;
}
