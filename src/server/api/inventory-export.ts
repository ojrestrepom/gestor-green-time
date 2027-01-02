import { colombianDateTime, csvDecimal, movementTypes } from "@/components/inventory/presentation";
import { authError, readAuthJson, requireAuthOrigin } from "@/server/auth/auth-http";
import { inventoryRequestLimit } from "@/server/auth/rate-limit";
import type { SessionDb } from "@/server/auth/session";
import { AppError } from "@/server/errors/app-error";
import { historyQuery, readHistory } from "@/server/services/inventory-history.service";
import { stockQuery, readStock } from "@/server/services/stock-query.service";
import { z } from "zod";
import { readSeries, seriesQuery } from "@/server/services/inventory-series.service";
import { readValuation, valuationQuery } from "@/server/services/inventory-valuation-query.service";

const command = z.object({ report:z.enum(["stock","history","series","valuation"]), filters:z.record(z.string(),z.unknown()) });
const cell = (value:string|null) => {
  const text = value ?? "";
  const protectedText = /^[\s\uFEFF]*[=+\-@]/.test(text) && !/^-\d+([.,]\d+)?$/.test(text) ? "'"+text : text;
  return '"' + protectedText.replaceAll('"','""') + '"';
};

export async function inventoryExport(db:SessionDb, request:Request) {
  try {
    requireAuthOrigin(request);
    const {report,filters} = command.parse(await readAuthJson(request));
    await inventoryRequestLimit(process.env,"export").check(db);
    const columns = {
      stock:["Código","Producto","Categoría","Unidad","Internas","Externas","Total","Mínimo","Saldo consultado","Estado"],
      history:["Fecha","Hora","Documento","Código","Producto","Tipo","Bodega","Ubicación","Entrada","Salida","Saldo en ubicación","Responsable","Motivo"],
      series:["Serie vigente","Código","Producto","Estado","Bodega","Ubicación"],
      valuation:["Código","Producto","Unidad","Serie","Bodega","Ubicación","Cantidad","Costo promedio o específico","Calidad","Importe conocido","Cantidad pendiente","Moneda"],
    };
    const header = columns[report];
    let rows:(string|null)[][] = [];
    if (report === "stock") {
      const data = await readStock(db,request.headers,stockQuery.parse(filters),true);
      rows = data.rows.map(r=>[r.code,r.name,r.category,r.unit,...[r.internal,r.external,r.total,r.minimum,r.counted?r.scoped:null].map(csvDecimal),
        r.scoped!=="0"?"Con existencias":r.counted?"Sin existencias":"Pendiente de conteo"]);
    } else if (report === "history") {
      const data = await readHistory(db,request.headers,historyQuery.parse(filters),true);
      rows = (data?.rows ?? []).map(r=>{
        const {date,time} = colombianDateTime(r.confirmedAt);
        const outgoing = r.quantity.startsWith("-");
        return [date,time,r.document,r.productCode,r.productName,movementTypes[r.type],r.warehouse,r.location,
          outgoing?null:csvDecimal(r.quantity),outgoing?csvDecimal(r.quantity.slice(1)):null,
          data?.unit?null:csvDecimal(r.balance),r.responsible,r.reason];
      });
    }
    if (report === "series") {
      const data = await readSeries(db,request.headers,seriesQuery.parse(filters),true);
      rows = data.rows.map(r=>[r.number,r.productCode,r.productName,r.status==="IN_STOCK"?"En existencias":"Fuera de existencias",r.warehouse,r.location]);
    } else if (report === "valuation") {
      const view = valuationQuery.parse(filters);
      const data = await readValuation(db,request.headers,view,true);
      const location = data.places.find(place=>place.id===view.location);
      const warehouse = data.places.find(place=>place.warehouseId===view.warehouse);
      const qualities:Record<string,string> = {DOCUMENTED:"Documentada",ESTIMATED:"Estimada",PENDING:"Pendiente"};
      rows = data.rows.map(r=>[r.code,r.name,r.unit,r.serial,warehouse?.warehouse??location?.warehouse??"Todas",
        location?.name??"Todas",csvDecimal(r.quantity),csvDecimal(r.average),qualities[r.quality],
        csvDecimal(r.known),csvDecimal(r.pending),r.currency]);
    }
    if (rows.length>10000) throw new AppError("Reduce los filtros para exportar hasta 10.000 registros.",400,"VALIDATION_ERROR");
    return new Response("\uFEFF"+[header,...rows].map(row=>row.map(cell).join(";")).join("\r\n"),{headers:{
      "Content-Type":"text/csv; charset=utf-8",
      "Content-Disposition":'attachment; filename="'+({stock:"existencias",history:"kardex",series:"series",valuation:"valoracion"}[report])+'.csv"',
      "Cache-Control":"no-store",
      "X-Content-Type-Options":"nosniff",
    }});
  } catch(error) {
    return authError(error);
  }
}
