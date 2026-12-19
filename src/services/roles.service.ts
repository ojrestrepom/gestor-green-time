import type { RoleList } from "@/server/services/role-admin.service";
import type { ApiResponse } from "@/types/api.types";
import type { RoleCommand } from "@/validators/role.validation";

export type RoleRow = RoleList["items"][number];
export type ListQuery = Extract<RoleCommand, { action: "list" }>;
export type RoleMutation = Exclude<RoleCommand, ListQuery>;
type Result = { roleId: string; created: boolean };

export async function requestRoles(command: RoleCommand, signal?: AbortSignal) {
  const response = await fetch("/api/roles", {
    method: "POST", mode: "same-origin", credentials: "same-origin", cache: "no-store",
    redirect: "error", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(command),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000),
  });
  const result: ApiResponse<RoleList | Result> = await response.json();
  if (!response.ok || result.ok !== true) {
    if (response.status === 401) window.location.replace("/login");
    if (response.status >= 500 || result.ok !== false) throw new Error();
    return { ok: false, message: result.error } as const;
  }
  return result;
}
