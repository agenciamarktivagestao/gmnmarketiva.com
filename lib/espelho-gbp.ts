// Espelho do perfil do Google: converte o que a API devolve (lido ao vivo pelo Composio) para o formato do painel.
// Sem imports de runtime: os testes rodam direto no Node.
import type { AvaliacaoPerfil, DadosPerfil, DiaSemana, FotoPerfil, Periodo } from "./perfil.ts";

export const SLUG_LOCAL_GOOGLE = "GOOGLE_BUSINESS_PROFILE_GET_LOCATION";
export const SLUG_MIDIAS_GOOGLE = "GOOGLE_BUSINESS_PROFILE_GET_MEDIA";
export const SLUG_ATRIBUTOS_GOOGLE = "GOOGLE_BUSINESS_PROFILE_GET_LOCATION_ATTRIBUTES";
export const SLUG_AVALIACOES_GOOGLE = "GOOGLE_BUSINESS_PROFILE_GET_REVIEWS";
// Campos que a API aceita nesta conexão. Testado: profile e serviceItems funcionam junto com os básicos.
// metadata e attributes são recusados aqui; os atributos vêm de GET_LOCATION_ATTRIBUTES.
export const CAMPOS_LOCAL_GOOGLE = "name,title,storefrontAddress,phoneNumbers,websiteUri,categories,regularHours,profile,serviceItems";
// Fotos comuns só entram se foram enviadas nesta janela. A capa entra sempre.
export const JANELA_FOTOS_DIAS = 30;
// Avaliações: o painel mostra as recebidas nesta janela; nota e total vêm do perfil inteiro.
export const JANELA_AVALIACOES_DIAS = 30;

// Rótulos dos atributos marcados como "sim". Os nomes são do painel; ids que não estão aqui aparecem como o próprio id.
const ROTULO_ATRIBUTO: Record<string, string> = {
  has_wheelchair_accessible_entrance: "Entrada acessível para cadeirante",
  has_wheelchair_accessible_restroom: "Banheiro acessível para cadeirante",
  has_wheelchair_accessible_seating: "Assentos acessíveis para cadeirante",
  has_restroom: "Banheiro",
  has_restroom_unisex: "Banheiro unissex",
  has_lactation_space: "Espaço para amamentação",
  has_onsite_services: "Serviços no local",
  requires_appointments: "Atendimento com hora marcada",
  welcomes_lgbtq: "Acolhe o público LGBTQIA+",
  is_transgender_safespace: "Espaço seguro para pessoas trans",
  has_free_wifi: "Wi-Fi grátis",
  pay_credit_card: "Aceita cartão de crédito",
  pay_debit_card: "Aceita cartão de débito",
  pay_mobile_nfc: "Aceita pagamento por aproximação",
  pay_check: "Aceita cheque",
  requires_cash_only: "Aceita somente dinheiro",
  has_parking_lot_free: "Estacionamento gratuito",
  has_parking_lot_paid: "Estacionamento pago",
  has_parking_street_free: "Estacionamento gratuito na rua",
  has_parking_street_paid: "Estacionamento pago na rua",
  has_parking_garage_free: "Estacionamento gratuito em garagem",
  has_parking_garage_paid: "Estacionamento pago em garagem",
  has_onsite_parking: "Estacionamento no local",
  has_parking_valet: "Manobrista",
  has_wheelchair_accessible_parking: "Estacionamento acessível para cadeirante",
  has_in_store_shopping: "Compras na loja",
  has_in_store_pickup: "Retirada na loja",
  has_delivery: "Entrega",
  has_no_contact_delivery: "Entrega sem contato",
  has_takeout: "Para levar",
  has_seating: "Assentos",
  has_seating_outdoors: "Assentos ao ar livre",
  has_table_service: "Atendimento à mesa",
  has_counter_service: "Atendimento no balcão",
  has_catering: "Serviço de buffet",
  has_salad_bar: "Buffet de saladas",
  has_all_you_can_eat_always: "Rodízio sempre",
  has_braille_menu: "Cardápio em braile",
  has_hearing_loop: "Sistema de audição para deficientes auditivos",
  has_recycling_light_bulbs: "Recicla lâmpadas",
  has_mechanic: "Mecânica",
  has_oil_change: "Troca de óleo",
  is_owned_by_women: "Negócio de propriedade feminina",
  accepts_reservations: "Aceita reservas",
  requires_reservations: "Exige reserva",
  offers_online_appointments: "Atendimento online",
  serves_coffee: "Serve café",
  serves_lunch: "Serve almoço",
  serves_dinner: "Serve jantar",
  serves_dessert: "Serve sobremesa",
  serves_dine_in: "Serve no local",
  serves_small_plates: "Serve porções",
  serves_wine: "Serve vinho",
  serves_beer: "Serve cerveja",
  serves_cocktails: "Serve drinques",
  serves_liquor: "Serve bebidas alcoólicas",
  serves_alcohol: "Serve bebidas alcoólicas",
  serves_vegetarian: "Opções vegetarianas",
  serves_vegan: "Opções veganas",
  serves_halal_food: "Comida halal",
  serves_organic: "Alimentos orgânicos",
  serves_late_night_food: "Comida até tarde",
  serves_happy_hour_food: "Happy hour com comida",
  serves_happy_hour_drinks: "Happy hour com bebidas",
};
// Bandeiras de cartão aceitas (tipo REPEATED_ENUM); o painel mostra "Aceita Visa, Mastercard"
const ROTULO_BANDEIRA: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  american_express: "American Express",
  diners_club: "Diners Club",
  discover: "Discover",
  jcb: "JCB",
  china_union_pay: "UnionPay",
};
// Valores de tipo ENUM (um valor só), pelo id do atributo e o valor: "id:valor"
const ROTULO_ENUM: Record<string, string> = { "wi_fi:free_wi_fi": "Wi-Fi grátis" };
const ROTULO_VALOR: Record<string, string> = { portuguese_spoken: "Fala português" };

type Horario = { hours?: number; minutes?: number };
export type PeriodoGoogle = { openDay?: string; closeDay?: string; openTime?: Horario; closeTime?: Horario };
type TipoDeServico = { displayName?: string | null; serviceTypeId?: string | null };

// Campos do local como a conexão do Composio devolve (nomes em snake_case, endereço e categorias em camelCase)
export type LocalGoogle = {
  name?: string | null; // "locations/123". Sem ele a resposta não é um local (ver lerLocalGoogle em gbp-composio.ts)
  title?: string | null;
  storefront_address?: { addressLines?: string[] | null; locality?: string | null } | null;
  phone_numbers?: { primaryPhone?: string | null } | null;
  website_uri?: string | null;
  categories?: {
    primaryCategory?: { displayName?: string | null; serviceTypes?: TipoDeServico[] | null } | null;
    additionalCategories?: { displayName?: string | null; serviceTypes?: TipoDeServico[] | null }[] | null;
  } | null;
  regular_hours?: { periods?: PeriodoGoogle[] | null } | null;
  profile?: { description?: string | null } | null;
  service_items?: {
    structuredServiceItem?: { serviceTypeId?: string | null } | null;
    freeFormServiceItem?: { label?: { displayName?: string | null } | null } | null;
  }[] | null;
};

export type MidiaGoogle = {
  create_time?: string | null;
  google_url?: string | null;
  media_format?: string | null;
  location_association?: { category?: string | null } | null;
  dimensions?: { width_pixels?: number | null; height_pixels?: number | null } | null;
};

export type AtributoGoogle = {
  name?: string | null;
  value_type?: string | null;
  values?: (boolean | string)[] | null;
  repeated_enum_value?: { set_values?: string[] | null } | null;
  uri_values?: { uri?: string | null }[] | null;
};

export type AvaliacaoGoogle = {
  review_id?: string | null;
  name?: string | null;
  comment?: string | null;
  create_time?: string | null;
  update_time?: string | null;
  star_rating?: string | null;
  reviewer?: { display_name?: string | null; is_anonymous?: boolean | null } | null;
  review_reply?: { comment?: string | null; create_time?: string | null; update_time?: string | null } | null;
};

// O que o Google devolve além do local e das fotos. Cada parte entra só se foi lida nesta rodada.
export type ExtrasGoogle = {
  logo?: string | null;
  atributos?: string[];
  links?: Record<string, string>;
  avaliacoes?: AvaliacaoPerfil[];
  nota?: number | null;
  total_avaliacoes?: number;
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
const ESTRELAS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (h?: Horario): string | null => (h && typeof h.hours === "number" ? `${pad(h.hours)}:${pad(h.minutes ?? 0)}` : null);
const tempo = (texto: string) => Date.parse(texto) || 0;
// Data no fuso de Brasília (AAAA-MM-DD), para uma avaliação de madrugada não cair no dia anterior
const dataBrasil = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const rotuloDeId = (id: string) => {
  const texto = id.replace(/_/g, " ").trim();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

// Chave do cache de um cliente. O botão "atualizar agora" invalida só esta.
export const etiquetaDoEspelho = (conexaoId: string) => `espelho-gbp:${conexaoId}`;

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

// A descrição vem do campo profile. Campo ausente na resposta: mantém o guardado. Campo vazio: o Google não tem descrição.
export function descricaoDoGoogle(local: LocalGoogle): string | undefined {
  if (local.profile === undefined) return undefined;
  return local.profile?.description?.trim() ?? "";
}

// Serviços: os de tipo padrão ganham o nome da própria categoria do Google; os livres usam o nome que o cliente escreveu.
// Um tipo padrão que a categoria não nomeia fica de fora, em vez de aparecer com um id técnico.
export function servicosDoGoogle(local: LocalGoogle): string[] | undefined {
  if (local.service_items === undefined) return undefined;
  const nomesDosTipos = new Map<string, string>();
  for (const cat of [local.categories?.primaryCategory, ...(local.categories?.additionalCategories ?? [])]) {
    for (const tipo of cat?.serviceTypes ?? []) {
      if (tipo.serviceTypeId && tipo.displayName) nomesDosTipos.set(tipo.serviceTypeId, tipo.displayName.trim());
    }
  }
  const nomes: string[] = [];
  for (const item of local.service_items ?? []) {
    const livre = item.freeFormServiceItem?.label?.displayName?.trim();
    const padrao = nomesDosTipos.get(item.structuredServiceItem?.serviceTypeId ?? "");
    const nome = livre || padrao;
    if (nome) nomes.push(nome);
  }
  return [...new Set(nomes)];
}

// Atributos marcados como "sim" (BOOL verdadeiro e enums marcados) e os links de redes e agendamento (campos URL)
export function atributosDoGoogle(atributos: AtributoGoogle[]): { atributos: string[]; links: Record<string, string> } {
  const marcados: string[] = [];
  const links: Record<string, string> = {};
  for (const a of atributos) {
    const id = (a.name ?? "").replace(/^attributes\//, "");
    if (!id) continue;
    if (a.value_type === "URL") {
      const uri = a.uri_values?.[0]?.uri?.trim();
      if (uri && /^https?:\/\//.test(uri)) links[id.replace(/^url_/, "")] = uri;
    } else if (a.value_type === "REPEATED_ENUM") {
      const valores = a.repeated_enum_value?.set_values ?? [];
      if (id === "pay_credit_card_types_accepted") {
        if (valores.length > 0) marcados.push(`Aceita ${valores.map((v) => ROTULO_BANDEIRA[v] ?? rotuloDeId(v)).join(", ")}`);
      } else {
        for (const valor of valores) marcados.push(ROTULO_VALOR[valor] ?? rotuloDeId(valor));
      }
    } else if (a.value_type === "ENUM") {
      const valor = a.values?.[0];
      const rotulo = typeof valor === "string" ? ROTULO_ENUM[`${id}:${valor}`] : undefined;
      if (rotulo) marcados.push(rotulo);
    } else if (a.value_type === "BOOL" && a.values?.[0] === true) {
      marcados.push(ROTULO_ATRIBUTO[id] ?? rotuloDeId(id));
    }
  }
  return { atributos: [...new Set(marcados)], links };
}

// Nota com uma casa decimal, como o painel mostra. Sem avaliações, não há nota.
export function notaDoGoogle(media: number | null | undefined): number | null {
  return typeof media === "number" && media > 0 ? Math.round(media * 10) / 10 : null;
}

// Avaliações criadas dentro da janela, da mais recente para a mais antiga. A resposta do dono entra junto, se existir.
export function avaliacoesDoGoogle(reviews: AvaliacaoGoogle[], agoraMs: number, janelaDias = JANELA_AVALIACOES_DIAS): AvaliacaoPerfil[] {
  const corte = agoraMs - janelaDias * 86_400_000;
  return reviews
    .filter((r) => tempo(r.create_time ?? "") >= corte)
    .sort((a, b) => tempo(b.create_time ?? "") - tempo(a.create_time ?? ""))
    .map((r) => {
      const resposta = r.review_reply?.comment?.trim() || null;
      const quandoResposta = r.review_reply?.update_time ?? r.review_reply?.create_time ?? null;
      return {
        id: r.review_id ?? r.name?.split("/").pop() ?? "",
        autor: r.reviewer?.is_anonymous ? "Anônimo" : r.reviewer?.display_name?.trim() || "Anônimo",
        estrelas: ESTRELAS[r.star_rating ?? ""] ?? 0,
        texto: r.comment?.trim() ?? "",
        data: dataBrasil(r.create_time ?? ""),
        resposta,
        resposta_em: resposta && quandoResposta ? dataBrasil(quandoResposta) : null,
      };
    });
}

// O Google devolve o endereço da imagem com um tamanho no fim (=s0 é o original). Trocamos pelo tamanho que o painel usa.
export function urlDaFoto(url: string, lado: number): string {
  return /=s\d+$/.test(url) ? url.replace(/=s\d+$/, `=s${lado}`) : url;
}

// A logo é a mídia de categoria PROFILE (o círculo do perfil no Google). Sem ela, o painel mostra "Sem logo".
export function logoDoGoogle(midias: MidiaGoogle[]): string | null {
  const logo = midias.find((m) => m.location_association?.category === "PROFILE" && m.google_url && (!m.media_format || m.media_format === "PHOTO"));
  return logo?.google_url ? urlDaFoto(logo.google_url, 300) : null;
}

// Texto do painel para a falha de leitura. A chave do Composio recusada derruba todos os clientes ao mesmo tempo,
// então o aviso diz a causa em vez de repetir o erro técnico.
export function motivoDaFalha(motivo: string): string {
  if (/COMPOSIO_API_KEY não configurada/.test(motivo)) return "a COMPOSIO_API_KEY não está configurada na Vercel";
  if (/invalid api key/i.test(motivo)) {
    return "o Composio recusou a COMPOSIO_API_KEY. Troque o valor na Vercel (Production) e faça um novo deploy";
  }
  return motivo;
}

// Texto de qualquer erro. Error dá a mensagem; texto dá o próprio texto; objeto com `message` dá a mensagem.
// Outros objetos não viram JSON: podem trazer cabeçalhos com a chave do Composio, e isso não pode ir para o log nem para o banco.
export function mensagemDoErro(e: unknown): string {
  if (e instanceof Error) return e.message || "erro sem detalhe";
  if (typeof e === "string") return e || "erro sem detalhe";
  const mensagem = (e as { message?: unknown } | null | undefined)?.message;
  return typeof mensagem === "string" && mensagem ? mensagem : "erro sem detalhe";
}

// Parte opcional da leitura: se falha, a parte entra em `falhas`, o motivo (texto do painel) entra em `motivos`
// e o erro original vai ao log. As outras partes seguem.
export async function lerOpcional<T>(parte: string, leitura: () => Promise<T>, falhas: string[], motivos: Record<string, string>): Promise<T | null> {
  try {
    return await leitura();
  } catch (e) {
    const bruto = mensagemDoErro(e);
    falhas.push(parte);
    motivos[parte] = motivoDaFalha(bruto).slice(0, 240);
    console.error(`espelho do Google, ${parte}:`, bruto);
    return null;
  }
}

export type LeituraParaProteger = {
  fotos: FotoPerfil[] | null;
  extras: ExtrasGoogle;
  falhas: string[];
  // Partes que o Google trouxe vazias (lista sem itens). Vazio pode ser "não há nada" ou "resposta sem o campo":
  // o JSON do Google omite zero e lista vazia, e os dois casos chegam iguais.
  vazios: string[];
};

// Vazio só apaga o guardado quando o guardado também estava vazio. Se o painel já tinha itens, a parte vira falha
// e o painel segue com a última leitura boa (a mesma regra que já existe para "Google não respondeu").
// Primeira leitura (sem guardado): aceita o vazio. Decisão da equipe: uma remoção real de todos os itens
// fica como "parcial" até o Google voltar a ter algo. Para avaliações, isso é raro.
export function protegerContraEsvaziamento(
  guardado: DadosPerfil | null,
  leitura: LeituraParaProteger,
): { fotos: FotoPerfil[] | null; extras: ExtrasGoogle; falhas: string[] } {
  const extras: ExtrasGoogle = { ...leitura.extras };
  let fotos = leitura.fotos;
  const falhas = [...leitura.falhas];
  const marcar = (parte: string) => {
    if (!falhas.includes(parte)) falhas.push(parte);
  };
  if (guardado) {
    if (leitura.vazios.includes("fotos") && (guardado.fotos.length > 0 || guardado.logo)) {
      fotos = null;
      delete extras.logo;
      marcar("fotos");
    }
    if (leitura.vazios.includes("atributos e links") && (guardado.atributos.length > 0 || Object.keys(guardado.links).length > 0)) {
      delete extras.atributos;
      delete extras.links;
      marcar("atributos e links");
    }
    if (leitura.vazios.includes("avaliações") && (guardado.avaliacoes.length > 0 || guardado.total_avaliacoes > 0)) {
      delete extras.avaliacoes;
      delete extras.nota;
      delete extras.total_avaliacoes;
      marcar("avaliações");
    }
  }
  return { fotos, extras, falhas };
}

// Só a leitura completa vai ao cache. Com alguma parte que o Google não respondeu, a próxima carga tenta de novo.
export const podeGuardarEspelho = (falhas: string[]): boolean => falhas.length === 0;

// Capa sempre; fachada e demais fotos só dentro da janela. A logo (PROFILE) e a foto de perfil não entram aqui.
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

// O que o Google responde ao vivo substitui o que o painel guardava. Campo que não foi lido nesta rodada
// (extras nulo ou sem a chave) fica com a leitura guardada. Posts continuam vindo da leitura guardada.
export function espelharPerfil(
  base: DadosPerfil,
  local: LocalGoogle | null,
  fotos: FotoPerfil[] | null,
  extras: ExtrasGoogle | null = null,
): DadosPerfil {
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
    const descricao = descricaoDoGoogle(local);
    if (descricao !== undefined) saida.descricao = descricao;
    const servicos = servicosDoGoogle(local);
    if (servicos !== undefined) saida.servicos = servicos;
  }
  if (fotos) saida.fotos = fotos;
  if (extras) {
    if (extras.logo !== undefined) saida.logo = extras.logo;
    if (extras.atributos !== undefined) {
      saida.atributos = extras.atributos;
      saida.atributos_total = extras.atributos.length;
    }
    if (extras.links !== undefined) saida.links = extras.links;
    if (extras.avaliacoes !== undefined) saida.avaliacoes = extras.avaliacoes;
    if (extras.nota !== undefined) saida.nota = extras.nota;
    if (extras.total_avaliacoes !== undefined) saida.total_avaliacoes = extras.total_avaliacoes;
  }
  return saida;
}
