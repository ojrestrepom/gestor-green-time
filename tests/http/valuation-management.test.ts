import "./setup";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { and, eq, sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/node-postgres";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import { createAuthInstances, provisionUser } from "../../src/server/auth/auth.config";
import { syncPermissions } from "../../src/server/services/permission.service";
import { valuationRequest } from "../../src/server/api/valuation-management";
import { inventoryExport } from "../../src/server/api/inventory-export";
import { manageInventory } from "../../src/server/services/inventory.service";
import { valuationManagement } from "../../src/server/services/valuation-management.service";
import { readValuation, valuationQuery } from "../../src/server/services/inventory-valuation-query.service";
import * as schema from "../../src/server/db/schema";

test("Gestión HTTP de valoraciones confirmadas conserva las proyecciones físicas en TEST", {timeout:90000}, async t=>{
  const env = {...getTestAuthEnvironment(), BETTER_AUTH_URL:"https://127.0.0.1:44886"};
  Object.assign(process.env,env);
  await withTestDatabase(async a => {
    const ns = "inv_test_" + randomUUID().replaceAll("-","");
    const db = drizzle(a,{ schema });
    let stage = "esquema";
    const query = (s:string) => a.query(s);
    await query("create schema " + ns);
    try {
      for (const client of [a]) {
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


      const [unit] = await db.insert(schema.unitsOfMeasure).values({name:"Unidad",code:"U",symbol:"u",magnitude:"COUNT",allowsFractions:true}).returning();
      const [cat] = await db.insert(schema.productCategories).values({name:"TEST",code:"TEST"}).returning();
      const [warehouse] = await db.insert(schema.warehouses).values({name:"Taller",code:"F",kind:"PHYSICAL"}).returning();
      const [place] = await db.insert(schema.warehouseLocations).values({name:"General",code:"A",warehouseId:warehouse.id}).returning();
      await db.insert(schema.currencies).values({name:"Peso",code:"COP",symbol:"$",decimalPlaces:2,isBase:true});
      const [pending,reconcile,serialized] = await db.transaction(async tx=>{
        const items=await tx.insert(schema.products).values(["PEN","REC","SER"].map(code=>({
          currentCode:code,name:code,categoryId:cat.id,baseUnitId:unit.id,createdBy:actor,updatedBy:actor,requiresSerialNumber:code==="SER",
        }))).returning();
        await tx.insert(schema.productCodes).values(items.map(item=>({code:item.currentCode,productId:item.id,createdBy:actor})));
        return items;
      });
      const line = (productId:string,quantity:string)=>({productId,unitId:unit.id,quantity});
      const createAndConfirm=async(draft:object)=>{
        const saved=await manageInventory(db,headers,{action:"create",draft});
        assert.ok("version" in saved && "id" in saved);
        await manageInventory(db,headers,{action:"confirm",id:saved.id,version:saved.version});
      };
      await createAndConfirm({type:"INITIAL",locationId:place.id,countedOn:"2026-12-01",
        lines:[line(pending.id,"4"),line(reconcile.id,"5"),{...line(serialized.id,"1"),units:[{serialNumber:"VAL-SER"}]}]});
      await createAndConfirm({type:"ADJUSTMENT_OUT",locationId:place.id,reason:"Diferencia de conteo",lines:[line(reconcile.id,"2")]});
      const physical = async ()=> (await db.execute(sql`
        select (select jsonb_agg(to_jsonb(b) order by product_id,location_id) from inventory_balances b) as balances,
          (select jsonb_agg(to_jsonb(m) order by id) from inventory_movements m) as movements,
          (select jsonb_agg(to_jsonb(u) order by id) from inventory_units u) as units,
          (select jsonb_agg(to_jsonb(c) order by id) from inventory_movement_costs c) as costs,
          (select jsonb_agg(to_jsonb(s) order by id) from inventory_serial_numbers s) as series
      `)).rows[0];
      const before=await physical();
      const valueFor=async(productId:string)=>{
        const [row]=await db.select().from(schema.inventoryValuations).where(eq(schema.inventoryValuations.productId,productId));
        return row;
      };
      const options=async(id:string)=>valuationManagement(db,headers,id);
      const pendingValue=await valueFor(pending.id);
      const request=(path:string,body:object)=>new Request(env.BETTER_AUTH_URL+path,{
        method:"POST",headers:{cookie:headers.get("cookie")!,origin:env.BETTER_AUTH_URL,"Content-Type":"application/json"},body:JSON.stringify(body),
      });
      const call=async(operation:string,value:object,expected=200)=>{
        const response=await valuationRequest(db,request("/api/inventory/valuation",{operation,value}));
        const body=await response.json();
        if (response.status!==expected)t.diagnostic(JSON.stringify(body));
        assert.equal(response.status,expected);
        assert.equal(response.headers.get("cache-control"),"no-store");
        return body.data;
      };
      const input=(value:typeof pendingValue,type:string,unitCost:string)=>({
        action:"value",id:value.id,version:value.version,quantity:value.quantity,type,unitCost,quality:"DOCUMENTED",reason:"Soporte sintético revisado",
      });
      stage="permisos y elegibilidad";
      const [role]=await db.insert(schema.roles).values({name:"Valoración",code:"TEST",isSystem:false,isActive:true}).returning();
      await db.update(schema.userRoles).set({roleId:role.id}).where(eq(schema.userRoles.userId,actor));
      const grant=(code:string)=>db.insert(schema.rolePermissions).values({roleId:role.id,permissionCode:"inventory."+code});
      await grant("read");await grant("manage-costs");
      await assert.rejects(options(pendingValue.id));
      await call("preview",input(pendingValue,"COMPLETE","6"),403);
      await call("confirm",input(pendingValue,"COMPLETE","6"),403);
      await grant("read-costs");
      const allowedList=await readValuation(db,headers,valuationQuery.parse({product:pending.id}),false,true);
      assert.deepEqual(allowedList.manageable,[pendingValue.id]);
      const pendingForm=await options(pendingValue.id);
      assert.equal(pendingForm.options.entries[0].quantity,"4");
      assert.match(pendingForm.options.entries[0].code,/^INI-/);
      await call("preview",input(pendingValue,"CORRECT","6"),409);
      const complete={...input(pendingValue,"COMPLETE","6"),entryCostId:pendingForm.options.entries[0].id};
      stage="completar, corregir y formulario obsoleto";
      const preview=await call("preview",complete);
      assert.deepEqual([preview.known,preview.pending],["24","0"]);
      assert.equal(await db.$count(schema.inventoryValuationEvents),0);
      await call("confirm",complete);
      await call("confirm",complete,409);
      const corrected=await valueFor(pending.id);
      const correction={...input(corrected,"CORRECT","7"),quality:"ESTIMATED"};
      assert.equal((await call("preview",correction)).known,"28");
      await call("confirm",correction);
      stage="conciliación y costo individual";
      const toReconcile=await valueFor(reconcile.id);
      const form=await options(toReconcile.id);
      assert.equal(form.options.reconcile,true);
      assert.deepEqual(form.options.entries,[]);
      await call("confirm",input(toReconcile,"COMPLETE","8"),409);
      await call("confirm",input(toReconcile,"RECONCILE","8"));
      const individual=await valueFor(serialized.id);
      const serialForm=await options(individual.id);
      assert.equal(serialForm.number,"VAL-SER");
      await call("confirm",{...input(individual,"COMPLETE","11"),entryCostId:serialForm.options.entries[0].id});
      const individualKnown=await valueFor(serialized.id);
      await call("confirm",input(individualKnown,"RECONCILE","12"),409);
      await call("confirm",input(individualKnown,"CORRECT","0"));
      stage="consultas e integridad";
      const global=await readValuation(db,headers,valuationQuery.parse({product:pending.id}));
      const local=await readValuation(db,headers,valuationQuery.parse({warehouse:warehouse.id}));
      assert.equal(global.rows[0].known,"28");
      assert.equal(local.rows.find(r=>r.id===reconcile.id)?.known,"24");
      assert.equal(local.rows.find(r=>r.id===serialized.id)?.known,"0");
      const csv=await inventoryExport(db,request("/api/inventory/export",{report:"valuation",filters:{warehouse:warehouse.id}}));
      assert.equal(csv.status,200);
      assert.match(await csv.text(),/VAL-SER.*"Documentada";"0";"0";"COP"/);
      const events=await db.select().from(schema.inventoryValuationEvents);
      assert.deepEqual(events.map(e=>e.type).sort(),["COMPLETE","COMPLETE","CORRECT","CORRECT","RECONCILE"]);
      assert.ok(events.every(e=>e.reason==="Soporte sintético revisado" && e.createdBy===actor));
      assert.deepEqual(await physical(),before);
      await db.delete(schema.rolePermissions).where(and(eq(schema.rolePermissions.roleId,role.id),eq(schema.rolePermissions.permissionCode,"inventory.manage-costs")));
      const readerList=await readValuation(db,headers,valuationQuery.parse({product:pending.id}),false,true);
      assert.deepEqual(readerList.manageable,[]);
      await call("confirm",input(await valueFor(pending.id),"CORRECT","9"),403);
    } catch(e) {
      const error=e as Error & {code?:string;cause?:{code:string}};
      t.diagnostic([stage,error.name,error.code,error.cause?.code,error.stack?.split("\n").find(l=>l.includes("initial-inventory.test.ts"))].join(" "));
      throw e;
    } finally {
      await query("reset search_path");
      assert.match(ns,/^inv_test_[a-f0-9]{32}$/);
      await query("drop schema "+ns+" cascade");
      assert.equal((await a.query("select to_regnamespace($1) as ns",[ns])).rows[0].ns,null);
    }
  });
});
