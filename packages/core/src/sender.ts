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
const save = (q: Item[]) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(q));
  } catch {}
};

export function createSender(
  endpoint: string | undefined,
  fetchImpl: typeof fetch = fetch,
) {
  const post = async (p: ConsentPayload): Promise<boolean> => {
    try {
      return (
        await fetchImpl(`${endpoint}/consent`, {
          method: "POST",
          keepalive: true,
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(p),
        })
      ).ok;
    } catch {
      return false;
    }
  };
  return {
    async send(p: ConsentPayload): Promise<void> {
      if (endpoint && !(await post(p))) save([...load(), { p, attempts: 1 }]);
    },
    async flush(): Promise<void> {
      if (!endpoint) return;
      const snap = load();
      const left: Item[] = [];
      for (const it of snap) {
        if (await post(it.p)) continue;
        if (++it.attempts >= 3)
          console.warn("oknod: proof dropped after 3 failed attempts");
        else left.push(it);
      }
      // keep proofs queued by a concurrent send(); assumes the queue only grows during a flush
      save([...left, ...load().slice(snap.length)]);
    },
  };
}
