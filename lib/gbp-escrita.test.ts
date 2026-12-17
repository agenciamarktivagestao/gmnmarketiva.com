import { test } from "node:test";
import assert from "node:assert/strict";
import { argsNovaFoto, argsResponder, decidirResposta, nomeDaAvaliacao, nomeDoLocal, podeEnviarFoto } from "./gbp-escrita.ts";

const CONTA = "accounts/110392337442457375744";
const LOCAL = "locations/8109590543287195892";

test("nome do local monta accounts/{conta}/locations/{local}", () => {
  assert.equal(nomeDoLocal("110392337442457375744", LOCAL), `${CONTA}/locations/8109590543287195892`);
  assert.equal(nomeDoLocal(CONTA, LOCAL), `${CONTA}/locations/8109590543287195892`);
});

test("sem conta ou sem local, não há nome", () => {
  assert.equal(nomeDoLocal(null, LOCAL), null);
  assert.equal(nomeDoLocal(CONTA, null), null);
});

test("nome da avaliação usa a conta e o local do cliente", () => {
  assert.equal(nomeDaAvaliacao("110392337442457375744", LOCAL, "abc123"), `${CONTA}/locations/8109590543287195892/reviews/abc123`);
});

test("review_id já completo é usado como está", () => {
  const completo = `${CONTA}/locations/8109590543287195892/reviews/abc123`;
  assert.equal(nomeDaAvaliacao(null, null, completo), completo);
});

test("sem conta do Google, a avaliação não tem nome e nada é enviado", () => {
  assert.equal(nomeDaAvaliacao(null, LOCAL, "abc123"), null);
});

test("logo e capa nunca vão sozinhas; foto adicional vai", () => {
  assert.equal(podeEnviarFoto("ADDITIONAL"), true);
  assert.equal(podeEnviarFoto("EXTERIOR"), true);
  assert.equal(podeEnviarFoto("COVER"), false);
  assert.equal(podeEnviarFoto("PROFILE"), false);
  assert.equal(podeEnviarFoto("LOGO"), false);
});

test("resposta vazia ou longa demais não é publicada", () => {
  assert.equal(decidirResposta({ texto: "   ", substitui: false, respostaAtual: null }).publicar, false);
  const longa = "á".repeat(3000); // 2 bytes cada: 6000 bytes
  assert.equal(decidirResposta({ texto: longa, substitui: false, respostaAtual: null }).publicar, false);
});

test("avaliação já respondida só recebe troca quando a equipe pediu", () => {
  const ja = { texto: "Obrigado!", respostaAtual: "Resposta antiga" };
  assert.equal(decidirResposta({ ...ja, substitui: false }).publicar, false);
  assert.equal(decidirResposta({ ...ja, substitui: true }).publicar, true);
});

test("avaliação sem resposta publica quando aprovada", () => {
  assert.equal(decidirResposta({ texto: "Obrigado pelo contato.", substitui: false, respostaAtual: null }).publicar, true);
});

test("argumentos do Composio seguem o schema do Google", () => {
  assert.deepEqual(argsResponder("accounts/1/locations/2/reviews/3", "Oi"), { review_name: "accounts/1/locations/2/reviews/3", comment: "Oi" });
  assert.deepEqual(argsNovaFoto("accounts/1/locations/2", "https://x/y.jpg", "ADDITIONAL"), {
    location_name: "accounts/1/locations/2",
    media_format: "PHOTO",
    source_url: "https://x/y.jpg",
    location_association: { category: "ADDITIONAL" },
  });
});
