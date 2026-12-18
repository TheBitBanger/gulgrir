import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createNewApp } from "../src/new-app.ts";

const LIMIT = 65_536;

const server = createServer();
let origin: string;

beforeAll(async () => {
  // Without a database or built screens the app logs a line for each; keep them out of the output.
  vi.spyOn(console, "error").mockImplementation(() => {});
  const newApp = await createNewApp(server, {
    GULGRIR_DEBUG: "false",
    GULGRIR_SECRET_KEY: "not-a-secret-only-a-test-fixture",
    GULGRIR_DB_HOST: "127.0.0.1",
    GULGRIR_DB_PORT: "1", // Nothing listens here, and no request below gets as far as a query.
  });
  server.on("request", newApp);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise((done) => server.close(done)));

describe("refuses an API request over 64 KB (SYS-V18)", () => {
  const declared = (body: string) => body;
  // fetch sends a stream in chunks, with no Content-Length.
  const undeclared = (body: string) => new Blob([body]).stream();

  // `otherwise` is the answer to a body that is not JSON once its size is accepted.
  describe.each([
    { path: "/api/session", otherwise: 400 },
    { path: "/api/no-such-route", otherwise: 404 },
  ])("on $path", ({ path, otherwise }) => {
    describe.each([
      { length: "a declared length", encode: declared },
      { length: "no declared length", encode: undeclared },
    ])("with $length", ({ encode }) => {
      const post = (size: number) => {
        const init = {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: encode("x".repeat(size)),
          duplex: "half", // fetch requires it for a stream; TypeScript's DOM types lack it.
        };
        return fetch(origin + path, init);
      };

      it("413 for one byte over", async () => {
        const res = await post(LIMIT + 1);

        expect(res.status).toBe(413);
        expect(await res.json()).toEqual({
          error: "The request is larger than the server accepts.",
        });
      });

      it("accepts exactly 64 KB", async () => {
        expect((await post(LIMIT)).status).toBe(otherwise);
      });
    });
  });
});
