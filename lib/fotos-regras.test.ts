import { test } from "node:test";
import assert from "node:assert/strict";
import { decidirFotoGaleria, TAMANHO_MINIMO_PADRAO, FORMATOS_ACEITOS } from "./fotos-regras.ts";

const KB = 1024;
const arquivo = (nome: string, tamanhoBytes: number | undefined = 200 * KB, id = "id-novo") => ({ id, nome, tamanhoBytes });

test("LOGO-Cliente.png é bloqueado, com motivo em português", () => {
  const d = decidirFotoGaleria(arquivo("LOGO-Cliente.png"), []);
  assert.equal(d.aceita, false);
  assert.match(d.motivo, /logo/);
  assert.match(d.motivo, /nunca viram foto de galeria/);
});

test("capa_final.jpg é bloqueado: capa separada por sublinhado é palavra inteira", () => {
  const d = decidirFotoGaleria(arquivo("capa_final.jpg"), []);
  assert.equal(d.aceita, false);
  assert.match(d.motivo, /capa/);
});

test("logo, capa e foto de perfil como palavra inteira são bloqueadas em qualquer caixa e separador", () => {
  const nomes = [
    "logo.png",
    "Logo Final.JPG",
    "logo-cliente-v2.jpeg",
    "capa.jpg",
    "CAPA.PNG",
    "Capa do Perfil.jpg",
    "CAPA-DO-PERFIL.PNG",
    "capa_do_perfil.jpg",
    "foto de perfil.jpg",
    "Foto de Perfil.png",
    "Foto_de_Perfil.png",
    "FOTO-DE-PERFIL.JPEG",
    "foto do perfil.jpg",
    "foto perfil.jpg",
    "FotoPerfil.png",
  ];
  for (const nome of nomes) {
    const d = decidirFotoGaleria(arquivo(nome), []);
    assert.equal(d.aceita, false, `deveria bloquear: ${nome}`);
  }
});

test("termo reservado no nome vale mesmo com formato e tamanho válidos", () => {
  const d = decidirFotoGaleria(arquivo("logo.gif", 1 * KB), []);
  assert.equal(d.aceita, false);
  assert.match(d.motivo, /logo/, "o motivo é o termo reservado, não o formato");
});

test("'capa' dentro de outra palavra não bloqueia: capacete.jpg passa", () => {
  const d = decidirFotoGaleria(arquivo("capacete.jpg"), []);
  assert.equal(d.aceita, true, d.motivo);
});

test("'logo' dentro de outra palavra não bloqueia: catalogo-produtos.jpg passa", () => {
  const d = decidirFotoGaleria(arquivo("catalogo-produtos.jpg"), []);
  assert.equal(d.aceita, true, d.motivo);
});

test("'perfil' sozinho não bloqueia: só 'foto de perfil' é reservada", () => {
  assert.equal(decidirFotoGaleria(arquivo("Perfil da equipe.jpg"), []).aceita, true);
  assert.equal(decidirFotoGaleria(arquivo("foto da equipe.jpg"), []).aceita, true);
});

test("fotos comuns em jpg, jpeg e png são aceitas, com extensão em qualquer caixa", () => {
  const nomes = ["Fachada frente.jpg", "Equipe 2026.JPEG", "servico.png", "interior.PNG ", "capacete.jpg"];
  for (const nome of nomes) {
    const d = decidirFotoGaleria(arquivo(nome), []);
    assert.equal(d.aceita, true, `deveria aceitar: ${nome} (${d.motivo})`);
    assert.match(d.motivo, /^Aceita:/);
  }
  assert.deepEqual([...FORMATOS_ACEITOS], ["jpg", "jpeg", "png"]);
});

test("WebP é recusado: o Google cita só JPG e PNG", () => {
  const d = decidirFotoGaleria(arquivo("fachada.webp"), []);
  assert.equal(d.aceita, false);
  assert.match(d.motivo, /formato "webp" não aceito/);
});

test("formatos fora da lista são recusados, inclusive sem extensão e com extensão dupla", () => {
  const nomes = ["video.mp4", "foto.gif", "documento.pdf", "foto", ".jpg", "foto.jpg.exe"];
  for (const nome of nomes) {
    const d = decidirFotoGaleria(arquivo(nome), []);
    assert.equal(d.aceita, false, `deveria recusar: ${nome}`);
    assert.match(d.motivo, /formato/);
  }
});

test("tamanho mínimo padrão é 10 KB, e o limite é inclusivo", () => {
  assert.equal(TAMANHO_MINIMO_PADRAO, 10 * KB);
  assert.equal(decidirFotoGaleria(arquivo("a.jpg", 10 * KB - 1), []).aceita, false);
  assert.equal(decidirFotoGaleria(arquivo("a.jpg", 10 * KB), []).aceita, true);
});

test("tamanho mínimo é configurável e 0 desliga a checagem", () => {
  const opcoes = { tamanhoMinimoBytes: 50 * KB };
  assert.equal(decidirFotoGaleria(arquivo("a.jpg", 20 * KB), [], opcoes).aceita, false);
  assert.equal(decidirFotoGaleria(arquivo("a.jpg", 60 * KB), [], opcoes).aceita, true);
  assert.equal(decidirFotoGaleria(arquivo("a.jpg", 1), [], { tamanhoMinimoBytes: 0 }).aceita, true);
});

test("configuração de tamanho mínimo inválida gera erro", () => {
  assert.throws(() => decidirFotoGaleria(arquivo("a.jpg"), [], { tamanhoMinimoBytes: -1 }), RangeError);
  assert.throws(() => decidirFotoGaleria(arquivo("a.jpg"), [], { tamanhoMinimoBytes: Number.NaN }), RangeError);
});

test("arquivo sem tamanho informado é recusado", () => {
  const d = decidirFotoGaleria({ id: "x", nome: "a.jpg" }, []);
  assert.equal(d.aceita, false);
  assert.match(d.motivo, /tamanho/);
});

test("duplicata pelo id do Drive é recusada, mesmo com outro nome", () => {
  const d = decidirFotoGaleria(arquivo("nova.jpg", 200 * KB, "abc"), [{ id: "abc", nome: "fachada.jpg" }]);
  assert.equal(d.aceita, false);
  assert.match(d.motivo, /id do Drive/);
});

test("duplicata pelo nome é recusada, sem diferença de acento ou maiúsculas", () => {
  const d = decidirFotoGaleria(arquivo("area externa.JPG", 200 * KB, "id-2"), [{ id: "id-1", nome: "Área Externa.jpg" }]);
  assert.equal(d.aceita, false);
  assert.match(d.motivo, /mesmo nome/);
});

test("mesmo nome-base com outra extensão não conta como duplicata (decisão a confirmar)", () => {
  const d = decidirFotoGaleria(arquivo("fachada.png", 200 * KB, "id-2"), [{ id: "id-1", nome: "fachada.jpg" }]);
  assert.equal(d.aceita, true);
});

test("galeria vazia aceita arquivo válido", () => {
  assert.equal(decidirFotoGaleria(arquivo("fachada.jpg"), []).aceita, true);
});

test("arquivo sem nome ou sem id é recusado", () => {
  assert.equal(decidirFotoGaleria(arquivo("   "), []).aceita, false);
  assert.equal(decidirFotoGaleria(arquivo("fachada.jpg", 200 * KB, ""), []).aceita, false);
});
