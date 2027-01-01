import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { grants } from "../../src/server/deployment";
import { verifySchema } from "../../src/server/services/bootstrap.service";
import { randomUUID } from "node:crypto";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/node-postgres";
import { withTestDatabase } from "../../scripts/lib/test-db";
import { permissionCatalog, SYSTEM_ADMIN } from "../../src/constants/permissions";
import * as schema from "../../src/server/db/schema";
import { syncPermissions } from "../../src/server/services/permission.service";

const migrations = readMigrationFiles({ migrationsFolder: "./drizzle" });

test("4.3.A · esquema instalado y huellas en TEST", () =>
  withTestDatabase(async client => verifySchema(drizzle(client, { schema }))));

for (const upgrade of [true, false]) {
  test(upgrade ? "4.3.A · actualización desde fase 03" : "4.3.A · instalación limpia", async t => {
    await withTestDatabase(async client => {
      const ns = "inv_test_" + randomUUID().replaceAll("-", "");
      let stage = "historial";
      const query = (statement: string) => client.query(statement);
      const end = new Error("rollback");
      try {
        await drizzle(client, { schema }).transaction(async db => {
          const history = (await query("select hash, created_at from drizzle.__drizzle_migrations order by id")).rows;
          assert.ok(history.length >= 5 && history.length <= migrations.length);
          history.forEach((r,i) => {
            assert.equal(r.hash,migrations[i].hash);
            assert.equal(Number(r.created_at),migrations[i].folderMillis);
          });
          stage = "esquema aislado";
          await query("create schema " + ns);
          await query("set local search_path = " + ns);
          const apply = async (index: number) => {
            stage = "migración " + index;
            for (const statement of migrations[index].sql) {
              stage = "SQL " + index + " paso " + migrations[index].sql.indexOf(statement);
              await query(statement.replace(/\bpublic\b/g, ns));
            }
          };
          for (let i = 0; i < (upgrade ? 5 : 6); i++) await apply(i);
          stage = "datos sintéticos";
          const { users, products, productCodes, productCategories, unitsOfMeasure, permissions, roles, rolePermissions } = schema;
          const [user] = await db.insert(users).values({ name: "Inv Test", firstName: "Inv", lastName: "Test",
            email: "inv43@example.test" }).returning();
          const [category] = await db.insert(productCategories).values({ code: "INV", name: "INV" }).returning();
          const [unit] = await db.insert(unitsOfMeasure).values({ code: "U", name: "Unidad", symbol: "u",
            magnitude: "COUNT", allowsFractions: false }).returning();
          const [p, other] = await db.insert(products).values(["INV-A","INV-B"].map(currentCode => ({
            currentCode, name: "Prueba", categoryId: category.id, baseUnitId: unit.id, createdBy: user.id, updatedBy: user.id,
            requiresSerialNumber: true, minimumStock: "3",
          }))).returning();
          await db.insert(productCodes).values([p,other].map(r => ({ productId: r.id, code: r.currentCode, createdBy: user.id })));
          await query("set constraints all immediate");
          await query("insert into warehouses(code,name,kind) values ('INV','Taller','PHYSICAL')");
          await query("insert into warehouse_locations(code,name,warehouse_id) select 'GENERAL','General',id from warehouses");
          await query("insert into currencies(code,name,symbol,decimal_places,is_base) values ('COP','Peso','$',2,true)");
          if (upgrade) {
            const old = permissionCatalog.filter(p => p.module !== "inventory");
            assert.equal(old.length, 26);
            await db.insert(permissions).values(old);
            const [admin, custom] = await db.insert(roles).values([SYSTEM_ADMIN,
              { code: "INV_TEST", name: "Inv", isActive: true, isSystem: false }]).returning();
            await db.insert(rolePermissions).values([...old.map(p => ({ roleId: admin.id, permissionCode: p.code })),
              { roleId: custom.id, permissionCode: old[0].code }]);
            await apply(5);
          }
          stage = "conservación y permisos";
          assert.deepEqual((await db.select().from(products)).find(r => r.id === p.id),p);
          assert.equal((await db.select().from(schema.warehouses))[0].description, null);
          assert.equal((await db.select().from(schema.warehouseLocations))[0].name,"General");
          // Transacción anidada de Drizzle dentro de la prueba, sin COMMIT del cliente.
          const result = await syncPermissions(db);
          assert.equal(result.inserted, upgrade ? 10 : 36);
          assert.equal(await db.$count(permissions),36);
          const assignments = await db.select().from(rolePermissions);
          assert.equal(assignments.filter(r => r.roleId === result.role.id).length,36);
          assert.deepEqual(assignments.filter(r => r.roleId !== result.role.id).map(r => r.permissionCode),
            upgrade ? ["users.read"] : []);
          if (!upgrade) {
            stage = "privilegios en esquema desechable";
            // Solo objetos recién creados. Se excluyen los REVOKE de los esquemas operativos.
            await query("revoke all on all tables in schema " + ns + " from current_user");
            await query("revoke all on all sequences in schema " + ns + " from current_user");
            const sql = readFileSync("deploy/grants.sql","utf8");
            for (const [grant] of sql.matchAll(/^GRANT (?:SELECT|USAGE ON SEQUENCE)[^;]+;/gm)) {
              await query(grant.replace("green_time_prod_app", "current_user"));
            }
            for (const [table, expected] of Object.entries(grants)) {
              const rights = await client.query("select has_table_privilege($1, p) as ok from unnest($2::text[]) p",
                [ns+"."+table, ["SELECT","INSERT","UPDATE","DELETE","TRUNCATE","REFERENCES","TRIGGER","MAINTAIN"]]);
              assert.equal(rights.rows.map((r,i) => r.ok ? "siud!!!!"[i] : "").join(""),expected);
            }
            for (const seq of ["product_code_seq","inventory_ini_seq","inventory_aju_seq","inventory_tra_seq"]) {
              const check = await client.query("select has_sequence_privilege($1,'USAGE') and not has_sequence_privilege($1,'SELECT,UPDATE') as ok",[ns+"."+seq]);
              assert.equal(check.rows[0].ok,true);
            }
            throw end;
          }
          stage = "documentos";
          const reject = async (statement: string, code = "23514") => {
            await query("savepoint invalid");
            await assert.rejects(query(statement), { code });
            await query("rollback to invalid");
          };
          const wh = (await db.select().from(schema.warehouses))[0];
          const loc = (await db.select().from(schema.warehouseLocations))[0];
          const [doc] = await db.insert(schema.inventoryDocuments).values({
            locationId: loc.id, type: "INITIAL", createdBy: user.id, countedOn: "2026-12-01",
          }).returning();
          assert.equal(doc.code,"INI-00001");
          const [line] = await db.insert(schema.inventoryLines).values({
            documentId: doc.id, productId: p.id, unitId: unit.id, quantity: "0",
          }).returning();
          await reject("update inventory_lines set quantity = 0.0000001");
          await reject("update inventory_lines set quantity = 1.5");
          const insertInitial = "insert into inventory_initializations(line_id,product_id,location_id) select l.id,l.product_id,d.location_id from inventory_lines l join inventory_documents d on d.id=l.document_id";
          await query(insertInitial);
          await reject(insertInitial, "23505");
          await reject("insert into inventory_movements(line_id,product_id,location_id,quantity,balance_after) select line_id,product_id,location_id,0,0 from inventory_initializations");
          await reject("update inventory_initializations set line_id=line_id");
          await query("update inventory_documents set status='CONFIRMED', confirmed_at=now(), confirmed_by=created_by");
          for (const change of ["delete from inventory_documents","update inventory_documents set status='DRAFT'",
            "delete from inventory_lines","update inventory_lines set quantity=1",
            "update products set requires_serial_number=false where id='"+p.id+"'",
            "update products set requires_serial_number=false, tracks_inventory=false where id='"+p.id+"'",
            "update units_of_measure set allows_fractions=true","update currencies set is_base=false",
            "update warehouses set kind='VIRTUAL'","update warehouse_locations set warehouse_id=gen_random_uuid()"]) {
            stage = change.split(" ").slice(0,2).join(" ");
            await reject(change);
          }
          stage = "historial sin saldo y saldo positivo";
          await query("update warehouses set is_active=false, description='Prueba'");
          await query("update warehouses set is_active=true");
          await query("update warehouse_locations set description='Prueba'");
          assert.equal((await db.select().from(schema.warehouses))[0].id, wh.id);
          await db.insert(schema.inventoryBalances).values({ productId:p.id, locationId:loc.id, quantity:"1" });
          for (const table of ["warehouses","warehouse_locations","products"]) {
            await reject("update "+table+" set is_active=false");
          }
          stage = "movimiento de entrada";
          const [adjust] = await db.insert(schema.inventoryDocuments).values({
            locationId: loc.id, type: "ADJUSTMENT_IN", createdBy: user.id, reason: "INV prueba",
          }).returning();
          assert.equal(adjust.code,"AJU-00001");
          const [added] = await db.insert(schema.inventoryLines).values({
            documentId: adjust.id, productId: p.id, unitId: unit.id, quantity: "1",
          }).returning();
          await db.insert(schema.inventoryMovements).values({
            lineId: added.id, productId:p.id, locationId:loc.id, quantity:"1", balanceAfter:"1",
          });
          await reject("delete from inventory_movements");
          await reject("update inventory_movements set quantity=2");
          stage = "series y claves compuestas";
          const [serial] = await db.insert(schema.inventoryUnits).values({
            productId:p.id, locationId:loc.id, status:"IN_STOCK",
          }).returning();
          await db.insert(schema.inventorySerialNumbers).values({
            unitId:serial.id, productId:p.id, serialNumber:"INV-A", createdBy:user.id,
          });
          await query("update inventory_serial_numbers set is_current=false");
          await reject("insert into inventory_serial_numbers(unit_id,product_id,serial_number,created_by) select unit_id,product_id,'inv-a',created_by from inventory_serial_numbers","23505");
          await reject("insert into inventory_serial_numbers(unit_id,product_id,serial_number,created_by) select unit_id,'"+other.id+"','INV-X',created_by from inventory_serial_numbers","23503");
          assert.equal((await db.select().from(schema.inventoryInitializations))[0].lineId,line.id);
          throw end;
        });
      } catch (error) {
        if (error !== end) {
          const cause = (error as Error).cause ?? error;
          const pg = cause as { table?: string; column?: string; position?: string; message?: string };
          t.diagnostic([pg.table,pg.column,pg.position,pg.message?.match(/syntax error at or near "[^"]+"/)?.[0]].join(" "));
          t.diagnostic(stage + " · " + ((cause as { code?: string }).code ?? "error"));
          throw error;
        }
      }
      assert.equal((await query("select to_regnamespace('"+ns+"') as ns")).rows[0].ns,null);
    });
  });
}
