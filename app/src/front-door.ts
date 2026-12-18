// Passes every request through to Django untouched, except /healthz and the paths the new app
// serves (decision 0005).
import { createServer, type RequestListener, request, type Server } from "node:http";
import { checkConfig } from "./config.ts";
import { createNewApp } from "./new-app.ts";

const NEW_APP_PATHS = /^\/(sign-in$|timers$|assets\/|api\/)/;

export function createFrontDoor(djangoOrigin: string, newApp?: RequestListener): Server {
  const { hostname, port } = new URL(djangoOrigin);

  return createServer((req, res) => {
    if (req.method === "GET" && req.url === "/healthz") {
      const probe = request({ hostname, port, path: "/login/" }, (answer) => {
        answer.resume();
        const status = answer.statusCode ?? 500;
        res.writeHead(status < 500 ? 200 : 503, { "content-type": "text/plain" });
        res.end(status < 500 ? "ok\n" : `django answered ${status}\n`);
      });
      probe.on("error", (error) => {
        res.writeHead(503, { "content-type": "text/plain" });
        res.end(`django is down: ${error.message}\n`);
      });
      probe.end();
      return;
    }
    if (newApp && NEW_APP_PATHS.test(req.url?.split("?")[0] ?? "")) {
      newApp(req, res);
      return;
    }

    // Raw headers keep the client's Host, duplicates and order; Node adds no Host of its own.
    const headers = req.headers["x-forwarded-proto"]
      ? req.rawHeaders
      : [...req.rawHeaders, "X-Forwarded-Proto", "http"];
    const upstream = request(
      { hostname, port, method: req.method, path: req.url, headers },
      (answer) => {
        res.writeHead(answer.statusCode ?? 502, answer.statusMessage, answer.rawHeaders);
        answer.pipe(res);
      },
    );
    upstream.on("error", () => {
      if (res.headersSent) res.destroy();
      else res.writeHead(502).end();
    });
    req.pipe(upstream);
  });
}

if (import.meta.main) {
  // As PID 1, Node ignores SIGTERM unless it handles it.
  process.once("SIGTERM", () => process.exit(0));

  const [listenPort, djangoOrigin = ""] = process.argv.slice(2);
  const { ok, report, djangoEnv: settings } = checkConfig(process.env);
  if (!ok) {
    console.error(report.join("\n"));
    process.exit(1);
  }
  const server = createFrontDoor(djangoOrigin, (req, res) => newApp(req, res));
  const newApp = await createNewApp(server, settings);
  server.listen(Number(listenPort), () =>
    console.error(`Front door listening on ${listenPort}, passing through to ${djangoOrigin}`),
  );
}
