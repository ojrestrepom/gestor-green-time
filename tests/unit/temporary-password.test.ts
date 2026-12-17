import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

test("temporales de 24 caracteres base64url aceptadas por la política vigente", () => {
  // Limitar react-server al generador protegido. Las demás pruebas usan next/navigation.
  const result = spawnSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "-e", `
    const { generateTemporaryPassword } = require("./src/server/auth/temporary-password.ts");
    const { passwordSchema } = require("./src/validators/common.validation.ts");
    const sample = new Set();
    for (let i = 0; i < 128; i++) {
      const value = generateTemporaryPassword();
      if (value.length !== 24 || !/^[A-Za-z0-9_-]{24}$/.test(value) ||
          !passwordSchema.safeParse(value).success || sample.has(value)) process.exit(1);
      sample.add(value);
    }
  `], { stdio: "ignore", timeout: 15000 });
  assert.equal(result.status, 0);
});
