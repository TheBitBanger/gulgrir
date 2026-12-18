// What the new app itself serves: its screens and its API.
import type { RequestListener, Server } from "node:http";
import { join } from "node:path";
import { getRequestListener } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { causeOf } from "./cause.ts";
import type { Env } from "./config.ts";
import {
  cleanSessionsDaily,
  extendSession,
  findSession,
  findUser,
  findUserById,
  saveSession,
} from "./db/accounts.ts";
import { connect } from "./db/connect.ts";
import { SERVER_FAULT, sessionCheck, signInRoutes } from "./sign-in.ts";
import { timersRoutes } from "./timers.ts";

const APP = join(import.meta.dirname, "..");
const BUILT = join(APP, "dist/web");
const SCREENS = ["sign-in", "timers"];
const MAX_API_BODY_BYTES = 64 * 1024;

function hasVite(): boolean {
  try {
    import.meta.resolve("vite");
    return true;
  } catch {
    return false;
  }
}

// Serves the screens' sources, and hot reload on `server`'s own port.
async function liveScreens(server: Server): Promise<RequestListener> {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root: join(APP, "web"),
    // The default loader writes a temporary file that makes Node's --watch restart forever.
    configLoader: "native",
    // Keeps every path Vite adds under one the new app serves.
    base: "/assets/",
    appType: "mpa",
    // Any host, as Django allows by default; this serves only public source code.
    server: { middlewareMode: true, ws: { server }, allowedHosts: true },
  });
  return (req, res) => {
    // Vite knows a screen by its file: /sign-in is /assets/sign-in.html.
    if (!req.url?.startsWith("/assets/")) req.url = req.url?.replace(/^[^?]+/, "/assets$&.html");
    vite.middlewares(req, res);
  };
}

/** Answers the paths the front door keeps from Django. `server` is the front door's. */
export async function createNewApp(server: Server, settings: Env): Promise<RequestListener> {
  const db = connect(settings);
  cleanSessionsDaily(db);

  const secretKey = settings.GULGRIR_SECRET_KEY as string; // The configuration check requires it.

  const app = new Hono();
  app.onError((error, c) => {
    console.error(`${c.req.method} ${c.req.path} failed on the server: ${causeOf(error)}`);
    return c.json({ error: SERVER_FAULT }, 500);
  });
  // Hono runs handlers in the order they are registered, so this stays ahead of every API route.
  app.use(
    "/api/*",
    bodyLimit({
      maxSize: MAX_API_BODY_BYTES,
      onError: (c) => c.json({ error: "The request is larger than the server accepts." }, 413),
    }),
  );
  app.route(
    "/",
    signInRoutes({
      secretKey,
      findUser: (username) => findUser(db, username),
      saveSession: (session) => saveSession(db, session),
    }),
  );
  // Everything registered from here on under /api/ needs a signed-in user.
  app.use(
    "/api/*",
    sessionCheck({
      secretKey,
      findSession: (key) => findSession(db, key),
      findUserById: (id) => findUserById(db, id),
      extendSession: (key, expireDate) => extendSession(db, key, expireDate),
    }),
  );
  app.route("/", timersRoutes(db));
  const api = getRequestListener(app.fetch);
  if (settings.GULGRIR_DEBUG === "true" && hasVite()) {
    const live = await liveScreens(server);
    return (req, res) => (req.url?.startsWith("/api/") ? api : live)(req, res);
  }

  // HTTPS belongs to the install's proxy, so the app must not demand it for the whole host.
  app.use(secureHeaders({ strictTransportSecurity: false, xFrameOptions: "DENY" }));
  for (const screen of SCREENS) {
    app.get(
      `/${screen}`,
      serveStatic({
        path: join(BUILT, `${screen}.html`),
        // A page kept across an upgrade would name assets that are gone.
        onFound: (_, c) => c.header("cache-control", "no-cache"),
      }),
    );
  }
  app.get("/assets/*", serveStatic({ root: BUILT }));
  return api;
}
