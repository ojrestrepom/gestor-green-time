import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { inventoryCommand } from "../../src/validators/inventory.validation";

const line = { productId:randomUUID(), unitId:randomUUID(), quantity:"1.000001" };
const draft = { type:"INITIAL", locationId:randomUUID(), countedOn:"2026-12-20", lines:[line] };
const accepts = (changes:object) => inventoryCommand.safeParse({ action:"create", draft:{...draft,...changes} }).success;

test("captura física estricta, precisión y ausencia de campos económicos",()=>{
  assert.ok(accepts({}));
  for (const quantity of ["1.0000001","-1",1,"1e3","NaN",""]) assert.ok(!accepts({lines:[{...line,quantity}]}));
  assert.ok(!accepts({lines:[{...line,unitCost:"0"}]}));
  assert.ok(!accepts({lines:[line,line]}));
  assert.ok(!accepts({type:"TRANSFER",destinationId:draft.locationId}));
  assert.ok(!accepts({type:"ADJUSTMENT_IN"}));
});

test("la corrección exige motivo y conserva la grafía recortada",()=>{
  const command = {action:"correct",unitId:randomUUID(),productId:randomUUID(),version:1,serialNumber:" Ab-1_2.3 "};
  assert.ok(!inventoryCommand.safeParse(command).success);
  assert.deepEqual(inventoryCommand.parse({...command,reason:"Error"}),{...command,reason:"Error",serialNumber:"Ab-1_2.3"});
});
