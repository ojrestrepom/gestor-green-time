import type { InitialResponse } from "@/server/services/initial-inventory.service";
import type { InitialCommand } from "@/validators/initial-inventory.validation";
import type { ApiResponse } from "@/types/api.types";

export function initialRequest(c:InitialCommand,signal?:AbortSignal):Promise<InitialResponse> {
  return inventoryRequest<InitialResponse>("/api/inventory/initial",c,signal);
}

export async function inventoryRequest<T>(path:string,c:object,signal?:AbortSignal):Promise<T> {
  const response = await fetch(path,{method:"POST",mode:"same-origin",
    credentials:"same-origin",cache:"no-store",redirect:"error",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(c),signal:signal ? AbortSignal.any([signal,AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000)});
  if (response.status===401) window.location.replace("/login");
  const data:ApiResponse<T> = await response.json();
  if (!data.ok || !response.ok) {
    if (response.status===403) throw new Error("Tus permisos cambiaron. Vuelve a consultar el inventario.");
    throw new Error(!data.ok && response.status<500 ? data.error : "No se pudo verificar el resultado. Consulta el listado antes de repetir la operación.");
  }
  return data.data;
}

export function message(error:unknown) {
  return error instanceof Error && error.name==="Error" ? error.message :
    "No se recibió una respuesta válida. Consulta el listado antes de repetir la operación.";
}
