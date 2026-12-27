import type { CatalogList } from "@/server/services/catalog.service";
import type { ApiResponse } from "@/types/api.types";
import type { CatalogCommand } from "@/validators/catalog.validation";

export type ListQuery = Extract<CatalogCommand, { action: "list" }>;
export type Mutation = Exclude<CatalogCommand, ListQuery>;

export async function requestCatalog(command: CatalogCommand, signal?: AbortSignal) {
  const response = await fetch("/api/catalogs", {
    method: "POST", mode: "same-origin", credentials: "same-origin", cache: "no-store",
    redirect: "error", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(command),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000),
  });
  const result: ApiResponse<CatalogList | { id: string; created: boolean }> = await response.json();
  if (!response.ok || result.ok !== true) {
    if (response.status === 401) window.location.replace("/login");
    if (response.status >= 500 || result.ok !== false) throw new Error();
    return { ok: false, message: result.error } as const;
  }
  return result;
}
