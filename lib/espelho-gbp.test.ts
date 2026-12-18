import { test } from "node:test";
import assert from "node:assert/strict";
import { categoriasDoGoogle, enderecoDoGoogle, espelharPerfil, fotosDoGoogle, horarioDoGoogle, idDoLocal, urlDaFoto, type LocalGoogle, type MidiaGoogle } from "./espelho-gbp.ts";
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
