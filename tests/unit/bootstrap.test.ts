import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import test from "node:test";
import { runBootstrapTerminal } from "../../scripts/lib/bootstrap-terminal";
import { bootstrapAdminSchema } from "../../src/validators/bootstrap.validation";

const password = " Ａ😀!" + "x".repeat(15) + " ";
const profile = { firstName: " Ana ", lastName: " Díaz ", email: " ANA@EXAMPLE.INVALID ", password };

test("bootstrap normaliza el perfil y conserva la clave definitiva", () => {
  const parsed = bootstrapAdminSchema.parse(profile);
  assert.deepEqual(parsed, { firstName: "Ana", lastName: "Díaz", email: "ana@example.invalid", password });
  assert.equal(bootstrapAdminSchema.parse({ ...profile, phone: " 012 ", jobTitle: " TI " }).phone, "012");
  for (const key of Object.keys(profile)) {
    assert.ok(!bootstrapAdminSchema.safeParse({ ...profile, [key]: undefined }).success);
  }
});

test("bootstrap rechaza atributos externos y aplica los límites Unicode", () => {
  for (const field of ["userId", "id", "actorId", "roleIds", "permissions", "isActive", "mustChangePassword",
    "temporaryPasswordExpiresAt", "createdAt", "updatedBy", "confirmPassword", "emailVerified", "extra"]) {
    assert.ok(!bootstrapAdminSchema.safeParse({ ...profile, [field]: true }).success);
  }
  for (const n of [14, 15, 128, 129]) {
    assert.equal(bootstrapAdminSchema.safeParse({ ...profile, password: "😀".repeat(n) }).success,
      n === 15 || n === 128);
  }
});

const answers = ["Ana", "Díaz", "ana@example.invalid", "", "", password + "😀\b", password, "INICIALIZAR"];

async function simulate(lines: string[], args: string[] = [], tty = true, failure = false, target: "DEV" | "PROD" = "DEV") {
  const stream = Object.assign(new PassThrough(), {
    isTTY: tty, isRaw: false,
    setRawMode(value: boolean) { this.isRaw = value; return this; },
  });
  stream.pause();
  let output = "";
  let writes = 0;
  let checks = 0;
  let index = 0;
  const terminal = {
    isTTY: true,
    write(text: string) {
      output += text;
      if (text.endsWith(": ")) setImmediate(() => {
        if (index === lines.length) stream.end();
        else stream.write(lines[index++] + "\r");
      });
      return true;
    },
  };
  const status = await runBootstrapTerminal(args, stream as unknown as NodeJS.ReadStream,
    terminal as NodeJS.WriteStream, async () => { checks++; }, async data => {
      writes++;
      assert.ok(!stream.isRaw && data.password === password);
      if (failure) throw new Error(password);
      return { userId: "test", roleId: "role", firstName: data.firstName, lastName: data.lastName, email: data.email };
    }, target);
  assert.ok(!stream.isRaw && stream.listenerCount("data") === 0);
  assert.ok(!output.includes(password) && !output.includes("😀") && !output.includes("Ａ"));
  return { status, writes, checks, output };
}

test("terminal simulada oculta ambas claves, admite retroceso Unicode y restaura el modo", async () => {
  const result = await simulate(answers);
  assert.ok(result.status === 0 && result.writes === 1 && result.output.includes("SYSTEM_ADMIN"));
});

test("PROD comprueba antes de solicitar datos y omite el perfil en la confirmación", async () => {
  const result = await simulate(answers, [], true, false, "PROD");
  assert.equal(result.status, 0);
  assert.equal(result.checks, 1);
  assert.equal(result.writes, 1);
  assert.ok(result.output.indexOf("PROD verificado") < result.output.indexOf("Nombres:"));
  assert.ok(result.output.includes("PROD verificado"));
  assert.ok(result.output.endsWith("Inicialización satisfactoria.\n"));
});

test("terminal simulada rechaza argumentos y redirección antes de conectar", async () => {
  for (const result of [await simulate([], [password]), await simulate([], [], false)]) {
    assert.ok(result.status === 1 && !result.checks && !result.writes);
  }
});

test("terminal simulada exige igualdad literal y confirmación explícita", async () => {
  for (const value of [password.trim(), password.normalize("NFKC")]) {
    const result = await simulate([...answers.slice(0, 6), value, "INICIALIZAR"]);
    assert.ok(result.status === 1 && !result.writes);
  }
  const result = await simulate([...answers.slice(0, 7), "inicializar"]);
  assert.ok(result.status === 130 && !result.writes);
});

test("terminal simulada restaura tras interrupción, cierre y error sin revelar secretos", async () => {
  const cancel = await simulate([...answers.slice(0, 5), "\u0003"]);
  assert.ok(cancel.status === 130 && !cancel.writes);
  const end = await simulate(answers.slice(0, 6));
  assert.ok(end.status === 1 && !end.writes);
  const failure = await simulate(answers, [], true, true);
  assert.ok(failure.status === 1 && failure.writes === 1 && failure.output.includes("estado persistido"));
});
