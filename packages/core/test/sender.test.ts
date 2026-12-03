import "./dom.ts";
import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { type ConsentPayload, createSender } from "../src/sender.ts";

const p: ConsentPayload = {
  anonymousId: "a",
  action: "accept_all",
  method: "banner",
  choices: { necessary: true },
  policyVersion: "1",
  locale: "fr",
};
const res = (status: number) =>
  (async () => new Response("", { status })) as unknown as typeof fetch;
const queue = () => JSON.parse(sessionStorage.getItem("oknod:queue") ?? "[]");
let warn: ReturnType<typeof spyOn>;
beforeEach(() => {
  sessionStorage.clear();
  warn = spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

test("failed send is queued, flush with 200 empties the queue", async () => {
  await createSender("/api", res(500)).send(p);
  expect(queue()).toEqual([{ p, attempts: 1 }]);
  await createSender("/api", res(200)).flush();
  expect(queue()).toEqual([]);
});

test("send posts with the expected options", async () => {
  const f = mock(res(200));
  await createSender("/api", f as unknown as typeof fetch).send(p);
  const [url, opts] = f.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("/api/consent");
  expect(opts).toMatchObject({
    method: "POST",
    keepalive: true,
    credentials: "include",
  });
});

test("proof is dropped after 3 failed attempts with one warning", async () => {
  const s = createSender("/api", (async () => {
    throw new Error("x");
  }) as unknown as typeof fetch);
  await s.send(p);
  await s.flush();
  expect(queue()[0].attempts).toBe(2);
  expect(warn).not.toHaveBeenCalled();
  await s.flush();
  expect(queue()).toEqual([]);
  expect(warn).toHaveBeenCalledTimes(1);
});

test("429 is queued like a 5xx, 400 is dropped", async () => {
  await createSender("/api", res(429)).send(p);
  expect(queue().length).toBe(1);
  sessionStorage.clear();
  expect(warn).not.toHaveBeenCalled();
  await createSender("/api", res(400)).send(p);
  expect(queue()).toEqual([]);
  expect(warn).toHaveBeenCalledTimes(1);
});

test("enqueue starts at attempts 0, so 3 real tries remain", async () => {
  createSender("/api", res(500)).enqueue(p);
  expect(queue()).toEqual([{ p, attempts: 0 }]);
  const s = createSender("/api", res(500));
  await s.flush();
  await s.flush();
  expect(queue()[0].attempts).toBe(2);
  await s.flush();
  expect(queue()).toEqual([]);
});

test("enqueue posts directly when sessionStorage.setItem throws", () => {
  const f = mock(res(200));
  const real = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: () => null,
      setItem: () => {
        throw new Error("full");
      },
    },
  });
  try {
    createSender("/api", f as unknown as typeof fetch).enqueue(p);
  } finally {
    if (real) Object.defineProperty(globalThis, "sessionStorage", real);
    else delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  }
  expect(f).toHaveBeenCalledTimes(1);
});

test("no endpoint: no fetch call", async () => {
  const f = mock(res(200));
  const s = createSender(undefined, f as unknown as typeof fetch);
  await s.send(p);
  await s.flush();
  expect(f).not.toHaveBeenCalled();
});

test("a send failing during an in-flight flush keeps both proofs", async () => {
  await createSender("/api", res(500)).send({ ...p, anonymousId: "old" });
  let release = () => {};
  const gate = new Promise<void>((r) => {
    release = r;
  });
  // flush's fetch (for "old") stays pending; send's fetch fails immediately
  const f = (async (_u: string, o: RequestInit) => {
    if (JSON.parse(String(o.body)).anonymousId === "old") await gate;
    return new Response("", { status: 500 });
  }) as unknown as typeof fetch;
  const s = createSender("/api", f);
  const flushing = s.flush();
  await s.send({ ...p, anonymousId: "new" }); // saves while flush is mid-loop
  release();
  await flushing;
  expect(queue().map((i: { p: ConsentPayload }) => i.p.anonymousId)).toEqual([
    "old",
    "new",
  ]);
});

test("4xx is dropped at once with one warning, 5xx and network errors are queued", async () => {
  await createSender("/api", res(400)).send(p);
  expect(queue()).toEqual([]);
  expect(warn).toHaveBeenCalledTimes(1);
  await createSender("/api", res(503)).send(p);
  expect(queue().length).toBe(1);
  // a queued proof that now gets a 4xx is dropped by flush, not retried
  await createSender("/api", res(409)).flush();
  expect(queue()).toEqual([]);
  expect(warn).toHaveBeenCalledTimes(2);
});
