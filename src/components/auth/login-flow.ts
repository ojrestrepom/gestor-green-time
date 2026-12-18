import type { Dispatch, SetStateAction } from "react";
import { getSession, signIn, signOut, type AuthFailure } from "@/services/auth.service";
import type { SignInInput } from "@/validators/auth.validation";
import type { SessionState } from "./SessionStatus";

export type Access = SessionState
  | { status: "UNAUTHENTICATED"; failure?: AuthFailure; pending?: boolean }
  | { status: "DENIED"; failure?: AuthFailure; pending?: boolean };

type Operation = { type: "check" } | { type: "logout" }
  | { type: "login"; input: SignInInput; clear: () => void };

export function createLoginFlow(setAccess: Dispatch<SetStateAction<Access>>) {
  let active: AbortController | undefined;

  async function run(operation: Operation) {
    if (active) return;
    const controller = new AbortController();
    active = controller;
    const { signal } = controller;
    try {
      if (operation.type === "logout") {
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
        setAccess({ status: "recovery", message: prefix + result.message });
      } else {
        setAccess({ status: result.data.status });
      }
    } finally {
      if (active === controller) active = undefined;
    }
  }

  function cancel() {
    active?.abort();
    active = undefined;
  }

  return { run, cancel };
}
