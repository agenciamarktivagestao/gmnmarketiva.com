import { test } from "node:test";
import assert from "node:assert/strict";
import { arquivosDaResposta, caminhoDaImagem, consultaDaPasta, linkDeDownload } from "./drive-imagens.ts";

test("consulta só lista imagens da pasta, fora da lixeira", () => {
  const q = consultaDaPasta("1AbC-_9");
  assert.match(q ?? "", /'1AbC-_9' in parents/);
  assert.match(q ?? "", /trashed = false/);
  assert.match(q ?? "", /image\/jpeg/);
});

test("id de pasta com caracteres estranhos é recusado", () => {
  assert.equal(consultaDaPasta("abc' or true"), null);
  assert.equal(caminhoDaImagem("c1", "x/../y", "image/jpeg"), null);
});

test("caminho é o mesmo para o mesmo arquivo (não duplica)", () => {
  assert.equal(caminhoDaImagem("c1", "f123", "image/png"), "c1/drive-f123.png");
  assert.equal(caminhoDaImagem("c1", "f123", "image/jpeg"), "c1/drive-f123.jpg");
});

test("lê a lista nas duas formas de resposta do Composio", () => {
  const a = { data: { files: [{ id: "1", name: "a.jpg", mimeType: "image/jpeg" }, { id: "2", name: "b.pdf", mimeType: "application/pdf" }] } };
  const b = { data: { data: { files: [{ id: "3", name: "c.png", mimeType: "image/png" }] } } };
  assert.deepEqual(arquivosDaResposta(a).map((f) => f.id), ["1"]);
  assert.deepEqual(arquivosDaResposta(b).map((f) => f.id), ["3"]);
});

test("link de download sai da resposta staged", () => {
  assert.equal(linkDeDownload({ data: { downloaded_file_content: { s3url: "https://s3/x" } } }), "https://s3/x");
  assert.equal(linkDeDownload({ data: {} }), null);
});
