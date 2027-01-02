import "./setup";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { eq } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/node-postgres";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import { createAuthInstances, provisionUser } from "../../src/server/auth/auth.config";
import { syncPermissions } from "../../src/server/services/permission.service";
import { transferRequest } from "../../src/server/api/transfer";
import { listTransfers } from "../../src/server/services/transfer.service";
import { transferFilters } from "../../src/validators/transfer.validation";
import { manageInventory, manageInventoryCosts } from "../../src/server/services/inventory.service";
import { readStock, stockQuery } from "../../src/server/services/stock-query.service";
import { readHistory, historyQuery } from "../../src/server/services/inventory-history.service";
import { readValuation, valuationQuery } from "../../src/server/services/inventory-valuation-query.service";
import { readSeries, seriesQuery } from "../../src/server/services/inventory-series.service";
import * as schema from "../../src/server/db/schema";

test("Transferencias HTTP entre ubicaciones físicas y virtuales en TEST", {timeout:90000}, async t=>{
  const env = {...getTestAuthEnvironment(), BETTER_AUTH_URL:"https://127.0.0.1:44885"};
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
      const [category] = await db.insert(schema.productCategories).values({name:"TEST",code:"TEST"}).returning();
      const [warehouse,virtual] = await db.insert(schema.warehouses).values([
        {name:"Física",code:"F",kind:"PHYSICAL"},{name:"Virtual",code:"V",kind:"VIRTUAL"},
      ]).returning();
      const [origin,inside,outside] = await db.insert(schema.warehouseLocations).values([
        {name:"Origen",code:"A",warehouseId:warehouse.id},{name:"Interior",code:"B",warehouseId:warehouse.id},
        {name:"Custodia",code:"C",warehouseId:virtual.id},
      ]).returning();
      await db.insert(schema.currencies).values({name:"Peso",code:"COP",symbol:"$",decimalPlaces:2,isBase:true});
      const [ordinary,serialized] = await db.transaction(async tx=>{
        const items=await tx.insert(schema.products).values(["ORD","SER"].map(code=>({
          currentCode:code,name:code,categoryId:category.id,baseUnitId:unit.id,createdBy:actor,updatedBy:actor,requiresSerialNumber:code==="SER",
        }))).returning();
        await tx.insert(schema.productCodes).values(items.map(item=>({code:item.currentCode,productId:item.id,createdBy:actor})));
        return items;
      });
      const plain = (quantity:string)=>({productId:ordinary.id,unitId:unit.id,quantity,units:[]});
      const initial = await manageInventory(db,headers,{action:"create",draft:{type:"INITIAL",locationId:origin.id,countedOn:"2026-12-01",
        lines:[plain("12.5"),{productId:serialized.id,unitId:unit.id,quantity:"2",units:[{serialNumber:"TRA-A"},{serialNumber:"TRA-B"}]}],
      }});
      assert.ok("code" in initial && "version" in initial);
      const lines = await db.select().from(schema.inventoryLines).where(eq(schema.inventoryLines.documentId,initial.id));
      let initialVersion = initial.version;
      for (const line of lines) {
        const picked = await db.select().from(schema.inventoryLineUnits).where(eq(schema.inventoryLineUnits.lineId,line.id));
        const pending = picked.find(unit=>unit.serialNumber==="TRA-B");
        const priced = await manageInventoryCosts(db,headers,{action:"capture",id:initial.id,version:initialVersion,lineId:line.id,
          common:{quality:line.productId===ordinary.id?"ESTIMATED":"DOCUMENTED",unitCost:line.productId===ordinary.id?"8":"50"},
          exceptions:pending?[{lineUnitId:pending.id,cost:{quality:"PENDING"}}]:[]});
        assert.equal(priced.action,"capture");
        if (priced.action!=="capture") throw new Error("Costo de prueba no registrado.");
        initialVersion=priced.document.version;
      }
      await manageInventory(db,headers,{action:"confirm",id:initial.id,version:initialVersion});
      const units=(await readSeries(db,headers,seriesQuery.parse({product:serialized.id}))).rows;
      const serialLine=(unitId:string)=>({productId:serialized.id,unitId:unit.id,quantity:"1",units:[{unitId}]});
      const call=async(body:object,expected=200)=>{
        const response=await transferRequest(db,new Request(env.BETTER_AUTH_URL+"/api/inventory/transfers",{
          method:"POST",headers:{cookie:headers.get("cookie")!,origin:env.BETTER_AUTH_URL,"Content-Type":"application/json"},body:JSON.stringify(body),
        }));
        const payload=await response.json();
        if(response.status!==expected)t.diagnostic(JSON.stringify(payload));
        assert.equal(response.status,expected);
        assert.equal(response.headers.get("cache-control"),"no-store");
        return payload.data;
      };
      const draft={locationId:origin.id,destinationId:inside.id,notes:"Transferencia inmediata",lines:[plain("2.75"),serialLine(units[0].id)]};
      const transfer=(draft:object)=>call({action:"save",draft});
      const detail=(id:string)=>call({action:"detail",id});
      const confirm=async(id:string,expected=200)=>call({action:"confirm",id,version:(await detail(id)).doc.version},expected);
      stage="permisos";
      await call({action:"detail",id:initial.id},404);
      await call({action:"save",draft:{...draft,destinationId:origin.id}},400);
      const [role]=await db.insert(schema.roles).values({name:"Traslados",code:"TEST",isSystem:false,isActive:true}).returning();
      await db.update(schema.userRoles).set({roleId:role.id}).where(eq(schema.userRoles.userId,actor));
      const grant=async(code:string)=>db.insert(schema.rolePermissions).values({roleId:role.id,permissionCode:"inventory."+code});
      await grant("read");
      await call({action:"save",draft},403);
      await grant("manage-transfers");
      const saved=await transfer(draft);
      await confirm(saved.id,403);
      await grant("confirm-transfers");
      stage="confirmación y atomicidad";
      const original=await detail(saved.id);
      await call({action:"save",previous:{id:saved.id,version:original.doc.version},draft:{...draft,notes:"Revisión de traslado"}});
      await call({action:"save",previous:{id:saved.id,version:original.doc.version},draft},409);
      const initialDetail=await detail(saved.id);
      assert.equal(initialDetail.doc.notes,"Revisión de traslado");
      const repeat={action:"confirm",id:saved.id,version:initialDetail.doc.version};
      await call(repeat);
      await call(repeat);
      await call({action:"discard",id:saved.id,version:initialDetail.doc.version},409);
      const physical=(await readStock(db,headers,stockQuery.parse({product:ordinary.id}))).rows[0];
      assert.equal(physical.total,"12.5");
      const movementsBefore = await db.$count(schema.inventoryMovements);
      const denied=await transfer({...draft,lines:[plain("100"),serialLine(units[1].id)]});
      await confirm(denied.id,409);
      assert.equal((await readSeries(db,headers,seriesQuery.parse({product:serialized.id}))).rows.find(s=>s.id===units[1].id)?.location,"Origen");
      assert.equal(await db.$count(schema.inventoryMovements),movementsBefore);
      await call({action:"discard",id:denied.id,version:(await detail(denied.id)).doc.version});
      await call({action:"save",draft:{...draft,lines:[serialLine(units[0].id)]}},409);
      const second=await transfer({...draft,locationId:inside.id,destinationId:outside.id,lines:[plain("1.25"),serialLine(units[0].id)]});
      await confirm(second.id);
      const current=(await readStock(db,headers,stockQuery.parse({product:ordinary.id}))).rows[0];
      assert.deepEqual([current.internal,current.external,current.total],["11.25","1.25","12.5"]);
      const history=await readHistory(db,headers,historyQuery.parse({product:ordinary.id,type:"TRANSFER"}));
      const legs=history?.rows.filter(row=>row.documentId===second.id);
      assert.equal(legs?.length,2);
      assert.deepEqual(legs?.map(row=>row.quantity).sort(),["-1.25","1.25"]);
      assert.equal(new Set(legs?.map(row=>row.document)).size,1);
      const individual=await readHistory(db,headers,historyQuery.parse({product:serialized.id,unit:units[0].id,type:"TRANSFER"}));
      assert.equal(individual?.rows.length,4);
      assert.equal(individual?.unit?.location,"Custodia");
      assert.doesNotMatch(JSON.stringify(await detail(second.id)),/knownAmount|unitCost|quality|currency/);
      stage="valoración y listado";
      await grant("read-costs");
      const global=await readValuation(db,headers,valuationQuery.parse({product:ordinary.id}));
      assert.equal(global.rows[0].average,"8");
      assert.equal(global.rows[0].known,"100");
      assert.equal(global.rows[0].quality,"ESTIMATED");
      const external=await readValuation(db,headers,valuationQuery.parse({warehouse:virtual.id,product:ordinary.id}));
      assert.equal(external.rows[0].known,"10");
      const serialValue=await readValuation(db,headers,valuationQuery.parse({warehouse:virtual.id,product:serialized.id}));
      assert.equal(serialValue.rows[0].known,"50");
      assert.equal(serialValue.rows[0].serial,"TRA-A");
      const pendingTransfer=await transfer({...draft,destinationId:outside.id,lines:[serialLine(units[1].id)]});
      await confirm(pendingTransfer.id);
      const pending=(await readValuation(db,headers,valuationQuery.parse({warehouse:virtual.id,product:serialized.id}))).rows.find(row=>row.serial==="TRA-B");
      assert.deepEqual([pending?.quality,pending?.known,pending?.pending],["PENDING",null,"1"]);
      const listing=await listTransfers(db,headers,transferFilters.parse({origin:inside.id,destination:outside.id,status:"CONFIRMED"}));
      assert.deepEqual(listing.rows.map(row=>row.id),[second.id]);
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
