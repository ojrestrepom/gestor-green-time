import type { BomView } from "@/server/services/product-bom.service";
import type { BomCommand } from "@/validators/product-bom.validation";
import type { ProductView } from "@/server/services/product.service";
import type { InformationCommand } from "@/validators/product-information.validation";
import type { ApiResponse } from "@/types/api.types";
import type { Filters, ProductCommand } from "@/validators/product.validation";

function post(path: string, body: unknown, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(30000);
  return fetch("/api/products" + path, {
    method: "POST", mode: "same-origin", credentials: "same-origin", cache: "no-store",
    redirect: "error", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
}

export async function requestBoms(command: BomCommand, signal?: AbortSignal) {
  const response = await post("/boms", command, signal);
  if (response.status === 401) window.location.replace("/login");
  const result: ApiResponse<BomView | { bomId: string }> = await response.json();
  if (response.status >= 500 || (!response.ok && result.ok)) throw new Error();
  return result;
}

export async function requestProducts(command: ProductCommand, signal?: AbortSignal) {
  const response = await post("", command, signal);
  if (response.status === 401) window.location.replace("/login");
  const result: ApiResponse<ProductView | { id: string; created: boolean }> = await response.json();
  if (response.status >= 500 || !response.ok && result.ok) throw new Error();
  return result;
}

export function fileUrl(productId: string, fileId: string) {
  return "/api/products/files/" + fileId + "?productId=" + productId;
}

export async function saveInformation(id: string, input: InformationCommand | File) {
  const response = input instanceof File ? await fetch("/api/products/files?productId=" + id, {
    method: "POST", mode: "same-origin", credentials: "same-origin", redirect: "error",
    headers: { "Content-Type": input.type, "X-File-Name": encodeURIComponent(input.name) },
    body: input, signal: AbortSignal.timeout(120000),
  }) : await post("/information", input);
  if (response.status === 401) window.location.replace("/login");
  const result: ApiResponse<unknown> = await response.json();
  if (!result.ok) return result.error;
  if (!response.ok) throw new Error();
  return null;
}

export async function downloadProducts(filters: Filters) {
  const response = await post("/export", filters);
  if (response.status === 401) window.location.replace("/login");
  if (!response.ok || !response.headers.get("content-type")?.startsWith("text/csv")) throw new Error();
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = "productos.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
