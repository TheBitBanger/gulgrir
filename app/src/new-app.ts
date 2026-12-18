// What the new app itself serves: its screens and its API.
import type { RequestListener, Server } from "node:http";
import { join } from "node:path";
import { getRequestListener } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import type { Env } from "./config.ts";
import { cleanSessionsDaily, findUser, saveSession } from "./db/accounts.ts";
import { connect } from "./db/connect.ts";
import { signInRoutes } from "./sign-in.ts";

const APP = join(import.meta.dirname, "..");
const BUILT = join(APP, "dist/web");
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

  const app = new Hono();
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
      secretKey: settings.GULGRIR_SECRET_KEY as string, // The configuration check requires it.
      findUser: (username) => findUser(db, username),
      saveSession: (session) => saveSession(db, session),
    }),
  );
  const api = getRequestListener(app.fetch);
  if (settings.GULGRIR_DEBUG === "true" && hasVite()) {
    const live = await liveScreens(server);
    return (req, res) => (req.url?.startsWith("/api/") ? api : live)(req, res);
  }

  // HTTPS belongs to the install's proxy, so the app must not demand it for the whole host.
  app.use(secureHeaders({ strictTransportSecurity: false, xFrameOptions: "DENY" }));
  app.get(
    "/sign-in",
    serveStatic({
      path: join(BUILT, "sign-in.html"),
      // A page kept across an upgrade would name assets that are gone.
      onFound: (_, c) => c.header("cache-control", "no-cache"),
    }),
  );
  app.get("/assets/*", serveStatic({ root: BUILT }));
  return api;
}
