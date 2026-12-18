import type { Dispatch, SetStateAction } from "react";
import { changePassword, getSession, signIn, signOut, type AuthFailure } from "@/services/auth.service";
import type { SignInInput } from "@/validators/auth.validation";
import type { ChangePasswordInput } from "@/validators/password.validation";
import type { SessionState } from "./SessionStatus";

export type LoginNotice = "changed" | "uncertain" | "expired";
export type ChangeHandler = (input: ChangePasswordInput, clear: (scope: "current" | "all") => void) => void;

export type Access = SessionState
  | { status: "UNAUTHENTICATED"; notice?: LoginNotice; failure?: AuthFailure; pending?: boolean }
  | { status: "DENIED"; failure?: AuthFailure; pending?: boolean };

type Operation = { type: "check" } | { type: "logout" }
  | { type: "change"; input: ChangePasswordInput; clear: Parameters<ChangeHandler>[1] }
  | { type: "login"; input: SignInInput; clear: () => void };

export function createLoginFlow(setAccess: Dispatch<SetStateAction<Access>>) {
  let active: AbortController | undefined;

  let restricted = false;
  let retryAt = 0;
  let recoveringChange = false;
  const recovery = {
    status: "recovery",
    change: true,
    message: "No fue posible confirmar si tu contraseña se actualizó. Consulta nuevamente el estado de tu sesión antes de continuar.",
  } as const;

  async function run(operation: Operation) {
    if (active || (operation.type === "change" && (!restricted || Date.now() < retryAt))) return;
    const controller = new AbortController();
    active = controller;
    const { signal } = controller;
    try {
      if (operation.type === "change") {
        setAccess({ status: "PASSWORD_CHANGE_REQUIRED", operation: "CHANGING_PASSWORD" });
        const result = await changePassword(operation.input, signal);
        if (signal.aborted) return;
        if (result.ok || result.uncertain || result.code === "UNAUTHORIZED" || result.code === "FORBIDDEN") {
          operation.clear("all");
          restricted = false;
          if (result.ok) setAccess({ status: "UNAUTHENTICATED", notice: "changed" });
          else if (result.uncertain) {
            recoveringChange = true;
            setAccess(recovery);
          } else if (result.code === "FORBIDDEN") setAccess({ status: "DENIED" });
          else setAccess({ status: "UNAUTHENTICATED", notice: "expired" });
        } else {
          if (result.passwordField !== "newPassword") {
            operation.clear(result.passwordField === "currentPassword" ? "current" : "all");
          }
          retryAt = result.retryAt ?? 0;
          setAccess({ status: "PASSWORD_CHANGE_REQUIRED", failure: result });
        }
        return;
      }

      restricted = false;
      if (operation.type === "logout") {
        retryAt = 0;
        setAccess(previous => ({ ...previous, closing: true }));
        const result = await signOut(signal);
        if (signal.aborted) return;
        setAccess(result.ok ? { status: "UNAUTHENTICATED" } : {
          status: "recovery", message: `No se pudo confirmar el cierre de sesión. ${result.message}`,
        });
        return;
      }

      if (operation.type === "login") {
        setAccess(previous => ({
          status: previous.status === "DENIED" ? "DENIED" : "UNAUTHENTICATED",
          pending: true,
        }));
        const result = await signIn(operation.input, signal);
        if (signal.aborted) return;
        operation.clear();
        if (!result.ok) {
          setAccess(result.uncertain
            ? { status: "recovery", message: `${result.message} Consulta tu estado de acceso antes de volver a intentarlo.` }
            : { status: "UNAUTHENTICATED", failure: result });
          return;
        }
      } else {
        setAccess({ status: "checking" });
      }

      const result = await getSession(signal);
      if (signal.aborted) return;
      if (!result.ok) {
        const prefix = operation.type === "login" ? "No se pudo confirmar el estado de acceso. " : "";
        setAccess(recoveringChange ? { ...recovery, message: recovery.message + " " + result.message }
          : { status: "recovery", message: prefix + result.message });
      } else {
        const { status } = result.data;
        restricted = status === "PASSWORD_CHANGE_REQUIRED";
        if (recoveringChange && status === "UNAUTHENTICATED") setAccess({ status, notice: "uncertain" });
        else if (recoveringChange && status === "PASSWORD_CHANGE_REQUIRED") setAccess({ status, unconfirmed: true });
        else setAccess({ status });
        recoveringChange = false;
      }
    } finally {
      if (active === controller) active = undefined;
    }
  }

  function cancel() {
    restricted = false;
    active?.abort();
    active = undefined;
  }

  return { run, cancel };
}
