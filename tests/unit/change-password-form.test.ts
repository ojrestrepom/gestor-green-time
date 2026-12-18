import assert from "node:assert/strict";
import test from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { ChangePasswordForm, validatePasswordChange } from "@/components/auth/ChangePasswordForm";
import { SessionStatus, type SessionState } from "@/components/auth/SessionStatus";
import { FormField } from "@/components/ui/FormField";
import { PasswordInput } from "@/components/ui/PasswordInput";

const noop = () => {};
const status = (state: SessionState) => render(h(SessionStatus, { state, onChangePassword: noop, onCheck: noop, onLogout: noop }));
const html = status({ status: "PASSWORD_CHANGE_REQUIRED" });
const inputs = html.match(/<input\b[^>]*>/g) ?? [];
const valid = " 😀".repeat(8) + " ";
const check = (next: string, confirm = next, current = "x") =>
  validatePasswordChange({ currentPassword: current, newPassword: next }, confirm);

test("Solo la sesión restringida presenta el cambio obligatorio", () => {
  assert.match(html, /Establece tu contraseña/);
  for (const state of [{ status: "checking" }, { status: "recovery", message: "Error" },
    { status: "AUTHENTICATED" }] as const) {
    assert.doesNotMatch(status(state), /<form|Establece tu contraseña/);
  }
  assert.match(status({ status: "AUTHENTICATED" }), /Abriendo el espacio de trabajo/);
});

test("Tres campos obligatorios con etiquetas, autocompletado y controles de visibilidad propios", () => {
  assert.equal(inputs.length, 3);
  const ids = inputs.map((input, i) => {
    const id = input.match(/ id="([^"]+)"/)?.[1];
    assert.ok(id);
    const label = ["Contraseña actual", "Nueva contraseña", "Confirmar nueva contraseña"][i];
    assert.ok(html.match(/<label\b[^>]*>[^<]*/g)?.[i].includes(`for="${id}"`) && html.includes(`>${label}`));
    assert.match(input, / required=""/);
    assert.match(input, /type="password"/);
    assert.match(input, i ? /autocomplete="new-password"/i : /autocomplete="current-password"/i);
    assert.doesNotMatch(input, / (maxlength|readonly|disabled)=/i);
    assert.ok(html.slice(html.indexOf(input)).split("</button>")[0].includes('aria-label="Mostrar contraseña"'));
    return id;
  });
  assert.equal(new Set(ids).size, 3);
  const help = inputs[1].match(/aria-describedby="([^"]+)"/)?.[1];
  assert.ok(html.includes(`id="${help}"`) && html.includes("15 y 128"));
});

test("Envío intencional sin navegación nativa ni confirmación serializable, con cierre independiente", () => {
  assert.match(html, /<form[^>]*method="dialog"/);
  assert.doesNotMatch(html, / action=|formaction|\/api\/|aún no está habilitado/);
  assert.doesNotMatch(inputs[2], / name=/);
  assert.doesNotMatch(html, / disabled=""/);
  assert.match(html, /<button[^>]*type="submit"[^>]*>Cambiar contraseña<\/button>/);
  assert.match(html, /<\/form><button[^>]*type="button"[^>]*>Cerrar sesión/);
  assert.doesNotMatch(html.split("</form>")[1], / disabled=/);
});

test("El cierre y la operación aislada bloquean los ocho controles", () => {
  const closing = status({ status: "PASSWORD_CHANGE_REQUIRED", closing: true });
  const processing = render(h(ChangePasswordForm, { onChangePassword: noop, onLogout: noop, processing: true }));
  for (const page of [closing, processing]) {
    assert.equal(page.match(/<(?:input|button)\b[^>]* disabled=""/g)?.length, 8);
    assert.match(page, /aria-busy="true"/);
  }
  assert.match(closing, /Cerrando sesión/);
  assert.match(processing, /Cambiando contraseña/);
});

test("La validación exige los tres valores y respeta el límite de la credencial actual", () => {
  assert.deepEqual(Object.keys(check("", "", "")).sort(), ["confirmation", "currentPassword", "newPassword"]);
  assert.deepEqual(check(valid, valid, "😀".repeat(128)), {});
  assert.ok(check(valid, valid, "😀".repeat(128) + "x").currentPassword);
});

test("La nueva contraseña se mide en puntos de código, sin composición obligatoria", () => {
  for (const n of [14, 15, 128, 129]) {
    assert.equal(!check("😀".repeat(n)).newPassword, n === 15 || n === 128);
  }
  assert.deepEqual(check(" ".repeat(15)), {});
});

test("Comparación literal sin recortes ni normalización y sin devolver secretos", () => {
  assert.deepEqual(check(valid, valid, valid.trim()), {});
  assert.ok(check(valid, valid.trim()).confirmation);
  assert.ok(check(valid + "é", valid + "e\u0301").confirmation);
  const errors = check(valid, valid, valid);
  assert.ok(errors.newPassword);
  assert.ok(!JSON.stringify(errors).includes(valid));
});

test("FormField vincula el error local al PasswordInput de confirmación", () => {
  const error = check(valid, "otra").confirmation;
  assert.ok(error);
  const field = render(h(FormField, { label: "Confirmar nueva contraseña", error, children: h(PasswordInput, {}) }));
  const id = field.match(/aria-describedby="([^"]+)"/)?.[1];
  assert.match(field, /aria-invalid="true"/);
  assert.ok(field.includes(`id="${id}"`) && field.includes(error));
});

test("La recuperación de cambio no atribuye éxito a la pérdida de sesión", () => {
  const recovery = status({ status: "recovery", change: true, message: "Consulta nuevamente." });
  assert.match(recovery, /No se pudo confirmar el cambio/);
  assert.match(recovery, /Volver a consultar/);
  assert.doesNotMatch(recovery, /<input|Contraseña actualizada/);
  const restricted = status({ status: "PASSWORD_CHANGE_REQUIRED", unconfirmed: true });
  assert.match(restricted, /No fue posible confirmar/);
  assert.doesNotMatch(restricted, / value=|type="text"/);
});
