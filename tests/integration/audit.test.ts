import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { AUDIT_ACTIONS as A, AUDIT_ENTITY_TYPES as E } from "../../src/constants/audit.constants";
import * as schema from "../../src/server/db/schema";
import * as audit from "../../src/server/services/audit.service";
import { selectAuditValues, type AuditInput } from "../../src/validators/audit.validation";
import { uuidSchema } from "../../src/validators/common.validation";
import { withTestDatabase } from "../../scripts/lib/test-db";

const { auditLogs, users } = schema;
const { recordAudit } = audit;
const validationFailure = { name: "TypeError", message: "Registro de auditoría inválido." };

test("la interfaz ordinaria solo permite registrar evidencia", () => {
  assert.deepEqual(Object.keys(audit), ["recordAudit"]);
});

test("auditoría transaccional con dos conexiones verificadas", async t => {
  await withTestDatabase(async writer => withTestDatabase(async reader => {
    const db = drizzle(writer, { schema });
    const observer = drizzle(reader, { schema });
    const id = randomUUID();
    const email = id + "@example.invalid";
    const owned = and(eq(users.id, id), eq(users.email, email));
    const ids: string[] = [];
    const events = () => observer.select().from(auditLogs).where(eq(auditLogs.entityId, id));
    const identity = { actorId: id, entityType: E.USER, entityId: id };
    const change = {
      ...identity, action: A.USERS_UPDATED,
      previousValues: { jobTitle: "Auxiliar" }, newValues: { jobTitle: "Supervisor" },
    };
    const persisted = async () => {
      const [user] = await observer.select().from(users).where(owned);
      assert.equal(user.jobTitle, "Auxiliar");
      assert.equal(user.isActive, false);
      assert.equal((await events()).length, 2);
    };
    async function scenario(label: string, run: () => Promise<void>) {
      let passed = false;
      await t.test(label, async () => {
        try {
          await run();
          passed = true;
        } catch {
          throw new Error("Falló la comprobación de " + label);
        }
      });
      if (!passed) throw new Error(label);
    }

    try {
      await scenario("COMMIT conjunto, JSONB y dos acciones visibles desde otra conexión", async () => {
        await db.transaction(async tx => {
          const profile = { firstName: "Prueba", lastName: "Temporal", isActive: false };
          await tx.insert(users).values({ ...profile, id, email, name: "Prueba Temporal" });
          const created = await recordAudit(tx, {
            ...identity, action: A.USERS_CREATED, previousValues: null, newValues: profile,
          });
          assert.ok(created.recorded);
          ids.push(created.id);
          const [updated] = await tx.update(users).set({ jobTitle: "Auxiliar" }).where(owned).returning();
          const values = selectAuditValues(A.USERS_UPDATED, { jobTitle: null },
            { jobTitle: updated.jobTitle, accounts: [{ token: "synthetic" }] });
          assert.ok(values);
          const modified = await recordAudit(tx, { ...identity, action: A.USERS_UPDATED, ...values });
          assert.ok(modified.recorded);
          ids.push(modified.id);
          assert.equal(await observer.$count(users, owned), 0);
          assert.equal((await events()).length, 0);
        });
        await persisted();
        const rows = await events();
        for (const row of rows) {
          uuidSchema.parse(row.id);
          assert.ok(ids.includes(row.id));
          assert.ok(Number.isFinite(row.createdAt.getTime()));
          assert.equal(row.actorId, id);
          assert.equal(row.entityType, E.USER);
          assert.equal(row.entityId, id);
        }
        const created = rows.find(r => r.action === A.USERS_CREATED)!;
        assert.equal(created.previousValues, null);
        assert.deepEqual(created.newValues, { firstName: "Prueba", lastName: "Temporal", isActive: false });
        const modified = rows.find(r => r.action === A.USERS_UPDATED)!;
        assert.deepEqual(modified.previousValues, { jobTitle: null });
        assert.deepEqual(modified.newValues, { jobTitle: "Auxiliar" });
      });

      await scenario("rechazo de conexión ordinaria y omisión explícita sin cambios", async () => {
        // @ts-expect-error La firma exige una transacción incluso si la conexión es válida.
        await assert.rejects(recordAudit(db, change), TypeError);
        await db.transaction(async tx => {
          const result = await recordAudit(tx, { ...change, newValues: change.previousValues });
          assert.deepEqual(result, { recorded: false });
        });
        await persisted();
      });

      await scenario("fallo de validación revierte la modificación", async () => {
        for (const extra of [
          { createdAt: new Date() }, { id: randomUUID() },
          { newValues: { jobTitle: "Supervisor", session: { token: "synthetic" } } },
          { newValues: { jobTitle: [{ secret: "synthetic" }] } },
        ]) {
          await assert.rejects(db.transaction(async tx => {
            await tx.update(users).set({ jobTitle: "Supervisor" }).where(owned);
            await recordAudit(tx, { ...change, ...extra } as AuditInput);
          }), validationFailure);
          await persisted();
        }
      });

      await scenario("la FK de actor inexistente revierte el cambio", async () => {
        await assert.rejects(db.transaction(async tx => {
          await tx.update(users).set({ jobTitle: "Supervisor" }).where(owned);
          await recordAudit(tx, { ...change, actorId: randomUUID() });
        }), error => error instanceof Error && (error.cause as { code?: string })?.code === "23503");
        await persisted();
      });

      await scenario("fallo empresarial revierte el cambio y ambas evidencias", async () => {
        const failure = new Error("Fallo controlado");
        await assert.rejects(db.transaction(async tx => {
          await tx.update(users).set({ jobTitle: "Supervisor", isActive: true }).where(owned);
          const changed = await recordAudit(tx, change);
          assert.ok(changed.recorded);
          ids.push(changed.id);
          const activated = await recordAudit(tx, {
            ...identity, action: A.USERS_ACTIVATED,
            previousValues: { isActive: false }, newValues: { isActive: true },
          });
          assert.ok(activated.recorded);
          ids.push(activated.id);
          assert.equal(await tx.$count(auditLogs, eq(auditLogs.entityId, id)), 4);
          throw failure;
        }), error => error === failure);
        await persisted();
      });
    } finally {
      // Solo TEST. La clave foránea del actor exige retirar primero la evidencia propia.
      // Recuperar también IDs si la prueba falló antes de recibir el resultado del INSERT.
      const remaining = await events();
      ids.push(...remaining.map(row => row.id));
      await observer.transaction(async tx => {
        if (ids.length) {
          await tx.delete(auditLogs).where(and(inArray(auditLogs.id, [...new Set(ids)]),
            eq(auditLogs.actorId, id), eq(auditLogs.entityId, id)));
        }
        await tx.delete(users).where(owned);
      });
      assert.equal(await observer.$count(users, owned), 0);
      assert.equal((await events()).length, 0);
    }
  }));
});
