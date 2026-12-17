import { test } from "node:test";
import assert from "node:assert/strict";
import { fotoDoPerfil, iniciais, midiaDaCategoria } from "./identidade.ts";
import type { Midia } from "./tipos.ts";

const BASE: Midia = {
  id: "m",
  cliente_id: "c1",
  caminho: "perfil.jpg",
  url: "https://exemplo.test/perfil.jpg",
  nome_original: null,
  largura: null,
  altura: null,
  bytes: null,
  categoria: "PROFILE",
  nota: null,
  status: "enviada",
  enviada_em: null,
  criado_por: null,
  criado_em: "2026-01-01T00:00:00Z",
};
const midia = (o: Partial<Midia>): Midia => ({ ...BASE, ...o });

test("iniciais ignoram títulos e separadores", () => {
  assert.equal(iniciais("Dra. Ana Luiza"), "AL");
  assert.equal(iniciais("Ótica · João Cândido"), "ÓJ");
  assert.equal(iniciais("Marktiva"), "M");
  assert.equal(iniciais("   "), "?");
});

test("fotoDoPerfil pega a foto de perfil mais recente, sem cancelada nem outras categorias", () => {
  const midias = [
    midia({ id: "antiga", url: "https://x/antiga.jpg", criado_em: "2026-01-01T00:00:00Z" }),
    midia({ id: "nova", url: "https://x/nova.jpg", criado_em: "2026-03-01T00:00:00Z" }),
    midia({ id: "cancelada", url: "https://x/cancelada.jpg", status: "cancelada", criado_em: "2026-04-01T00:00:00Z" }),
    midia({ id: "capa", url: "https://x/capa.jpg", categoria: "COVER", criado_em: "2026-05-01T00:00:00Z" }),
    midia({ id: "outro", url: "https://x/outro.jpg", cliente_id: "c2", criado_em: "2026-06-01T00:00:00Z" }),
  ];
  assert.equal(fotoDoPerfil(midias, "c1"), "https://x/nova.jpg");
});

test("fotoDoPerfil devolve null sem foto de perfil", () => {
  assert.equal(fotoDoPerfil([midia({ categoria: "ADDITIONAL" })], "c1"), null);
  assert.equal(fotoDoPerfil([], "c1"), null);
});

test("midiaDaCategoria separa capa e foto de perfil", () => {
  const midias = [
    midia({ id: "capa", url: "https://x/capa.jpg", categoria: "COVER" }),
    midia({ id: "perfil", url: "https://x/perfil.jpg", categoria: "PROFILE" }),
  ];
  assert.equal(midiaDaCategoria(midias, "c1", "COVER"), "https://x/capa.jpg");
  assert.equal(midiaDaCategoria(midias, "c1", "PROFILE"), "https://x/perfil.jpg");
  assert.equal(midiaDaCategoria(midias, "c2", "COVER"), null);
});
