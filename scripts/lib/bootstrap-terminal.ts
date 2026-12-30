import { bootstrapAdminSchema, type BootstrapAdminInput } from "../../src/validators/bootstrap.validation";
import type { BootstrapAdminResult } from "../../src/server/services/bootstrap.service";

type Terminal = Pick<NodeJS.ReadStream, "isTTY" | "isRaw" | "setRawMode" | "on" | "off" | "pause" |
  "resume" | "setEncoding" | "readable" | "readableFlowing">;
type Output = Pick<NodeJS.WriteStream, "isTTY" | "write">;
export const cancelled = new Error("Cancelado");

export async function withPrivateInput<T>(
  input: Terminal, output: Output, read: (line: (label: string, hidden?: boolean) => Promise<string>) => Promise<T>,
) {
  const wasRaw = input.isRaw;
  const paused = input.readableFlowing !== true;
  let rejectLine: ((reason: Error) => void) | undefined;
  const cancel = () => rejectLine?.(cancelled);
  const fail = () => rejectLine?.(new Error("Entrada interrumpida."));
  const signals = ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"] as const;

  function line(label: string, hidden = false) {
    return new Promise<string>((resolve, reject) => {
      if (!input.readable || !input.isRaw) throw new Error();
      const chars: string[] = [];
      function data(chunk: string) {
        try {
          for (const char of chunk) {
            if (char === "\r" || char === "\n") {
              input.off("data", data);
              output.write("\n");
              resolve(chars.join(""));
              return;
            }
            if ("\u0003\u0004\u001a\u001b".includes(char)) return cancel();
            if (char === "\b" || char === "\u007f") {
              if (chars.pop() && !hidden) output.write("\b \b");
              continue;
            }
            if (/\p{Cc}/u.test(char) || chars.length >= 512) return fail();
            chars.push(char);
            if (!hidden) output.write(char);
          }
        } catch {
          fail();
        }
      }
      rejectLine = error => {
        input.off("data", data);
        reject(error);
      };
      output.write(label);
      input.on("data", data);
      input.resume();
    });
  }

  try {
    input.setRawMode(true);
    if (!input.isRaw) throw new Error();
    input.setEncoding("utf8");
    input.on("end", fail).on("close", fail).on("error", fail);
    for (const signal of signals) process.on(signal, cancel);
    return await read(line);
  } finally {
    for (const signal of signals) process.off(signal, cancel);
    input.off("end", fail).off("close", fail).off("error", fail);
    if (paused) input.pause();
    input.setRawMode(wasRaw);
  }
}

function prompt(input: Terminal, output: Output, target: "DEV" | "PROD") {
  return withPrivateInput(input, output, async line => {
    const firstName = await line("Nombres: ");
    const lastName = await line("Apellidos: ");
    const email = await line("Correo: ");
    const phone = await line("Teléfono (opcional): ");
    const jobTitle = await line("Cargo (opcional): ");
    const password = await line("Contraseña definitiva (oculta): ", true);
    const confirmation = await line("Confirmar contraseña (oculta): ", true);
    if (password !== confirmation) throw new Error();
    const parsed = bootstrapAdminSchema.safeParse({
      firstName, lastName, email, phone: phone.trim() || undefined, jobTitle: jobTitle.trim() || undefined, password,
    });
    if (!parsed.success) throw new Error();
    output.write(target + " · Una cuenta activa · SYSTEM_ADMIN · Sin inicio de sesión automático\n");
    if (await line("Escriba INICIALIZAR para confirmar: ") !== "INICIALIZAR") throw cancelled;
    return parsed.data;
  });
}

export async function runBootstrapTerminal(
  args: string[], input: Terminal, output: Output, preflight: () => Promise<void>,
  bootstrap: (input: BootstrapAdminInput) => Promise<BootstrapAdminResult>, target: "DEV" | "PROD" = "DEV",
) {
  let submitted = false;
  try {
    if (args.length || !input.isTTY || !output.isTTY || typeof input.setRawMode !== "function") {
      output.write("Se requiere una terminal interactiva sin argumentos.\n");
      return 1;
    }
    output.write("Inicialización única del primer administrador de Gestor Green Time.\n");
    await preflight();
    output.write(target === "PROD" ? "PROD verificado · 127.0.0.1:5432 · green_time · green_time_prod_owner · public\n" : "DEV verificado · localhost:5432 · green_time_dev · green_time_app · public\n");
    const data = await prompt(input, output, target);
    submitted = true;
    const result = await bootstrap(data);
    output.write(target === "PROD" ? "Inicialización satisfactoria.\n" : "Inicialización satisfactoria.\n" + result.userId + "\n" +
      result.firstName + " " + result.lastName + "\n" + result.email + "\nSYSTEM_ADMIN\n");
    return 0;
  } catch (error) {
    if (error === cancelled) {
      output.write("\nInicialización cancelada.\n");
      return 130;
    }
    output.write(submitted
      ? "\nNo se pudo confirmar la inicialización. Compruebe el estado persistido antes de volver a ejecutar.\n"
      : "\nInicialización no disponible. Revise el entorno, el catálogo y los datos introducidos.\n");
    return 1;
  }
}
