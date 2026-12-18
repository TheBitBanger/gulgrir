// The timers both apps share: docs/system/time-tracking/design.md.
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Hono } from "hono";
import { z } from "zod";
import { changeTimers, readTimers } from "./db/timers.ts";
import { isJson, type SignedIn } from "./sign-in.ts";
import type { TimerAction } from "./timers-state.ts";

const ACTIONS: TimerAction[] = ["start", "stop"];

const Press = z.object({ item: z.int().positive() });

export function timersRoutes(db: NodePgDatabase): Hono<SignedIn> {
  const app = new Hono<SignedIn>();

  app.get("/api/timers", async (c) => c.json(await readTimers(db, c.get("userId"))));

  for (const action of ACTIONS) {
    app.post(`/api/timers/${action}`, async (c) => {
      if (!isJson(c)) return c.json({ error: "Send the item as application/json." }, 415);
      const body = Press.safeParse(await c.req.json().catch(() => undefined));
      if (!body.success) return c.json({ error: "Send an item, as its whole number." }, 400);

      const state = await changeTimers(db, c.get("userId"), action, body.data.item);
      return state ? c.json(state) : c.json({ error: "That item doesn't exist." }, 404);
    });
  }

  return app;
}
