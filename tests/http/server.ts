import { execFileSync } from "node:child_process";
import { createServer } from "node:https";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { prepare } from "./setup";

async function serve() {
  if (!process.send || !existsSync(".next/BUILD_ID")) throw new Error();
  process.exitCode = 11;
  const gitSSL = "C:/Program Files/Git/usr/bin/openssl.exe";
  const pem = execFileSync(existsSync(gitSSL) ? gitSSL : "openssl", [
    "req", "-config", "/dev/null", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1",
    "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", "-", "-out", "-",
  ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const cert = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/)?.[0];
  if (!cert) throw new Error();
  const hostname = "127.0.0.1";
  process.exitCode = 12;
  const { pool, env } = await prepare("https://" + hostname);
  process.env.GREEN_TIME_HTTP_TEST = "1";
  process.exitCode = 13;
  const server = createServer({ key: pem, cert });
  server.listen(0, hostname);
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error();
  const { port } = address;
  const origin = "https://" + hostname + ":" + port;
  process.env.BETTER_AUTH_URL = origin;
  process.exitCode = 14;
  const next = (await import("next")).default;
  const app = next({ dev: false, hostname, port });
  process.exitCode = 15;
  await app.prepare();
  process.exitCode = 16;
  if (process.env.DATABASE_URL !== env.DATABASE_URL || process.env.BETTER_AUTH_SECRET !== env.BETTER_AUTH_SECRET ||
      process.env.BETTER_AUTH_URL !== origin || process.env.BETTER_AUTH_SECRETS) throw new Error();
  if (Reflect.get(globalThis, "greenTimePool") !== pool) throw new Error();
  const handle = app.getRequestHandler();
  server.on("request", (req, res) => {
    if (req.headers.host !== hostname + ":" + port) return res.writeHead(403).end();
    void handle(req, res);
  });
  process.once("message", async () => {
    server.closeAllConnections();
    server.close();
    await app.close();
    await pool.end();
    process.exit(0);
  });
  process.send({ origin, cert });
}

process.once("disconnect", () => process.exit(1));
serve().catch(() => process.exit(process.exitCode ?? 1));
