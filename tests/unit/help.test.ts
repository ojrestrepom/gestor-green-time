import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { articles, explanation, isTopic, searchHelp, topics } from "@/content/help";
import { groups } from "@/constants/catalogs";

test("Los artículos tienen identidad propia, contenido y relaciones válidas", () => {
  const ids = new Set<string>();
  for (const topic of topics) {
    const article = articles[topic];
    assert.match(topic, /^[a-z]+(?:-[a-z]+)*$/);
    assert.match(article.id, /^GT-\d{3}$/);
    assert.ok(!ids.has(article.id));
    ids.add(article.id);
    assert.ok(article.summary && article.sources.length && article.keywords && article.title);
    assert.ok(Object.values(article.sections).every(text => text.trim()));
    for (const next of article.related) assert.ok(next !== topic && isTopic(next));
  }
  const reachable = new Set<string>(["start"]);
  for (const key of reachable) {
    assert.ok(isTopic(key));
    for (const next of articles[key].related) reachable.add(next);
  }
  assert.equal(reachable.size, topics.length);
  assert.ok(Object.keys(groups).every(isTopic));
  assert.equal(isTopic("constructor"), false);
  assert.equal(isTopic("__proto__"), false);
  assert.equal(explanation(["components", "Cantidad"]), articles.components.sections.Cantidad);
});

test("Las fuentes existen y el contenido no incluye rutas privadas, contactos ni conexiones", () => {
  const docs = ["DECISIONES", "REQUERIMIENTOS", "REGLAS_NEGOCIO"]
    .map(name => readFileSync("docs/" + name + ".md", "utf8")).join("\n");
  for (const article of Object.values(articles)) {
    for (const source of article.sources) assert.ok(docs.includes(source), source);
    assert.doesNotMatch(JSON.stringify(article), /@|:\/\/|[A-Z]:\\\\|\/api\/|DATABASE_URL|BEGIN PRIVATE KEY/i);
  }
});

test("La búsqueda pondera el título, admite acentos, alias y palabras dentro de los apartados", () => {
  assert.equal(searchHelp("COMPOSICION")[0], "composition");
  assert.ok(searchHelp("  BoM ").includes("composition"));
  assert.ok(searchHelp("lamina  tornillo").includes("extraction"));
  assert.ok(searchHelp("materiaLes fichas revisadas").includes("initial-load"));
  assert.deepEqual(searchHelp("  "), topics);
  assert.deepEqual(searchHelp("zzzzzzz"), []);
});

test("La ayuda de Inventarios orienta las consultas y decisiones operativas", () => {
  const queries = [
    ["bodega virtual","inventory-basics"], ["conteo progresivo","inventory-opening"],
    ["conteo físico","inventory-adjustments"], ["custodia externa","inventory-transfers"],
    ["pendiente de conteo","inventory-stock"], ["saldo en ubicación","inventory-history"],
    ["serie histórica","inventory-series"], ["promedio ponderado","inventory-valuation"],
    ["CSV Excel","inventory-exports"], ["permisos confirmación","inventory-controls"],
  ] as const;
  for (const [term,topic] of queries) assert.ok(searchHelp(term).includes(topic),term);
  assert.equal(explanation(["inventory-opening","Cantidad cero"]),articles["inventory-opening"].sections["Cantidad cero"]);
  assert.ok(articles["inventory-controls"].related.includes("roles"));
  assert.equal(new Set(topics.filter(topic=>topic.startsWith("inventory-")).map(topic=>articles[topic].group)).size,5);
});
