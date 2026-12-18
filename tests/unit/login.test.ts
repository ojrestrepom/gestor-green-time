import assert from "node:assert/strict";
import test from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import LoginPage, { metadata } from "@/app/(auth)/login/page";
import { LoginForm } from "@/components/auth/LoginForm";
import { BRANDING } from "@/constants/branding";

const page = render(h(LoginPage));
const inputs = page.match(/<input\b[^>]*>/g) ?? [];

test("Login compone la identidad institucional y un único título de página", () => {
  assert.equal(metadata.title, "Iniciar sesión");
  assert.equal(page.match(/<h1\b/g)?.length, 1);
  assert.match(page, /<h1[^>]*>Iniciar sesión<\/h1>/);
  for (const text of [BRANDING.name, BRANDING.tagline, BRANDING.description]) {
    assert.ok(page.includes(text));
  }
  assert.ok(page.includes(`src="${BRANDING.logo}"`));
});

test("Login ofrece solo correo y contraseña, sin registro ni opciones de sesión", () => {
  assert.equal(inputs.length, 2);
  assert.match(inputs[0], /type="email"/);
  assert.match(inputs[0], /name="email"/);
  assert.match(inputs[0], /autocomplete="username"/i);
  assert.match(inputs[1], /name="password"/);
  assert.match(inputs[1], /type="password"/);
  assert.match(inputs[1], /autocomplete="current-password"/i);
  assert.doesNotMatch(inputs[1], /maxlength/i);
  assert.doesNotMatch(page, /<a\b|recordar sesión|registrarse|crear cuenta/i);
});

test("Login asocia las etiquetas visibles a sus respectivos campos obligatorios", () => {
  const labels = ["Correo electrónico", "Contraseña"];
  const ids = inputs.map((input, i) => {
    const id = input.match(/ id="([^"]+)"/)?.[1];
    assert.ok(id);
    assert.match(input, / required=""/);
    assert.match(page, new RegExp(`<label[^>]*for="${id}"[^>]*>${labels[i]}`));
    return id;
  });
  assert.equal(new Set(ids).size, 2);
});

test("La ruta pública impide el envío nativo y explica el bloqueo sin alerta", () => {
  assert.match(page, /<form[^>]*method="dialog"/);
  assert.doesNotMatch(page, / action=|role="alert"/);
  const submit = page.match(/<button[^>]*type="submit"[^>]*>/)?.[0];
  assert.ok(submit);
  assert.match(submit, / disabled=""/);
  const notice = submit.match(/aria-describedby="([^"]+)"/)?.[1];
  assert.ok(notice);
  assert.ok(page.includes(`id="${notice}"`));
  assert.match(page, /aún no está habilitado/);
});

test("El error general se anuncia y permite corregir los campos", () => {
  const html = render(h(LoginForm, { initialStatus: { error: "Revisa los datos." } }));
  assert.match(html, /role="alert"/);
  assert.match(html, /Revisa los datos\./);
  assert.doesNotMatch(html, / disabled=""|aún no está habilitado/);
});

test("Durante el procesamiento se bloquean los dos campos y ambos botones", () => {
  const html = render(h(LoginForm, { initialStatus: "processing" }));
  assert.equal(html.match(/<(?:input|button)\b[^>]* disabled=""/g)?.length, 4);
  assert.match(html, /<button[^>]*aria-busy="true"/);
  assert.match(html, /Iniciando sesión/);
  assert.doesNotMatch(html, /aún no está habilitado/);
});
