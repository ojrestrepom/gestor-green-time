import assert from "node:assert/strict";
import test from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import LoginPage, { metadata } from "@/app/(auth)/login/page";
import { LoginForm } from "@/components/auth/LoginForm";
import { BRANDING } from "@/constants/branding";

const page = render(h(LoginPage));
const props = { denied: false, onLogin: () => {} };
const form = render(h(LoginForm, props));
const inputs = form.match(/<input\b[^>]*>/g) ?? [];

test("Login compone la identidad institucional y un único título de página", () => {
  assert.equal(metadata.title, "Iniciar sesión");
  assert.equal(page.match(/<h1\b/g)?.length, 1);
  assert.match(page, /<h1[^>]*>Verificando sesión<\/h1>/);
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
  assert.doesNotMatch(form, /<a\b|recordar sesión|registrarse|crear cuenta/i);
});

test("Login asocia las etiquetas visibles a sus respectivos campos obligatorios", () => {
  const labels = ["Correo electrónico", "Contraseña"];
  const ids = inputs.map((input, i) => {
    const id = input.match(/ id="([^"]+)"/)?.[1];
    assert.ok(id);
    assert.match(input, / required=""/);
    assert.match(form, new RegExp(`<label[^>]*for="${id}"[^>]*>${labels[i]}`));
    return id;
  });
  assert.equal(new Set(ids).size, 2);
});

test("Antes de hidratar no hay credenciales ni formulario y después no se permite GET nativo", () => {
  assert.doesNotMatch(page, /<form|<input|<button/);
  assert.match(page, /Estamos comprobando tu estado de acceso/);
  assert.match(form, /<form[^>]*method="dialog"/);
  assert.match(form, /<button[^>]*type="submit"/);
  assert.doesNotMatch(form, / action=| disabled=|aún no está habilitado/);
});

test("El error general se anuncia y permite corregir los campos", () => {
  const html = render(h(LoginForm, { ...props, failure: { ok: false, uncertain: false, message: "Revisa los datos." } }));
  assert.match(html, /role="alert"/);
  assert.match(html, /Revisa los datos\./);
  assert.doesNotMatch(html, / disabled=""|aún no está habilitado/);
});

test("Durante el procesamiento se bloquean los dos campos y ambos botones", () => {
  const html = render(h(LoginForm, { ...props, processing: true }));
  assert.equal(html.match(/<(?:input|button)\b[^>]* disabled=""/g)?.length, 4);
  assert.match(html, /<button[^>]*aria-busy="true"/);
  assert.match(html, /Iniciando sesión/);
  assert.doesNotMatch(html, /aún no está habilitado/);
});
