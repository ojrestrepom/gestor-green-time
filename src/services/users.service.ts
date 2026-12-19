import type { UserList } from "@/server/services/user-admin.service";
import type { ApiResponse } from "@/types/api.types";
import type { UserCommand } from "@/validators/user.validation";

export type UserRow = UserList["items"][number];
export type ListQuery = Extract<UserCommand, { action: "list" }>;
export type UserMutation = Exclude<UserCommand, ListQuery>;
type Result = { userId: string; temporaryPassword?: string; temporaryPasswordExpiresAt?: string };

export async function requestUsers(command: UserCommand, signal?: AbortSignal) {
  const response = await fetch("/api/users", {
    method: "POST", mode: "same-origin", credentials: "same-origin", cache: "no-store",
    redirect: "error", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(command),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000),
  });
  const result: ApiResponse<UserList | Result> = await response.json();
  if (!response.ok || result.ok !== true) {
    if (response.status === 401) window.location.replace("/login");
    if (response.status >= 500 || result.ok !== false) throw new Error();
    return { ok: false, message: result.error } as const;
  }
  return result;
}
