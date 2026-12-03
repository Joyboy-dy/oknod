import type { ConsentAction, ConsentMethod } from "./state.ts";

export interface ConsentPayload {
  anonymousId: string;
  action: ConsentAction;
  method: ConsentMethod;
  choices: Record<string, boolean>;
  policyVersion: string;
  locale: string;
}

interface Item {
  p: ConsentPayload;
  attempts: number;
}
const KEY = "oknod:queue";

const load = (): Item[] => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
};
const save = (q: Item[]): boolean => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(q));
    return true;
  } catch {
    return false;
  }
};

export function createSender(
  endpoint: string | undefined,
  fetchImpl: typeof fetch = fetch,
) {
  // true = done (stored, or a 4xx that can never succeed); false = retry later
  const post = async (p: ConsentPayload): Promise<boolean> => {
    try {
      const r = await fetchImpl(`${endpoint}/consent`, {
        method: "POST",
        keepalive: true,
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(p),
      });
      if (r.status >= 500 || r.status === 429) return false;
      if (!r.ok)
        console.warn(
          `[oknod] the server rejected a consent proof with HTTP ${r.status} and it was dropped: read the error in the response (409 means the browser and server configs differ, so import the same config on both sides).`,
        );
      return true;
    } catch {
      return false;
    }
  };
  return {
    async send(p: ConsentPayload): Promise<void> {
      if (endpoint && !(await post(p))) save([...load(), { p, attempts: 1 }]);
    },
    enqueue(p: ConsentPayload): void {
      if (endpoint && !save([...load(), { p, attempts: 0 }])) void post(p);
    },
    async flush(): Promise<void> {
      if (!endpoint) return;
      const snap = load();
      const left: Item[] = [];
      for (const it of snap) {
        if (await post(it.p)) continue;
        if (++it.attempts >= 3)
          console.warn(
            `[oknod] a consent proof was dropped after 3 failed attempts: check that POST ${endpoint}/consent is reachable and answers 201.`,
          );
        else left.push(it);
      }
      // keep proofs queued by a concurrent send(); assumes the queue only grows during a flush
      save([...left, ...load().slice(snap.length)]);
    },
  };
}
