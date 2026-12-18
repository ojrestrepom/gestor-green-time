import assert from "node:assert/strict";
import test from "node:test";
import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { Plus } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { PasswordInput } from "@/components/ui/PasswordInput";

function attribute(html: string, name: string) {
  return html.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
}

test("Button evita envíos por defecto y conserva propiedades nativas", () => {
  const html = render(h(Button, { name: "action", value: "add" }, "Agregar"));
  assert.equal(attribute(html, "type"), "button");
  assert.equal(attribute(html, "name"), "action");
  assert.equal(attribute(html, "value"), "add");
  assert.match(html, /bg-primary\b/);
  assert.match(html, /min-h-10\b/);
  assert.doesNotMatch(html, / disabled=/);
  assert.equal(attribute(render(h(Button, { type: "submit" })), "type"), "submit");
});

test("Button combina variantes y tamaños flexibles", () => {
  const variants = { primary: "bg-primary", secondary: "bg-surface", danger: "bg-danger", ghost: "bg-transparent" };
  const sizes = { sm: "min-h-8", md: "min-h-10", lg: "min-h-11" };
  for (const variant of Object.keys(variants) as (keyof typeof variants)[]) {
    for (const size of Object.keys(sizes) as (keyof typeof sizes)[]) {
      const classes = attribute(render(h(Button, { variant, size })), "class")?.split(" ");
      assert.ok(classes?.includes(variants[variant]));
      assert.ok(classes?.includes(sizes[size]));
    }
  }
});

test("Button deshabilitado conserva el icono decorativo sin anunciar procesamiento", () => {
  const html = render(h(Button, { disabled: true, icon: Plus }, "Agregar"));
  assert.match(html, / disabled=""/);
  assert.match(html, /<svg[^>]*aria-hidden="true"/);
  assert.doesNotMatch(html, /aria-busy="true"/);
});

test("Button ocupado sustituye el icono, bloquea y conserva una etiqueta", () => {
  const html = render(h(Button, { loading: true, disabled: false, icon: Plus, loadingText: "Guardando" }, "Guardar"));
  assert.match(html, / disabled=""/);
  assert.match(html, /aria-busy="true"/);
  assert.equal(html.match(/<svg/g)?.length, 1);
  assert.doesNotMatch(html, /lucide-plus/);
  assert.match(html, /Guardando/);
  assert.match(render(h(Button, { loading: true }, "Enviar")), /Enviar/);
});

test("Input conserva atributos nativos y valor no controlado", () => {
  const html = render(h(Input, {
    id: "code", name: "code", type: "search", defaultValue: "  A  ",
    required: true, placeholder: "Buscar", autoComplete: "off",
  }));
  for (const [key, value] of Object.entries({
    id: "code", name: "code", type: "search", value: "  A  ",
    required: "", placeholder: "Buscar", autoComplete: "off",
  })) assert.equal(attribute(html, key), value);
});

test("Input preserva valor controlado, solo lectura y accesibilidad", () => {
  const html = render(h(Input, {
    value: "A", readOnly: true, "aria-invalid": true, "aria-describedby": "note",
  }));
  assert.match(html, /readOnly=""/i);
  assert.equal(attribute(html, "value"), "A");
  assert.equal(attribute(html, "aria-describedby"), "note");
  assert.equal(attribute(html, "aria-invalid"), "true");
  assert.match(html, /border-danger/);
  assert.match(render(h(Input, { disabled: true })), / disabled=""/);
});

test("PasswordInput comienza oculto y permite ambos modos de autocompletado", () => {
  for (const autoComplete of ["current-password", "new-password"]) {
    const html = render(h(PasswordInput, { autoComplete, defaultValue: " A\u0301  " }));
    assert.match(html, /<input[^>]*type="password"/);
    assert.equal(attribute(html, "autoComplete"), autoComplete);
    assert.equal(attribute(html, "value"), " A\u0301  ");
    assert.match(html, /<button[^>]*type="button"/);
    assert.match(html, /aria-label="Mostrar contraseña"/);
    assert.match(html, /<svg[^>]*aria-hidden="true"/);
  }
});

test("PasswordInput deshabilita tanto el campo como su botón", () => {
  const html = render(h(PasswordInput, { disabled: true }));
  assert.match(html, /<input[^>]* disabled=""/);
  assert.match(html, /<button[^>]* disabled=""/);
});

function field(children: ReactElement<React.ComponentProps<typeof Input>>) {
  return h(FormField, { label: "Dato", description: "Ayuda", error: "Falta el dato", children });
}

test("FormField vincula ayuda, error y referencias anteriores con ambos controles", () => {
  for (const Control of [Input, PasswordInput]) {
    const html = render(field(h(Control, { id: "data", required: true, "aria-describedby": "one two" })));
    assert.equal(attribute(html, "for"), "data");
    assert.match(html, /<input[^>]* id="data"/);
    assert.match(html, /<input[^>]* required=""/);
    assert.match(html, /<input[^>]*aria-invalid="true"/);
    const ids = attribute(html, "aria-describedby")?.split(" ");
    assert.ok(ids && ids.length === 4);
    assert.deepEqual(ids.slice(0, 2), ["one", "two"]);
    assert.ok(html.includes(`id="${ids[2]}"`) && html.includes(`id="${ids[3]}"`));
    assert.match(html, /Ayuda/);
    assert.match(html, /Error: Falta el dato/);
  }
});

test("FormField genera identificadores únicos para varios campos", () => {
  const html = render(h("form", null, field(h(Input)), field(h(PasswordInput))));
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, 6);
  assert.equal(ids.length, 6);
  const labels = [...html.matchAll(/ for="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(labels, [ids[0], ids[3]]);
});

test("FormField sincroniza htmlFor y required sin crear descripciones vacías", () => {
  const html = render(h(FormField, { label: "Nombre", htmlFor: "name", required: true, children: h(Input) }));
  assert.match(html, /for="name"/);
  assert.match(html, /<input[^>]*id="name"/);
  assert.match(html, / required=""/);
  assert.doesNotMatch(html, /aria-invalid|aria-describedby/);
});

test("Alert estático diferencia las cuatro variantes sin anuncios intrusivos", () => {
  for (const [variant, label] of [["success", "Éxito"], ["error", "Error"], ["warning", "Advertencia"], ["info", "Información"]] as const) {
    const html = render(h(Alert, { variant, title: "Resultado" }, "Detalle"));
    assert.ok(html.includes(label));
    assert.match(html, /Resultado.*Detalle/);
    assert.match(html, /<svg[^>]*aria-hidden="true"/);
    assert.doesNotMatch(html, / role=|aria-live/);
  }
});

test("Alert admite actualizaciones informativas y errores urgentes explícitos", () => {
  assert.equal(attribute(render(h(Alert, { role: "status" }, "Listo")), "role"), "status");
  assert.equal(attribute(render(h(Alert, { role: "alert", variant: "error" }, "Error")), "role"), "alert");
});
