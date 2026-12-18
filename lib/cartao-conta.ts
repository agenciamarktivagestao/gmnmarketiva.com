// O que o cartão de cada conta mostra além do nome: os selos de site e WhatsApp e a situação da otimização.
// Só funções puras: quem chama já trouxe o perfil lido do Google e os níveis dos campos do diagnóstico.

import type { DadosPerfil } from "./perfil.ts";

// Celular brasileiro: DDD + 9 + 8 dígitos, com ou sem o 55 do país
export function ehCelular(telefone: string | null): boolean {
  if (!telefone) return false;
  let digitos = telefone.replace(/\D/g, "");
  if (digitos.length === 13 && digitos.startsWith("55")) digitos = digitos.slice(2);
  return digitos.length === 11 && digitos[2] === "9";
}

export type SeloDoCartao = "site" | "whatsapp";

// Site, quando o perfil tem um. WhatsApp, quando o perfil traz o link do WhatsApp ou um celular cadastrado
// (o Google não diz se o número usa WhatsApp, então o celular é só um indício).
export function selosDoPerfil(dados: DadosPerfil | null): SeloDoCartao[] {
  if (!dados) return [];
  const selos: SeloDoCartao[] = [];
  if (dados.site) selos.push("site");
  if (dados.links.whatsapp || ehCelular(dados.telefone)) selos.push("whatsapp");
  return selos;
}

export type Otimizacao = { otimizado: boolean; pendentes: number; texto: string };

// Otimizado quando nenhum campo do perfil falta ou pede revisão. Sem diagnóstico ainda, não dá para afirmar nada: devolve null.
export function otimizacaoDoPerfil(campos: Record<string, { nivel: string }> | null | undefined): Otimizacao | null {
  const lista = Object.values(campos ?? {});
  if (lista.length === 0) return null;
  const pendentes = lista.filter((c) => c.nivel !== "ok").length;
  if (pendentes === 0) return { otimizado: true, pendentes: 0, texto: "Otimizado" };
  return {
    otimizado: false,
    pendentes,
    texto: pendentes === 1 ? "Falta 1 ponto para otimizar" : `Faltam ${pendentes} pontos para otimizar`,
  };
}

// As categorias secundárias que cabem no cartão; o resto vira um "+N"
export function categoriasDoCartao(dados: DadosPerfil | null, max = 3): { visiveis: string[]; restantes: number } {
  const extras = dados?.categorias_extras ?? [];
  return { visiveis: extras.slice(0, max), restantes: Math.max(0, extras.length - max) };
}

// A categoria principal do Google só entra no cartão quando traz algo além do nicho já escrito logo acima
export function principalDiferente(nicho: string | null | undefined, principal: string | null | undefined): string | null {
  const limpa = (texto: string) =>
    texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const p = principal?.trim();
  if (!p) return null;
  if (nicho && limpa(nicho) === limpa(p)) return null;
  return p;
}
