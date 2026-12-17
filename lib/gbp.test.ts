import assert from "node:assert/strict";
import { test } from "node:test";
import { janelaSincronia } from "./gbp.ts";

test("janelaSincronia termina três dias antes de hoje, em Brasília, e cobre 30 dias", () => {
  // 16/12/2026 às 02:00 UTC ainda é 15/12 em Brasília.
  const j = janelaSincronia(new Date("2026-12-16T02:00:00Z"));
  assert.equal(j.fim, "2026-12-12");
  assert.equal(j.inicio, "2026-11-13");
});
