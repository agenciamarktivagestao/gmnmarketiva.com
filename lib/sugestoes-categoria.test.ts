import { test } from "node:test";
import assert from "node:assert/strict";
import * as modulo from "./sugestoes-categoria.ts";
import { sugerirCategorias, normalizarCategoria } from "./sugestoes-categoria.ts";

const motivo = "clientes buscam esse serviço nas avaliações";

test("gera pergunta de categoria secundária com motivo", () => {
  const r = sugerirCategorias({
    principal: "Ótica",
    candidatas: [{ nome: "Lentes de contato", tipo: "categoria_secundaria", motivo }],
  });
  assert.equal(r.perguntas.length, 1);
  assert.equal(r.perguntas[0].tipo, "categoria_secundaria");
  assert.equal(r.perguntas[0].categoria, "Lentes de contato");
  assert.equal(r.perguntas[0].motivo, motivo);
  assert.match(r.perguntas[0].texto, /categoria secundária/);
  assert.ok(r.perguntas[0].texto.endsWith("?"), "o texto precisa ser uma pergunta");
});

test("gera pergunta de subcategoria com o texto próprio", () => {
  const r = sugerirCategorias({
    principal: "Ótica",
    candidatas: [{ nome: "Óculos de sol", tipo: "subcategoria", motivo }],
  });
  assert.equal(r.perguntas[0].tipo, "subcategoria");
  assert.match(r.perguntas[0].texto, /subcategoria/);
});

test("acento e maiúsculas são tratados do mesmo jeito na comparação", () => {
  assert.equal(normalizarCategoria("  ÓTICA  "), normalizarCategoria("otica"));
  assert.equal(normalizarCategoria("Clínica   Estética"), "clinica estetica");

  const r = sugerirCategorias({
    principal: "Clínica Estética",
    candidatas: [{ nome: "CLINICA estetica", tipo: "categoria_secundaria", motivo }],
  });
  assert.equal(r.perguntas.length, 0, "igual à principal, sem acento e em maiúsculas, não vira pergunta");
  assert.equal(r.descartadas[0].razao.includes("principal"), true);
});

test("candidatas iguais entre si, com outra capitalização, viram uma pergunta só", () => {
  const r = sugerirCategorias({
    principal: "Ótica",
    candidatas: [
      { nome: "Lentes de Contato", tipo: "categoria_secundaria", motivo },
      { nome: "lentes de contato", tipo: "categoria_secundaria", motivo: "outro motivo" },
    ],
  });
  assert.equal(r.perguntas.length, 1);
  assert.equal(r.perguntas[0].motivo, motivo, "fica a primeira");
  assert.equal(r.descartadas.length, 1);
});

test("não sugere o que já existe no perfil, mesmo com acento ou maiúsculas diferentes", () => {
  const r = sugerirCategorias({
    principal: "Ótica",
    secundarias: ["Optometrista"],
    candidatas: [
      { nome: "OPTOMÉTRISTA", tipo: "categoria_secundaria", motivo },
      { nome: "Joalheria", tipo: "categoria_secundaria", motivo },
    ],
  });
  assert.deepEqual(r.perguntas.map((p) => p.categoria), ["Joalheria"]);
  assert.equal(r.descartadas[0].razao, "já está no perfil");
});

test("a categoria principal nunca aparece como troca nem remoção", () => {
  const r = sugerirCategorias({
    principal: "Ótica",
    secundarias: ["Joalheria"],
    candidatas: [
      { nome: "ótica", tipo: "categoria_secundaria", motivo },
      { nome: "Ótica", tipo: "subcategoria", motivo },
      // Tipo forjado em tempo de execução: troca e remoção não existem como saída
      { nome: "Ótica", tipo: "troca" as never, motivo },
      { nome: "Ótica", tipo: "remocao" as never, motivo },
    ],
  });
  assert.equal(r.perguntas.length, 0, "a principal não vira pergunta de nenhum tipo");
  for (const p of r.perguntas) {
    assert.notEqual(normalizarCategoria(p.categoria), normalizarCategoria("Ótica"));
    assert.ok(["categoria_secundaria", "subcategoria"].includes(p.tipo));
    assert.doesNotMatch(p.texto, /troc|remov|substitu|tirar|retir/i);
  }
  assert.equal(r.descartadas.length, 4);
  assert.match(r.descartadas[0].razao, /nunca é trocada nem removida/);
});

test("candidata sem motivo ou com tipo desconhecido é descartada", () => {
  const r = sugerirCategorias({
    principal: "Ótica",
    candidatas: [
      { nome: "Joalheria", tipo: "categoria_secundaria", motivo: "   " },
      { nome: "Relojoaria", tipo: "troca" as never, motivo },
      { nome: "Ópticas premium", tipo: "subcategoria", motivo },
    ],
  });
  assert.deepEqual(r.perguntas.map((p) => p.categoria), ["Ópticas premium"]);
  assert.match(r.descartadas[0].razao, /sem motivo/);
  assert.match(r.descartadas[1].razao, /tipo de sugestão desconhecido/);
});

test("candidata repetida que veio sem motivo não impede a versão com motivo", () => {
  const r = sugerirCategorias({
    principal: "Ótica",
    candidatas: [
      { nome: "Joalheria", tipo: "categoria_secundaria", motivo: "" },
      { nome: "joalheria", tipo: "categoria_secundaria", motivo },
    ],
  });
  assert.equal(r.perguntas.length, 1);
  assert.equal(r.perguntas[0].categoria, "joalheria");
});

test("nome vazio é descartado", () => {
  const r = sugerirCategorias({
    principal: "Ótica",
    candidatas: [{ nome: "   ", tipo: "categoria_secundaria", motivo }],
  });
  assert.equal(r.perguntas.length, 0);
  assert.equal(r.descartadas[0].razao, "nome vazio");
});

test("sem categoria principal informada, nada é sugerido", () => {
  const r = sugerirCategorias({
    principal: "  ",
    candidatas: [{ nome: "Joalheria", tipo: "categoria_secundaria", motivo }],
  });
  assert.equal(r.perguntas.length, 0);
  assert.equal(r.descartadas.length, 1);
});

test("a entrada não é alterada pela função", () => {
  const entrada = {
    principal: "Ótica",
    secundarias: ["Optometrista"],
    candidatas: [{ nome: "Joalheria", tipo: "categoria_secundaria" as const, motivo }],
  };
  const copia = structuredClone(entrada);
  sugerirCategorias(entrada);
  assert.deepEqual(entrada, copia);
});

test("o módulo só exporta funções de leitura: nenhuma aplica mudança", () => {
  assert.deepEqual(Object.keys(modulo).sort(), ["normalizarCategoria", "sugerirCategorias"]);
});
