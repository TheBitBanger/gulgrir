// The timers both apps share: docs/system/time-tracking/design.md.
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Hono } from "hono";
import { z } from "zod";
import { changeTimers, keepGroup, readTimers } from "./db/timers.ts";
import { isJson, type SignedIn } from "./sign-in.ts";
import type { TimersState } from "./timers-state.ts";

const Id = z.int().positive();
const ItemPress = z.object({ item: Id });
const GroupPress = z.object({ group: Id.nullable() });

export function timersRoutes(db: NodePgDatabase): Hono<SignedIn> {
  const app = new Hono<SignedIn>();

  app.get("/api/timers", async (c) => c.json(await readTimers(db, c.get("userId"))));

  const onPress = <Body>(
    action: string,
    target: "item" | "group",
    Body: z.ZodType<Body>,
    change: (userId: number, body: Body) => Promise<TimersState | undefined>,
  ) =>
    app.post(`/api/timers/${action}`, async (c) => {
      if (!isJson(c)) return c.json({ error: `Send the ${target} as application/json.` }, 415);
      const body = Body.safeParse(await c.req.json().catch(() => undefined));
      if (!body.success) return c.json({ error: `Send the ${target} as its whole number.` }, 400);

      const state = await change(c.get("userId"), body.data);
      return state ? c.json(state) : c.json({ error: `That ${target} doesn't exist.` }, 404);
    });

  for (const action of ["start", "stop"] as const) {
    onPress(action, "item", ItemPress, (userId, { item }) =>
      changeTimers(db, userId, action, item),
    );
  }
  for (const action of ["open", "close"] as const) {
    onPress(action, "group", GroupPress, (userId, { group }) =>
      keepGroup(db, userId, group, action === "open"),
    );
  }

  return app;
}
