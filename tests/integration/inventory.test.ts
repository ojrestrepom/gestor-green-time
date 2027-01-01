import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { eq } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/node-postgres";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import { createAuthInstances, provisionUser } from "../../src/server/auth/auth.config";
import { syncPermissions } from "../../src/server/services/permission.service";
import { manageInventory } from "../../src/server/services/inventory.service";
import { AppError } from "../../src/server/errors/app-error";
import * as schema from "../../src/server/db/schema";

test("4.3.B · núcleo físico aislado", { timeout: 90000 }, async t => {
  const env = getTestAuthEnvironment();
  Object.assign(process.env,env);
  await withTestDatabase(a => withTestDatabase(async b => {
    const ns = "inv_test_" + randomUUID().replaceAll("-","");
    const db = drizzle(a,{ schema }), other = drizzle(b,{ schema });
    let stage = "esquema";
    const query = (s:string) => a.query(s);
    await query("create schema " + ns);
    try {
      for (const client of [a,b]) {
        await client.query("set search_path = " + ns);
        await client.query("set lock_timeout='6s'");
      }
      for (const m of readMigrationFiles({ migrationsFolder:"./drizzle" })) {
        for (const statement of m.sql) await query(statement.replace(/\bpublic\b/g,ns));
      }
      stage = "identidad";
      const admin = (await syncPermissions(db)).role.id;
      const login = { email: randomUUID()+"@example.invalid", password: randomUUID() };
      const { headers, actor } = await db.transaction(async tx => {
        const user = await provisionUser(tx,{ email:login.email, firstName:"Prueba", lastName:"Inventario" },login.password,env);
        await tx.update(schema.users).set({ isActive:true, mustChangePassword:false }).where(eq(schema.users.id,user.id));
        await tx.insert(schema.userRoles).values({ userId:user.id, roleId:admin });
        const cookies = (await createAuthInstances(tx,env).signIn(login)).getSetCookie().map(c=>c.split(";")[0]).join("; ");
        return { headers:new Headers({ cookie:cookies }), actor:user.id };
      });
      stage = "maestros";
      const [unit] = await db.insert(schema.unitsOfMeasure).values({ name:"Unidad",code:"U",symbol:"u",magnitude:"COUNT",allowsFractions:true }).returning();
      const [cat] = await db.insert(schema.productCategories).values({ code:"TEST",name:"TEST" }).returning();
      const [warehouse] = await db.insert(schema.warehouses).values({ code:"A",name:"A",kind:"PHYSICAL" }).returning();
      const [from,to] = await db.insert(schema.warehouseLocations).values(["A","B"].map(code=>({
        code,name:code,warehouseId:warehouse.id,
      }))).returning();
      const [money] = await db.insert(schema.currencies).values({ code:"COP",name:"Peso",symbol:"$",decimalPlaces:2,isBase:true }).returning();
      const [p,s,z] = await db.transaction(async tx=>{
        const refs = await tx.insert(schema.products).values(["A","B","C"].map(code=>({
          currentCode:code,name:code,categoryId:cat.id,baseUnitId:unit.id,createdBy:actor,updatedBy:actor,requiresSerialNumber:code==="B",
        }))).returning();
        await tx.insert(schema.productCodes).values(refs.map(r=>({ code:r.currentCode,productId:r.id,createdBy:actor })));
        return refs;
      });
      const run = (input:unknown, second=false) => manageInventory(second?other:db,headers,input);
      const line = (productId:string,quantity:string,units:unknown[]=[])=>({ productId,quantity,unitId:unit.id,units });
      const initial = (lines:unknown[])=>({ type:"INITIAL",locationId:from.id,countedOn:"2026-12-20",lines });
      const adjust = (lines:unknown[],out=false)=>({ type:out?"ADJUSTMENT_OUT":"ADJUSTMENT_IN",locationId:from.id,reason:"Prueba",lines });
      const transfer = (lines:unknown[])=>({ type:"TRANSFER",locationId:from.id,destinationId:to.id,lines });
      const save = async (draft:unknown) => {
        const doc = await run({ action:"create",draft });
        assert.ok("code" in doc);
        return doc;
      };
      type Doc = Awaited<ReturnType<typeof save>>;
      const command = (d:Doc,action="confirm")=>({ action,id:d.id,version:d.version });
      const confirm = (d:Doc,second=false)=>run(command(d),second);
      const one = async (left:Doc,right:Doc) => {
        const results = await Promise.allSettled([confirm(left),confirm(right,true)]);
        assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
        const failed = results.find(r=>r.status==="rejected");
        assert.equal(failed?.reason.code,"CONFLICT");
      };
      const state = async () => {
        const tables = ["inventory_documents","inventory_movements","inventory_balances","inventory_units",
          "inventory_serial_numbers","inventory_movement_units","inventory_initializations","audit_logs"];
        const snapshots = [];
        for (const table of tables) snapshots.push((await query("select to_jsonb(r) as value from "+table+" r order by 1")).rows);
        return snapshots;
      };
      const conflict = { code:"CONFLICT" };
      stage = "edición";
      const draft = initial([line(p.id,"10"),line(s.id,"1",[{serialNumber:" GT-01 "}])]);
      const first = await save(draft);
      assert.equal(first.code,"INI-00001");
      const edit = { ...command(first,"update"),draft:{ ...draft,notes:"revisado" } };
      const changed = await run(edit);
      assert.ok("code" in changed);
      await assert.rejects(run(edit),conflict);
      assert.equal(await db.$count(schema.inventoryBalances),0);
      assert.equal(await db.$count(schema.inventoryUnits),0);
      stage = "fallo posterior a movimientos";
      await query("create function fail_confirmation() returns trigger language plpgsql as $$ begin if new.action='inventory.confirmed' then raise exception 'TEST'; end if; return new; end $$");
      await query("create trigger fail_confirmation before insert on audit_logs for each row execute function fail_confirmation()");
      const before = await state();
      await assert.rejects(confirm(changed),e=>(e as {cause?:{code:string}}).cause?.code==="P0001");
      assert.deepEqual(await state(),before);
      await query("drop trigger fail_confirmation on audit_logs");
      stage = "confirmación concurrente";
      const pair = await Promise.all([confirm(changed),confirm(changed,true)]);
      assert.deepEqual(pair[0],pair[1]);
      assert.equal(await db.$count(schema.inventoryMovements),2);
      assert.equal(await db.$count(schema.inventoryUnits),1);
      await assert.rejects(save(initial([line(p.id,"2")])),conflict);
      await assert.rejects(save(adjust([line(s.id,"1",[{serialNumber:"gt-01"}])])),conflict);
      stage = "inicializaciones concurrentes en cero";
      const zero = initial([line(z.id,"0")]);
      await one(await save(zero),await save(zero));
      assert.equal(await db.$count(schema.inventoryInitializations),3);
      assert.equal(await db.$count(schema.inventoryMovements),2);
      stage = "conteo y salidas concurrentes";
      const count = await save(adjust([{productId:p.id,unitId:unit.id,count:{ counted:"11",reviewedBalance:"10",reviewedVersion:1 }}]));
      await confirm(await save(adjust([line(p.id,"0.25")])));
      await confirm(await save(adjust([line(p.id,"0.25")],true)));
      await assert.rejects(confirm(count),conflict);
      await one(await save(adjust([line(p.id,"7")],true)),await save(adjust([line(p.id,"6")],true)));
      await confirm(await save(transfer([line(p.id,"2")])));
      assert.ok(["3","4"].includes((await query("select trim_scale(sum(quantity))::text as q from inventory_balances where product_id='"+p.id+"'")).rows[0].q));
      const snapshot = await run({action:"balance",productId:p.id,locationId:from.id});
      assert.ok("quantity" in snapshot);
      const counted = await save(adjust([{productId:p.id,unitId:unit.id,count:{ counted:"5",reviewedBalance:snapshot.quantity,
        reviewedVersion:snapshot.version }}]));
      await confirm(counted);
      assert.equal((await query("select trim_scale(quantity)::text as q from inventory_balances where location_id='"+from.id+"'")).rows
        .some(row=>row.q==="5"),true);
      const compensation = await save({...adjust([line(p.id,"1")],true),correctsId:counted.id});
      await confirm(compensation);
      await assert.rejects(run(command(compensation,"discard")),conflict);
      await assert.rejects(save({...initial([line(p.id,"1")]),locationId:to.id}),conflict);
      stage = "series";
      const [machine] = await db.select().from(schema.inventoryUnits);
      const selected = line(s.id,"1",[{ unitId:machine.id }]);
      await one(await save(transfer([selected])),await save(transfer([selected])));
      await confirm(await save({ ...adjust([selected],true),locationId:to.id }));
      await confirm(await save(adjust([selected])));
      assert.equal(await db.$count(schema.inventoryUnits),1);
      const [back] = await db.select().from(schema.inventoryUnits);
      assert.equal(back.locationId,from.id);
      const n = await db.$count(schema.inventoryMovements);
      await run({ action:"correct",unitId:machine.id,productId:s.id,version:back.version,serialNumber:"GT-02",reason:"Digitación" });
      assert.equal(await db.$count(schema.inventoryMovements),n);
      assert.equal(await db.$count(schema.inventorySerialNumbers),2);
      await assert.rejects(save(adjust([line(s.id,"1",[{serialNumber:"GT-01"}])])),conflict);
      stage = "configuración concurrente";
      const blocked = await save(adjust([line(z.id,"2")]));
      await query("begin");
      try {
        await a.query("update products set is_active=false where id=$1",[z.id]);
        const pending = assert.rejects(confirm(blocked,true),conflict);
        const pid = (await query("select pg_backend_pid() as id")).rows[0].id;
        let waiting = false;
        for (let attempt=0; attempt<200 && !waiting; attempt++) {
          waiting = (await a.query("select exists(select from pg_stat_activity where $1=any(pg_blocking_pids(pid))) as ok",[pid])).rows[0].ok;
          if (!waiting) await new Promise(resolve=>setTimeout(resolve,10));
        }
        await query("commit");
        await pending;
        assert.ok(waiting);
      } finally {
        await query("rollback");
      }
      await a.query("update products set is_active=true where id=$1",[z.id]);
      stage = "permisos efectivos";
      const [role] = await db.insert(schema.roles).values({ name:"Inv",code:"INV",isSystem:false,isActive:true }).returning();
      await db.update(schema.userRoles).set({roleId:role.id}).where(eq(schema.userRoles.userId,actor));
      const grant = async (...codes:string[])=>{
        await db.delete(schema.rolePermissions).where(eq(schema.rolePermissions.roleId,role.id));
        await db.insert(schema.rolePermissions).values(codes.map(permissionCode=>({roleId:role.id,permissionCode})));
      };
      const denied = { code:"FORBIDDEN" };
      await assert.rejects(run({action:"read",id:blocked.id}),denied);
      await grant("inventory.read","inventory.manage-adjustments");
      const physical = adjust([line(p.id,"1")]);
      const disposable = await save(physical);
      await run(command(disposable,"discard"));
      assert.equal(await db.$count(schema.auditLogs,eq(schema.auditLogs.action,"inventory.discarded")),1);
      const protectedDoc = await save(physical);
      await assert.rejects(confirm(protectedDoc),denied);
      const [protectedLine] = await db.select().from(schema.inventoryLines).where(eq(schema.inventoryLines.documentId,protectedDoc.id));
      await db.insert(schema.inventoryEntryCosts).values({lineId:protectedLine.id,currencyId:money.id,unitCost:"912345.12",quality:"ESTIMATED"});
      await assert.rejects(run(command(protectedDoc,"discard")),conflict);
      await assert.rejects(run({...command(protectedDoc,"update"),draft:adjust([line(z.id,"1")])}),conflict);
      const revised = await run({...command(protectedDoc,"update"),draft:adjust([line(p.id,"2")])});
      assert.ok("code" in revised);
      assert.equal((await db.select().from(schema.inventoryEntryCosts))[0].unitCost,"912345.12");
      const response = await run({action:"read",id:revised.id});
      assert.doesNotMatch(JSON.stringify(response),/912345|ESTIMATED|cost|quality/i);
      await grant("inventory.read","inventory.confirm-adjustments");
      await assert.rejects(save(physical),denied);
      await confirm(revised);
      await grant("inventory.read");
      await assert.rejects(confirm(revised),denied);
      stage = "conciliación";
      const mismatch = await query(`select 1 from inventory_balances b full join
        (select product_id,location_id,sum(quantity) as total from inventory_movements group by 1,2) m
        using(product_id,location_id) where b.quantity is distinct from m.total`);
      assert.equal(mismatch.rows.length,0);
      assert.equal((await query(`select 1 from inventory_balances b join products p on p.id=b.product_id
        where p.requires_serial_number and b.quantity<>(select count(*) from inventory_units u
          where u.product_id=b.product_id and u.location_id=b.location_id)`)).rows.length,0);
      assert.equal(await db.$count(schema.inventoryMovementUnits),5);
    } catch (error) {
      const e = error as Error & { code?:string; cause?:{code:string} };
      t.diagnostic([stage,e.name,e.code,e.cause?.code,error instanceof AppError ? error.message : "",
        e.stack?.split("\n").find(l=>l.includes("inventory.test.ts"))].join(" "));
      throw error;
    } finally {
      await b.query("reset search_path");
      await query("reset search_path");
      // Solo el esquema recién creado con nombre aleatorio, nunca el esquema de TEST.
      assert.match(ns,/^inv_test_[a-f0-9]{32}$/);
      await query("drop schema "+ns+" cascade");
      assert.equal((await a.query("select to_regnamespace($1) as ns",[ns])).rows[0].ns,null);
    }
  }));
});
