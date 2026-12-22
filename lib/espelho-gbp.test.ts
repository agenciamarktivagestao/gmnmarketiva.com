import { test } from "node:test";
import assert from "node:assert/strict";
import {
  motivoDaFalha,
  podeGuardarEspelho,
  atributosDoGoogle,
  avaliacoesDoGoogle,
  categoriasDoGoogle,
  descricaoDoGoogle,
  enderecoDoGoogle,
  espelharPerfil,
  etiquetaDoEspelho,
  fotosDoGoogle,
  horarioDoGoogle,
  idDoLocal,
  logoDoGoogle,
  notaDoGoogle,
  servicosDoGoogle,
  urlDaFoto,
  type AvaliacaoGoogle,
  type LocalGoogle,
  type MidiaGoogle,
} from "./espelho-gbp.ts";
import { normalizarPerfil, type DadosPerfil } from "./perfil.ts";

// Resposta real do Google para a Clínica Dentária Central Norte (campos que o espelho usa)
const CLINICA: LocalGoogle = {
  title: "Clínica Dentária Central Norte",
  categories: {
    primaryCategory: { displayName: "Clínica odontológica" },
    additionalCategories: [{ displayName: "Implantes" }],
  },
  phone_numbers: { primaryPhone: "(43) 3337-1313" },
  storefront_address: { addressLines: ["Avenida Saul Elkind, 1433"], locality: "Londrina", sublocality: "Cj Hab Violim" } as LocalGoogle["storefront_address"],
  website_uri: null,
  regular_hours: {
    periods: [
      { openDay: "MONDAY", closeDay: "MONDAY", openTime: { hours: 8 }, closeTime: { hours: 19 } },
      { openDay: "SATURDAY", closeDay: "SATURDAY", openTime: { hours: 8 }, closeTime: { hours: 13 } },
    ],
  },
};

const AGORA = Date.parse("2026-12-17T12:00:00Z");
const base = (): DadosPerfil => normalizarPerfil({ descricao: "Texto guardado", avaliacoes: [], fotos: [] });

test("idDoLocal devolve locations/ID a partir do nome completo ou do curto", () => {
  assert.equal(idDoLocal("accounts/110392337442457375744/locations/5133814843473666058"), "locations/5133814843473666058");
  assert.equal(idDoLocal("locations/5133814843473666058"), "locations/5133814843473666058");
  assert.equal(idDoLocal(""), null);
  assert.equal(idDoLocal(null), null);
});

test("enderecoDoGoogle junta as linhas do endereço e a cidade, sem o bairro", () => {
  assert.equal(enderecoDoGoogle(CLINICA.storefront_address), "Avenida Saul Elkind, 1433, Londrina");
  assert.equal(enderecoDoGoogle(null), "");
});

test("horarioDoGoogle converte dias e horas e deixa de fora período incompleto", () => {
  assert.deepEqual(horarioDoGoogle(CLINICA.regular_hours?.periods), [
    { dia: "seg", abre: "08:00", fecha: "19:00" },
    { dia: "sab", abre: "08:00", fecha: "13:00" },
  ]);
  assert.deepEqual(
    horarioDoGoogle([
      { openDay: "SUNDAY", openTime: { hours: 9 } },
      { openDay: "FRIDAY", openTime: { hours: 0 }, closeTime: { hours: 24 } },
    ]),
    [{ dia: "sex", abre: "00:00", fecha: "24:00" }],
  );
  assert.deepEqual(horarioDoGoogle(undefined), []);
});

test("categoriasDoGoogle separa a principal das secundárias", () => {
  assert.deepEqual(categoriasDoGoogle(CLINICA.categories), { categoria: "Clínica odontológica", extras: ["Implantes"] });
  assert.deepEqual(categoriasDoGoogle(null), { categoria: null, extras: [] });
});

test("urlDaFoto troca o tamanho no fim do endereço e mantém o resto", () => {
  assert.equal(urlDaFoto("https://lh3.googleusercontent.com/abc=s0", 1200), "https://lh3.googleusercontent.com/abc=s1200");
  assert.equal(urlDaFoto("https://lh3.googleusercontent.com/abc=s300", 600), "https://lh3.googleusercontent.com/abc=s600");
  assert.equal(urlDaFoto("https://exemplo.com/foto.jpg", 600), "https://exemplo.com/foto.jpg");
});

test("fotosDoGoogle mantém a capa sempre e só as fotos recentes", () => {
  const midias: MidiaGoogle[] = [
    { create_time: "2026-04-01T10:00:00Z", google_url: "https://lh3/capa-antiga=s0", location_association: { category: "COVER" }, media_format: "PHOTO" },
    { create_time: "2026-11-27T10:00:00Z", google_url: "https://lh3/recente=s0", location_association: { category: "ADDITIONAL" }, media_format: "PHOTO" },
    { create_time: "2026-10-01T10:00:00Z", google_url: "https://lh3/antiga=s0", location_association: { category: "ADDITIONAL" }, media_format: "PHOTO" },
    { create_time: "2026-12-01T10:00:00Z", google_url: "https://lh3/fachada=s0", location_association: { category: "EXTERIOR" }, media_format: "PHOTO" },
    { create_time: "2026-12-01T10:00:00Z", google_url: "https://lh3/perfil=s0", location_association: { category: "PROFILE" }, media_format: "PHOTO" },
    { create_time: "2026-12-01T10:00:00Z", google_url: "https://lh3/video=s0", location_association: { category: "ADDITIONAL" }, media_format: "VIDEO" },
  ];
  const fotos = fotosDoGoogle(midias, AGORA);
  assert.deepEqual(
    fotos.map((f) => [f.categoria, f.url]),
    [
      ["capa", "https://lh3/capa-antiga=s1200"],
      ["fachada", "https://lh3/fachada=s600"],
      ["foto", "https://lh3/recente=s600"],
    ],
  );
});

test("espelharPerfil troca os campos do local e as fotos, e mantém descrição e avaliações", () => {
  const fotos = fotosDoGoogle([{ create_time: "2026-04-01T10:00:00Z", google_url: "https://lh3/c=s0", location_association: { category: "COVER" } }], AGORA);
  const perfil = espelharPerfil(base(), CLINICA, fotos);
  assert.equal(perfil.titulo, "Clínica Dentária Central Norte");
  assert.equal(perfil.categoria, "Clínica odontológica");
  assert.deepEqual(perfil.categorias_extras, ["Implantes"]);
  assert.equal(perfil.endereco, "Avenida Saul Elkind, 1433, Londrina");
  assert.equal(perfil.telefone, "(43) 3337-1313");
  assert.equal(perfil.site, null);
  assert.equal(perfil.horario.length, 2);
  assert.equal(perfil.fotos[0].categoria, "capa");
  assert.equal(perfil.descricao, "Texto guardado");
});

test("espelharPerfil sem resposta do Google devolve o perfil guardado", () => {
  const guardado = base();
  assert.deepEqual(espelharPerfil(guardado, null, null), guardado);
});

test("espelharPerfil com horário vazio no Google esvazia o horário, sem voltar ao guardado", () => {
  const guardado = normalizarPerfil({ horario: [{ dia: "seg", abre: "09:00", fecha: "18:00" }] });
  const perfil = espelharPerfil(guardado, { ...CLINICA, regular_hours: null }, null);
  assert.deepEqual(perfil.horario, []);
});

test("descricaoDoGoogle lê a descrição; campo ausente mantém o guardado; sem descrição vira vazio", () => {
  assert.equal(descricaoDoGoogle({ profile: { description: "  Texto do Google.  " } }), "Texto do Google.");
  assert.equal(descricaoDoGoogle({ profile: null }), "");
  assert.equal(descricaoDoGoogle({}), undefined);
});

test("servicosDoGoogle dá o nome da categoria aos tipos padrão e usa o texto escrito nos livres", () => {
  const local: LocalGoogle = {
    categories: {
      primaryCategory: {
        displayName: "Clínica odontológica",
        serviceTypes: [{ serviceTypeId: "job_type_id:dental_implants", displayName: "Implantes dentários" }],
      },
    },
    service_items: [
      { structuredServiceItem: { serviceTypeId: "job_type_id:dental_implants" } },
      { structuredServiceItem: { serviceTypeId: "job_type_id:sem_nome" } },
      { freeFormServiceItem: { label: { displayName: "Harmonização Facial" } } },
      { freeFormServiceItem: { label: { displayName: "Harmonização Facial" } } },
    ],
  };
  assert.deepEqual(servicosDoGoogle(local), ["Implantes dentários", "Harmonização Facial"]);
  assert.equal(servicosDoGoogle({}), undefined);
  assert.deepEqual(servicosDoGoogle({ service_items: null }), []);
});

test("atributosDoGoogle lista só os marcados como sim e separa os links", () => {
  const r = atributosDoGoogle([
    { name: "attributes/has_wheelchair_accessible_entrance", value_type: "BOOL", values: [true] },
    { name: "attributes/has_restroom", value_type: "BOOL", values: [false] },
    { name: "attributes/has_free_wifi", value_type: "BOOL", values: [true] },
    { name: "attributes/has_secret_thing", value_type: "BOOL", values: [true] },
    { name: "attributes/url_instagram", value_type: "URL", uri_values: [{ uri: "https://instagram.com/clinicacentralnorte/" }] },
    { name: "attributes/url_appointment", value_type: "URL", uri_values: [{ uri: "ftp://nao-entra" }] },
    { name: "attributes/languages_spoken", value_type: "REPEATED_ENUM", repeated_enum_value: { set_values: ["portuguese_spoken"], unset_values: [] } },
  ]);
  assert.deepEqual(r.atributos, ["Entrada acessível para cadeirante", "Wi-Fi grátis", "Has secret thing", "Fala português"]);
  assert.deepEqual(r.links, { instagram: "https://instagram.com/clinicacentralnorte/" });
});

test("atributosDoGoogle traduz Wi-Fi, bandeiras de cartão e os atributos reais dos clientes", () => {
  const r = atributosDoGoogle([
    { name: "attributes/wi_fi", value_type: "ENUM", values: ["free_wi_fi"] },
    { name: "attributes/pay_credit_card_types_accepted", value_type: "REPEATED_ENUM", repeated_enum_value: { set_values: ["visa", "mastercard", "american_express"], unset_values: [] } },
    { name: "attributes/has_delivery", value_type: "BOOL", values: [true] },
    { name: "attributes/is_owned_by_women", value_type: "BOOL", values: [true] },
    { name: "attributes/has_parking_lot_free", value_type: "BOOL", values: [true] },
    { name: "attributes/url_whatsapp", value_type: "URL", uri_values: [{ uri: "https://wa.me/5543984056274" }] },
  ]);
  assert.deepEqual(r.atributos, [
    "Wi-Fi grátis",
    "Aceita Visa, Mastercard, American Express",
    "Entrega",
    "Negócio de propriedade feminina",
    "Estacionamento gratuito",
  ]);
  assert.deepEqual(r.links, { whatsapp: "https://wa.me/5543984056274" });
});

test("atributosDoGoogle ignora ENUM sem valor conhecido e não mostra bandeira quando a lista vem vazia", () => {
  const r = atributosDoGoogle([
    { name: "attributes/wi_fi", value_type: "ENUM", values: ["paid_wi_fi"] },
    { name: "attributes/pay_credit_card_types_accepted", value_type: "REPEATED_ENUM", repeated_enum_value: { set_values: [], unset_values: ["visa"] } },
  ]);
  assert.deepEqual(r.atributos, []);
});

test("logoDoGoogle pega a mídia PROFILE (o círculo do perfil) e não confunde com a capa", () => {
  const midias = [
    { google_url: "https://lh3.googleusercontent.com/capa=s0", media_format: "PHOTO", location_association: { category: "COVER" } },
    { google_url: "https://lh3.googleusercontent.com/logo=s0", media_format: "PHOTO", location_association: { category: "PROFILE" } },
  ] as unknown as Parameters<typeof logoDoGoogle>[0];
  assert.equal(logoDoGoogle(midias), "https://lh3.googleusercontent.com/logo=s300");
  assert.equal(logoDoGoogle([midias[0]]), null);
  assert.equal(logoDoGoogle([]), null);
});

test("espelharPerfil aplica a logo do Google e deixa a anterior quando ela não veio", () => {
  const base = normalizarPerfil({ logo: "https://antiga.example/logo.png" });
  assert.equal(espelharPerfil(base, null, null, { logo: "https://nova.example/logo=s300" }).logo, "https://nova.example/logo=s300");
  assert.equal(espelharPerfil(base, null, null, { logo: null }).logo, null);
  assert.equal(espelharPerfil(base, null, null, {}).logo, "https://antiga.example/logo.png");
});

test("notaDoGoogle arredonda para uma casa e não mostra nota sem avaliações", () => {
  assert.equal(notaDoGoogle(4.900000095367432), 4.9);
  assert.equal(notaDoGoogle(4.96), 5);
  assert.equal(notaDoGoogle(0), null);
  assert.equal(notaDoGoogle(undefined), null);
});

test("avaliacoesDoGoogle guarda só a janela, da mais recente, com a resposta do dono e a data de Brasília", () => {
  const reviews: AvaliacaoGoogle[] = [
    { review_id: "a", create_time: "2026-12-11T17:42:29.657016Z", comment: "Esse lente atendimento", star_rating: "FIVE", reviewer: { display_name: "Alex" }, review_reply: null },
    {
      review_id: "b",
      create_time: "2026-12-14T02:30:00Z",
      comment: null,
      star_rating: "THREE",
      reviewer: { display_name: "  priscila  " },
      review_reply: { comment: "Obrigado!", update_time: "2026-12-15T13:00:00Z" },
    },
    { review_id: "antiga", create_time: "2026-10-01T10:00:00Z", comment: "fora da janela", star_rating: "ONE", reviewer: { display_name: "X" } },
  ];
  const agora = Date.parse("2026-12-18T12:00:00Z");
  assert.deepEqual(avaliacoesDoGoogle(reviews, agora), [
    { id: "b", autor: "priscila", estrelas: 3, texto: "", data: "2026-12-13", resposta: "Obrigado!", resposta_em: "2026-12-15" },
    { id: "a", autor: "Alex", estrelas: 5, texto: "Esse lente atendimento", data: "2026-12-11", resposta: null, resposta_em: null },
  ]);
});

test("espelharPerfil aplica o que o Google leu e mantém o guardado do que não foi lido", () => {
  const guardado = normalizarPerfil({
    descricao: "Guardada",
    servicos: ["Antigo"],
    atributos: ["Antigo"],
    links: { facebook: "https://facebook.com/antigo" },
    nota: 3,
    total_avaliacoes: 1,
  });
  const local: LocalGoogle = { ...CLINICA, profile: { description: "Nova" }, service_items: [{ freeFormServiceItem: { label: { displayName: "Botox" } } }] };
  const perfil = espelharPerfil(guardado, local, null, {
    atributos: ["Banheiro"],
    links: {},
    avaliacoes: [],
    nota: 4.9,
    total_avaliacoes: 825,
  });
  assert.equal(perfil.descricao, "Nova");
  assert.deepEqual(perfil.servicos, ["Botox"]);
  assert.deepEqual(perfil.atributos, ["Banheiro"]);
  assert.equal(perfil.atributos_total, 1);
  assert.deepEqual(perfil.links, {});
  assert.equal(perfil.nota, 4.9);
  assert.equal(perfil.total_avaliacoes, 825);

  // Sem o que o Google leu nesta rodada, tudo fica com o guardado
  const sem = espelharPerfil(guardado, null, null, null);
  assert.equal(sem.descricao, "Guardada");
  assert.deepEqual(sem.servicos, ["Antigo"]);
  assert.equal(sem.nota, 3);
});

test("etiquetaDoEspelho separa o cache de cada cliente", () => {
  assert.equal(etiquetaDoEspelho("abc"), "espelho-gbp:abc");
  assert.notEqual(etiquetaDoEspelho("abc"), etiquetaDoEspelho("def"));
});

test("motivoDaFalha explica a chave recusada e a chave ausente, e deixa os outros erros como estão", () => {
  const recusada = "Unable to retrieve tool with slug GOOGLE_BUSINESS_PROFILE_GET_LOCATION: Invalid API key: ck_**qdNo";
  assert.match(motivoDaFalha(recusada), /recusou a COMPOSIO_API_KEY/);
  assert.match(motivoDaFalha("COMPOSIO_API_KEY não configurada"), /não está configurada/);
  assert.equal(motivoDaFalha("Composio recusou a leitura do local: quota"), "Composio recusou a leitura do local: quota");
});

test("só leitura completa vai ao cache: com parte faltando, a próxima carga tenta o Google de novo", () => {
  assert.equal(podeGuardarEspelho([]), true);
  assert.equal(podeGuardarEspelho(["fotos"]), false);
  assert.equal(podeGuardarEspelho(["atributos e links", "avaliações"]), false);
});
