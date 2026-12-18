// Espelho do perfil do Google: converte o que a API devolve (lido ao vivo pelo Composio) para o formato do painel.
// Sem imports de runtime: os testes rodam direto no Node.
import type { DadosPerfil, DiaSemana, FotoPerfil, Periodo } from "./perfil.ts";

export const SLUG_LOCAL_GOOGLE = "GOOGLE_BUSINESS_PROFILE_GET_LOCATION";
export const SLUG_MIDIAS_GOOGLE = "GOOGLE_BUSINESS_PROFILE_GET_MEDIA";
// Campos que a API aceita nesta conexão. profile, metadata e attributes são recusados pelo Google.
export const CAMPOS_LOCAL_GOOGLE = "name,title,storefrontAddress,phoneNumbers,websiteUri,categories,regularHours";
// Fotos comuns só entram se foram enviadas nesta janela. A capa entra sempre.
export const JANELA_FOTOS_DIAS = 30;

type Horario = { hours?: number; minutes?: number };
export type PeriodoGoogle = { openDay?: string; closeDay?: string; openTime?: Horario; closeTime?: Horario };

// Campos do local como a conexão do Composio devolve (nomes em snake_case, endereço e categorias em camelCase)
export type LocalGoogle = {
  title?: string | null;
  storefront_address?: { addressLines?: string[] | null; locality?: string | null } | null;
  phone_numbers?: { primaryPhone?: string | null } | null;
  website_uri?: string | null;
  categories?: {
    primaryCategory?: { displayName?: string | null } | null;
    additionalCategories?: { displayName?: string | null }[] | null;
  } | null;
  regular_hours?: { periods?: PeriodoGoogle[] | null } | null;
};

export type MidiaGoogle = {
  create_time?: string | null;
  google_url?: string | null;
  media_format?: string | null;
  location_association?: { category?: string | null } | null;
  dimensions?: { width_pixels?: number | null; height_pixels?: number | null } | null;
};

const DIAS: Record<string, DiaSemana> = {
  MONDAY: "seg",
  TUESDAY: "ter",
  WEDNESDAY: "qua",
  THURSDAY: "qui",
  FRIDAY: "sex",
  SATURDAY: "sab",
  SUNDAY: "dom",
};

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (h?: Horario): string | null => (h && typeof h.hours === "number" ? `${pad(h.hours)}:${pad(h.minutes ?? 0)}` : null);
const tempo = (texto: string) => Date.parse(texto) || 0;

// "locations/123" a partir de clientes.gbp_location (aceita também o nome completo accounts/…/locations/123)
export function idDoLocal(gbpLocation: string | null): string | null {
  const id = gbpLocation?.match(/locations\/([^/?#\s]+)$/)?.[1];
  return id ? `locations/${id}` : null;
}

// "Avenida Saul Elkind, 1433, Londrina", no mesmo jeito que o painel já mostra
export function enderecoDoGoogle(sa: LocalGoogle["storefront_address"]): string {
  if (!sa) return "";
  return [...(sa.addressLines ?? []), sa.locality ?? ""]
    .map((parte) => parte.trim())
    .filter(Boolean)
    .join(", ");
}

// Cada período do Google vira um Periodo do painel. Um período sem dia, sem abertura ou sem fechamento não entra.
export function horarioDoGoogle(periodos: PeriodoGoogle[] | null | undefined): Periodo[] {
  const saida: Periodo[] = [];
  for (const p of periodos ?? []) {
    const dia = DIAS[p.openDay ?? ""];
    const abre = hhmm(p.openTime);
    const fecha = hhmm(p.closeTime);
    if (dia && abre && fecha) saida.push({ dia, abre, fecha });
  }
  return saida;
}

export function categoriasDoGoogle(c: LocalGoogle["categories"]): { categoria: string | null; extras: string[] } {
  return {
    categoria: c?.primaryCategory?.displayName?.trim() || null,
    extras: (c?.additionalCategories ?? []).map((x) => x.displayName?.trim() ?? "").filter(Boolean),
  };
}

// O Google devolve o endereço da imagem com um tamanho no fim (=s0 é o original). Trocamos pelo tamanho que o painel usa.
export function urlDaFoto(url: string, lado: number): string {
  return /=s\d+$/.test(url) ? url.replace(/=s\d+$/, `=s${lado}`) : url;
}

// Capa sempre; fachada e demais fotos só dentro da janela. Logo e foto de perfil não entram aqui (têm espaço próprio no painel).
export function fotosDoGoogle(midias: MidiaGoogle[], agoraMs: number, janelaDias = JANELA_FOTOS_DIAS): FotoPerfil[] {
  const corte = agoraMs - janelaDias * 86_400_000;
  const fotos: FotoPerfil[] = [];
  for (const m of midias) {
    if (m.media_format && m.media_format !== "PHOTO") continue;
    const url = m.google_url;
    const categoriaGoogle = m.location_association?.category ?? "";
    if (!url || categoriaGoogle === "PROFILE" || categoriaGoogle === "LOGO") continue;
    const capa = categoriaGoogle === "COVER";
    const criada = m.create_time ?? "";
    if (!capa && !(tempo(criada) >= corte)) continue;
    fotos.push({
      url: urlDaFoto(url, capa ? 1200 : 600),
      categoria: capa ? "capa" : categoriaGoogle === "EXTERIOR" ? "fachada" : "foto",
      largura: m.dimensions?.width_pixels ?? 0,
      altura: m.dimensions?.height_pixels ?? 0,
      criada_em: criada,
    });
  }
  // Capa na frente, depois as mais recentes
  return fotos
    .sort((a, b) => {
      if (a.categoria === "capa") return -1;
      if (b.categoria === "capa") return 1;
      return tempo(b.criada_em) - tempo(a.criada_em);
    })
    .slice(0, 80);
}

// O que o Google responde ao vivo substitui os campos do local e as fotos. Descrição, serviços, atributos,
// avaliações e posts continuam vindo da leitura guardada, porque a API não os devolve nesta conexão.
export function espelharPerfil(base: DadosPerfil, local: LocalGoogle | null, fotos: FotoPerfil[] | null): DadosPerfil {
  const saida: DadosPerfil = { ...base };
  if (local) {
    const cats = categoriasDoGoogle(local.categories);
    saida.titulo = local.title?.trim() || base.titulo;
    saida.categoria = cats.categoria;
    saida.categorias_extras = cats.extras;
    saida.endereco = enderecoDoGoogle(local.storefront_address);
    saida.telefone = local.phone_numbers?.primaryPhone?.trim() || null;
    saida.site = local.website_uri?.trim() || null;
    saida.horario = horarioDoGoogle(local.regular_hours?.periods);
  }
  if (fotos) saida.fotos = fotos;
  return saida;
}
