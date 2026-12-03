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

test("no endpoint: no fetch call", async () => {
  const f = mock(res(200));
  const s = createSender(undefined, f as unknown as typeof fetch);
  await s.send(p);
  await s.flush();
  expect(f).not.toHaveBeenCalled();
});
