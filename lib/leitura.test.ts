import assert from "node:assert/strict";
import { test } from "node:test";
import { diasDesde, leituraAntiga } from "./leitura.ts";

const agora = new Date("2026-12-22T15:00:00-03:00");

test("conta dias corridos a partir da data da leitura", () => {
  assert.equal(diasDesde("2026-11-16", agora), 36);
  assert.equal(diasDesde("2026-12-22", agora), 0);
});

test("aceita timestamp e usa só a parte da data", () => {
  assert.equal(diasDesde("2026-11-16T03:00:00Z", agora), 36);
});

test("leitura com até 7 dias não é antiga", () => {
  assert.equal(leituraAntiga("2026-12-20", agora), false);
  assert.equal(leituraAntiga("2026-12-15", agora), false, "7 dias ainda não passa do limite");
});

test("leitura com mais de 7 dias é antiga", () => {
  assert.equal(leituraAntiga("2026-12-14", agora), true);
  assert.equal(leituraAntiga("2026-11-16", agora), true);
});

test("sem data de leitura não há o que avisar", () => {
  assert.equal(leituraAntiga(null, agora), false);
  assert.equal(leituraAntiga(undefined, agora), false);
});
