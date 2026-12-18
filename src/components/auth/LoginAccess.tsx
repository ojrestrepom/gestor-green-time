"use client";

import { useEffect, useRef, useState } from "react";
import { LoginForm } from "./LoginForm";
import { SessionStatus } from "./SessionStatus";
import { createLoginFlow, type Access } from "./login-flow";

export function LoginAccess() {
  const [access, setAccess] = useState<Access>({ status: "checking" });
  const [{ run, cancel }] = useState(() => createLoginFlow(setAccess));

  useEffect(() => {
    // El montaje de comprobación de Strict Mode se desmonta antes de la microtarea.
    let mounted = true;
    queueMicrotask(() => {
      if (mounted) void run({ type: "check" });
    });
    return () => {
      mounted = false;
      cancel();
    };
  }, [run, cancel]);

  const heading = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (access.status === "AUTHENTICATED") {
      window.location.replace("/home");
      return;
    }
    if (access.status !== "checking") heading.current?.querySelector("h1")?.focus();
  }, [access.status]);

  return (
    <div ref={heading}>
      {access.status === "UNAUTHENTICATED" || access.status === "DENIED" ? (
        <LoginForm
          notice={access.status === "UNAUTHENTICATED" ? access.notice : undefined}
          denied={access.status === "DENIED"}
          failure={access.failure}
          processing={access.pending}
          onLogin={(input, clear) => void run({ type: "login", input, clear })}
        />
      ) : (
        <SessionStatus
          state={access}
          onCheck={() => void run({ type: "check" })}
          onChangePassword={(input, clear) => void run({ type: "change", input, clear })}
          onLogout={() => void run({ type: "logout" })}
        />
      )}
    </div>
  );
}
