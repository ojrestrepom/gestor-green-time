import "./setup";
import { adjustmentRequest } from "../../src/server/api/adjustment";
import { listAdjustments } from "../../src/server/services/adjustment.service";
import { adjustmentFilters } from "../../src/validators/adjustment.validation";
import { readValuation, valuationQuery } from "../../src/server/services/inventory-valuation-query.service";
import { inventoryExport } from "../../src/server/api/inventory-export";
import { readSeries,seriesQuery } from "../../src/server/services/inventory-series.service";
import { readStock, stockQuery } from "../../src/server/services/stock-query.service";
import { historyQuery, readHistory } from "../../src/server/services/inventory-history.service";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { eq } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/node-postgres";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import { createAuthInstances, provisionUser } from "../../src/server/auth/auth.config";
import { syncPermissions } from "../../src/server/services/permission.service";
import { initialRequest } from "../../src/server/api/initial-inventory";

import * as schema from "../../src/server/db/schema";

test("Inventario inicial, consultas y ajustes HTTP en TEST", { timeout: 90000 }, async t => {
  const env = {...getTestAuthEnvironment(), BETTER_AUTH_URL:"https://127.0.0.1:44884"};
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
      const [unit] = await db.insert(schema.unitsOfMeasure).values({ name:"Unidad",code:"U",symbol:"u",magnitude:"COUNT",allowsFractions:true }).returning();
      const [cat] = await db.insert(schema.productCategories).values({ code:"TEST",name:"TEST" }).returning();
      const [warehouse] = await db.insert(schema.warehouses).values({ code:"A",name:"A",kind:"PHYSICAL" }).returning();
      const [from] = await db.insert(schema.warehouseLocations).values(["A","B"].map(code=>({
        code,name:code,warehouseId:warehouse.id,
      }))).returning();
      await db.insert(schema.currencies).values({ code:"COP",name:"Peso",symbol:"$",decimalPlaces:2,isBase:true }).returning();
      const [p,s,z] = await db.transaction(async tx=>{
        const refs = await tx.insert(schema.products).values(["A","B","C"].map(code=>({
          currentCode:code,name:code,categoryId:cat.id,baseUnitId:unit.id,createdBy:actor,updatedBy:actor,requiresSerialNumber:code==="B",
        }))).returning();
        await tx.insert(schema.productCodes).values(refs.map(r=>({ code:r.currentCode,productId:r.id,createdBy:actor })));
        return refs;
      });

      stage = "contrato";
      const origin = env.BETTER_AUTH_URL;
      const call = async (body:object, expected=200, cookie=headers.get("cookie")!, site=origin)=>{
        const response = await initialRequest(db,new Request(origin+"/api/inventory/initial",{
          method:"POST",headers:{origin:site,cookie,"Content-Type":"application/json"},body:JSON.stringify(body),
        }));
        assert.equal(response.status,expected);
        assert.equal(response.headers.get("cache-control"),"no-store");
        return (await response.json()).data;
      };
      const list = {action:"list",page:1,search:""};
      await call(list,401,"");
      await call(list,403,undefined,"https://example.invalid");
      await call({action:"valuation"},400);
      assert.equal((await call(list)).total,0);
      await db.insert(schema.productCodes).values({code:"HIST",productId:p.id,createdBy:actor});
      assert.equal((await call({action:"products",search:"hist",page:1})).items[0].productId,p.id);
      const plain = {productId:p.id,unitId:unit.id,quantity:"2.25",serials:[]};
      const price = {quality:"ESTIMATED",unitCost:"98765.32",source:"TEST"};
      const lines = [{...plain,cost:price},{...plain,productId:z.id,quantity:"0"},
        {...plain,productId:s.id,quantity:"2",serials:[{serialNumber:"A-1",notes:"Etiqueta azul",cost:price},{serialNumber:"A-2"}]}];
      const save = {action:"save",countedOn:"2026-12-01",notes:"Prueba",locationId:from.id,lines};
      await call({...save,lines:[{...plain,quantity:""}]},400);
      await call({...save,actorId:randomUUID()},400);
      stage="borrador";
      const {id} = await call(save);
      const read = {action:"detail",id};
      const initial = await call(read);
      assert.equal(initial.currency,"COP");
      assert.equal(initial.lines.length,3);
      assert.deepEqual(initial.lines.map((line:{productId:string})=>line.productId),[p.id,z.id,s.id]);
      assert.match(JSON.stringify(initial),/98765.32/);
      assert.equal(await db.$count(schema.inventoryMovements),0);
      const previous = {id,version:initial.doc.version};
      const edit = {...save,previous,notes:"Revisión"};
      await call(edit);
      await call(edit,409);
      const rows = await call({...list,warehouseId:warehouse.id,locationId:from.id,status:"DRAFT",search:"ini-",from:save.countedOn});
      assert.equal(rows.total,1);
      assert.doesNotMatch(JSON.stringify(rows),/quality|98765|cost|currency/i);
      const discarded = await call({...save,lines:[{...plain,cost:price}]});
      const draftKey = async ()=>({id:discarded.id,version:(await call({action:"detail",id:discarded.id})).doc.version});
      await call({...save,previous:await draftKey(),lines:[{...plain,quantity:"0",cost:{quality:"PENDING"}}]});
      assert.ok(!(await call({action:"detail",id:discarded.id})).lines[0].cost);
      await call({action:"discard",...await draftKey()});
      await call({action:"detail",id:discarded.id},404);
      stage="revocación y privacidad";
      const [role]=await db.insert(schema.roles).values({name:"Conteo",code:"TEST",isSystem:false,isActive:true}).returning();
      await db.update(schema.userRoles).set({roleId:role.id}).where(eq(schema.userRoles.userId,actor));
      await call(read,403);
      const grant = async (...codes:string[])=>db.insert(schema.rolePermissions).values(codes.map(code=>({
        roleId:role.id,permissionCode:"inventory."+code,
      })));
      await grant("read","manage-initial");
      const hidden = await call(read);
      assert.doesNotMatch(JSON.stringify(hidden),/quality|98765|cost|currency|ESTIMATED/i);
      const key = {id,version:hidden.doc.version};
      await call({...save,previous:key},403);
      await call({...key,action:"discard"},409);
      await call({...key,action:"confirm"},403);
      const physical = [plain,lines[1],{...lines[2],serials:[{serialNumber:"A-1",notes:"Etiqueta azul"},{serialNumber:"A-2"}]}];
      await call({...save,previous:key,lines:[{...plain,quantity:"0"},...physical.slice(1)]},409);
      await call({...save,previous:key,lines:physical});
      assert.equal((await db.select().from(schema.inventoryEntryCosts))[0].unitCost,price.unitCost);
      await grant("confirm-initial");
      stage="confirmación";
      const confirm = {action:"confirm",id,version:(await call(read)).doc.version};
      await call(confirm);
      await call(confirm);
      const final = await call(read);
      assert.equal(final.doc.status,"CONFIRMED");
      assert.doesNotMatch(JSON.stringify(final),/quality|98765|cost|currency|ESTIMATED/i);
      assert.equal(await db.$count(schema.inventoryMovements),2);
      assert.equal(await db.$count(schema.inventoryInitializations),3);
      assert.equal(await db.$count(schema.inventoryMovementCosts),3);
      assert.equal(await db.$count(schema.inventoryUnits,eq(schema.inventoryUnits.notes,"Etiqueta azul")),1);
      await call({...save,previous:{id,version:final.doc.version},lines:physical},409);
      await call({...confirm,action:"discard"},409);
      await call({...save,lines:physical},409);
      stage="consultas 4.5";
      const scope = {warehouse:warehouse.id,location:from.id};
      const stock = await readStock(db,headers,stockQuery.parse(scope));
      assert.deepEqual(stock.rows.map(row=>[row.code,row.scoped,row.counted]),[["A","2.25",true],["B","2",true],["C","0",true]]);
      const zero = await readStock(db,headers,stockQuery.parse({...scope,state:"zero"}));
      assert.deepEqual(zero.rows.map(row=>row.id),[z.id]);
      const pending = await readStock(db,headers,stockQuery.parse({...scope,location:randomUUID(),state:"pending"}));
      assert.equal(pending.rows.length,3);
      const history = historyQuery.parse({...scope,product:p.id,valuation:"yes"});
      const hiddenHistory = await readHistory(db,headers,history);
      assert.equal(hiddenHistory?.rows[0].balance,"2.25");
      assert.doesNotMatch(JSON.stringify(hiddenHistory),/knownAmount|currency|98765/i);
      const download = (report:string,filters:object,site=origin) => inventoryExport(db,new Request(origin+"/api/inventory/export",{
        method:"POST",headers:{origin:site,cookie:headers.get("cookie")!,"Content-Type":"application/json"},
        body:JSON.stringify({report,filters}),
      }));
      assert.equal((await download("valuation",history)).status,403);
      await assert.rejects(readValuation(db,headers,valuationQuery.parse(scope)));
      assert.equal((await download("stock",scope,"https://example.invalid")).status,403);
      const exported = await download("stock",{...scope,state:"zero"});
      assert.equal(exported.status,200);
      assert.equal(exported.headers.get("cache-control"),"no-store");
      const csv = await exported.text();
      assert.match(csv,/"C";"C"/);
      assert.doesNotMatch(csv,/"A";"A"|98765|COP/);
      const series = await readSeries(db,headers,seriesQuery.parse({product:s.id,search:"a-1"}));
      assert.deepEqual(series.rows.map(row=>row.number),["A-1"]);
      assert.match(await (await download("series",{product:s.id,search:"A-2"})).text(),/"A-2"/);
      await grant("read-costs");
      const valuations = await readValuation(db,headers,valuationQuery.parse(scope));
      assert.equal(valuations.rows[0].totalKnown,"320987.29");
      assert.equal(valuations.rows[0].pendingReferences,1);
      const visibleHistory = await readHistory(db,headers,history);
      assert.equal(visibleHistory?.valuation?.amount,"222221.97");
      assert.match(await (await download("valuation",history)).text(),/"222221,97"/);
      const [unitIdentity] = await db.select().from(schema.inventorySerialNumbers);
      const individual = await readHistory(db,headers,historyQuery.parse({product:s.id,unit:unitIdentity.unitId}));
      assert.equal(individual?.rows[0].quantity,"1");
      assert.equal(individual?.series[0].current,true);
      stage="correcciones finales 4.5";
      const [otherWarehouse] = await db.insert(schema.warehouses).values({code:"B",name:"Almacén",kind:"PHYSICAL"}).returning();
      const [otherLocation] = await db.insert(schema.warehouseLocations).values({warehouseId:otherWarehouse.id,code:"G",name:"General"}).returning();
      const individualScope = {product:s.id,unit:unitIdentity.unitId,warehouse:otherWarehouse.id};
      const filtered = await readHistory(db,headers,historyQuery.parse(individualScope));
      assert.equal(filtered?.unit?.warehouse,"A");
      assert.deepEqual(filtered?.rows,[]);
      assert.equal((await (await download("history",individualScope)).text()).split("\r\n").length,1);
      const zeroCsv = await (await download("stock",{product:z.id,location:from.id})).text();
      const pendingCsv = await (await download("stock",{product:z.id,location:otherLocation.id})).text();
      assert.match(zeroCsv,/;"0";"Sin existencias"/);
      assert.match(pendingCsv,/;"";"Pendiente de conteo"/);
      const supplemental = await call({...save,locationId:otherLocation.id,lines:[{...plain,quantity:"1"},{...plain,productId:z.id,quantity:"4"}]});
      const supplementDetail = await call({action:"detail",id:supplemental.id});
      await call({action:"confirm",id:supplemental.id,version:supplementDetail.doc.version});
      const geographic = {warehouse:otherWarehouse.id,location:otherLocation.id};
      const certain = valuationQuery.parse({...geographic,product:z.id});
      const uncertain = valuationQuery.parse({...geographic,product:p.id});
      assert.equal((await readValuation(db,headers,certain)).rows[0].pending,"4");
      assert.equal((await readValuation(db,headers,uncertain)).rows[0].pending,null);
      assert.match(await (await download("valuation",certain)).text(),/;"4";"COP"$/);
      assert.match(await (await download("valuation",uncertain)).text(),/;"";"COP"$/);
      stage="ajustes 4.6.A";
      const adjust = async (command:object,status=200) => {
        const response = await adjustmentRequest(db,new Request(origin+"/api/inventory/adjustments",{
          method:"POST",headers:{origin,cookie:headers.get("cookie")!,"Content-Type":"application/json"},
          body:JSON.stringify(command),
        }));
        const body = await response.json();
        if (response.status!==status) t.diagnostic("Ajustes: "+JSON.stringify(body));
        assert.equal(response.status,status);
        assert.equal(response.headers.get("cache-control"),"no-store");
        return body.data;
      };
      const draft = {type:"ADJUSTMENT_IN",locationId:from.id,reason:"Diferencia verificada",
        lines:[{productId:p.id,unitId:unit.id,quantity:"2"}]};
      await adjust({action:"detail",id},404);
      await adjust({action:"save",draft},403);
      await grant("manage-adjustments");
      await adjust({action:"save",draft,costs:[{productId:p.id,common:{quality:"PENDING"}}]},403);
      const incoming = await adjust({action:"save",draft});
      const review = (id:string)=>adjust({action:"detail",id});
      const confirmAdjustment = async (id:string,status=200) => adjust({
        action:"confirm",id,version:(await review(id)).doc.version,
      },status);
      await confirmAdjustment(incoming.id,403);
      await grant("confirm-adjustments","manage-costs");
      const unused = await adjust({action:"save",draft});
      const unusedVersion = (await review(unused.id)).doc.version;
      await adjust({action:"save",previous:{id:unused.id,version:unusedVersion},draft:{...draft,notes:"Revisado"}});
      await adjust({action:"save",previous:{id:unused.id,version:unusedVersion},draft},409);
      await adjust({action:"discard",id:unused.id,version:(await review(unused.id)).doc.version});
      await adjust({action:"detail",id:unused.id},404);
      const version=(await review(incoming.id)).doc.version;
      await confirmAdjustment(incoming.id);
      await adjust({action:"confirm",id:incoming.id,version});
      const updatedStock = async ()=>(await readStock(db,headers,stockQuery.parse({...scope,product:p.id}))).rows[0].scoped;
      assert.equal(await updatedStock(),"4.25");
      const correction = await adjust({action:"save",correctsCode:(await review(incoming.id)).doc.code,
        draft:{...draft,type:"ADJUSTMENT_OUT",lines:[{productId:p.id,unitId:unit.id,quantity:"1"}]}});
      await confirmAdjustment(correction.id);
      assert.equal(await updatedStock(),"3.25");
      const count = (counted:string,reviewedBalance:string,reviewedVersion:number)=>({
        productId:p.id,unitId:unit.id,count:{counted,reviewedBalance,reviewedVersion},
      });
      const current = (await adjust({action:"products",search:"",productId:p.id,locationId:from.id})).items[0];
      await adjust({action:"save",draft:{...draft,lines:[count("3.25","3.25",current.balanceVersion)]}},409);
      const countUp = await adjust({action:"save",draft:{...draft,lines:[count("4","3.25",current.balanceVersion),
        {productId:z.id,unitId:unit.id,count:{counted:"0",reviewedBalance:"0",reviewedVersion:0}}]}});
      assert.equal((await review(countUp.id)).rows.length,1);
      const obsolete = await adjust({action:"save",draft:{...draft,type:"ADJUSTMENT_OUT",
        lines:[count("2","3.25",current.balanceVersion)]}});
      await confirmAdjustment(countUp.id);
      await confirmAdjustment(obsolete.id,409);
      const next = (await adjust({action:"products",search:"",productId:p.id,locationId:from.id})).items[0];
      const down = await adjust({action:"save",draft:{...draft,type:"ADJUSTMENT_OUT",lines:[count("3","4",next.balanceVersion)]}});
      await confirmAdjustment(down.id);
      const tooMuch = await adjust({action:"save",draft:{...draft,type:"ADJUSTMENT_OUT",lines:[
        {productId:p.id,unitId:unit.id,quantity:"99"},
        {productId:s.id,unitId:unit.id,quantity:"1",units:[{unitId:unitIdentity.unitId}]},
      ]}});
      await confirmAdjustment(tooMuch.id,409);
      assert.equal(await updatedStock(),"3");
      const newSerial = await adjust({action:"save",draft:{...draft,lines:[
        {productId:s.id,unitId:unit.id,quantity:"1",units:[{serialNumber:"AJU-TEST"}]},
      ]},costs:[{productId:s.id,common:{quality:"DOCUMENTED",unitCost:"500"}}]});
      await confirmAdjustment(newSerial.id);
      const serialUnit = (await readSeries(db,headers,seriesQuery.parse({product:s.id,search:"AJU-TEST"}))).rows[0];
      const withdraw = await adjust({action:"save",draft:{...draft,type:"ADJUSTMENT_OUT",lines:[
        {productId:s.id,unitId:unit.id,quantity:"1",units:[{unitId:serialUnit.id}]},
      ]}});
      await confirmAdjustment(withdraw.id);
      assert.equal((await readSeries(db,headers,seriesQuery.parse({product:s.id,search:"AJU-TEST"}))).rows[0].status,"OUT_OF_STOCK");
      const reentry = await adjust({action:"save",draft:{...draft,lines:[
        {productId:s.id,unitId:unit.id,quantity:"1",units:[{unitId:serialUnit.id}]},
      ]},costs:[{productId:s.id,units:[{position:0,cost:{reuse:true,reason:"Retorno verificado"}}]}]});
      await confirmAdjustment(reentry.id);
      const allMoves = await readHistory(db,headers,historyQuery.parse({product:s.id,unit:serialUnit.id}));
      assert.equal(allMoves?.rows.length,3);
      assert.equal((await readSeries(db,headers,seriesQuery.parse({product:s.id,search:"AJU-TEST"}))).rows[0].status,"IN_STOCK");
      assert.equal((await readValuation(db,headers,valuationQuery.parse({product:s.id,...scope}))).rows.find(r=>r.serial==="AJU-TEST")?.known,"500");
      assert.ok((await listAdjustments(db,headers,adjustmentFilters.parse({status:"CONFIRMED"}))).rows.length>=6);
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
