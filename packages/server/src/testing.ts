import { describe, expect, test } from "bun:test";
import { generateKeyPair, importSigningKey } from "./keys.ts";
import { signProof, verifyProof } from "./sign.ts";
import type { OknodStorage, Proof, UnsignedProof } from "./types.ts";

/**
 * Contract every OknodStorage adapter must pass.
 * `make` must return a clean, empty store for each test.
 */
export function runStorageContract(
  name: string,
  make: () => Promise<OknodStorage>,
): void {
  describe(`OknodStorage contract: ${name}`, () => {
    const setup = async () => {
      const kp = await generateKeyPair();
      const key = await importSigningKey(kp.privateKeyPkcs8);
      const mk = (o: Partial<UnsignedProof> & { id: string }): Promise<Proof> =>
        signProof(
          {
            kind: "cookies",
            subjectId: "s1",
            subjectType: "anonymous",
            documentId: "cookies",
            documentVersion: "1",
            documentHash: null,
            action: "custom",
            choices: { necessary: true, analytics: false },
            method: "banner",
            locale: "fr",
            userAgent: null,
            ipHash: null,
            createdAt: "2026-12-03T10:00:00.000Z",
            ...o,
          },
          key,
        );
      return {
        storage: await make(),
        mk,
        keys: { [kp.keyId]: kp.publicKeySpki },
      };
    };

    test("isolates subjects and orders newest first", async () => {
      const { storage, mk } = await setup();
      await storage.insert(
        await mk({ id: "old", createdAt: "2026-12-03T10:00:00.000Z" }),
      );
      await storage.insert(
        await mk({ id: "new", createdAt: "2026-12-03T10:00:00.050Z" }),
      );
      await storage.insert(
        await mk({ id: "mid", createdAt: "2026-12-03T10:00:00.020Z" }),
      );
      await storage.insert(await mk({ id: "other", subjectId: "s2" }));
      expect(
        (await storage.list({ subjectId: "s1" })).map((p) => p.id),
      ).toEqual(["new", "mid", "old"]);
      expect(
        (await storage.list({ subjectId: "s2" })).map((p) => p.id),
      ).toEqual(["other"]);
      expect(await storage.list({ subjectId: "nobody" })).toEqual([]);
    });

    test("filters by documentId", async () => {
      const { storage, mk } = await setup();
      await storage.insert(await mk({ id: "c" }));
      await storage.insert(
        await mk({
          id: "t",
          kind: "document",
          documentId: "terms",
          choices: null,
          action: "accept",
          method: "checkbox",
        }),
      );
      await storage.insert(
        await mk({
          id: "t2",
          subjectId: "s2",
          kind: "document",
          documentId: "terms",
          choices: null,
          action: "accept",
          method: "checkbox",
        }),
      );
      expect(
        (await storage.list({ subjectId: "s1", documentId: "terms" })).map(
          (p) => p.id,
        ),
      ).toEqual(["t"]);
    });

    test("filters by subjectType", async () => {
      const { storage, mk } = await setup();
      await storage.insert(await mk({ id: "a", subjectType: "anonymous" }));
      await storage.insert(await mk({ id: "u", subjectType: "user" }));
      const ids = async (subjectType?: "user" | "anonymous") =>
        (await storage.list({ subjectId: "s1", subjectType }))
          .map((p) => p.id)
          .sort();
      expect(await ids("user")).toEqual(["u"]);
      expect(await ids("anonymous")).toEqual(["a"]);
      expect(await ids()).toEqual(["a", "u"]);
    });

    test("subjectType filter applies before limit", async () => {
      const { storage, mk } = await setup();
      await storage.insert(
        await mk({
          id: "u",
          subjectType: "user",
          createdAt: "2026-12-03T10:00:00.000Z",
        }),
      );
      await storage.insert(
        await mk({
          id: "a",
          subjectType: "anonymous",
          createdAt: "2026-12-03T10:00:01.000Z",
        }),
      );
      const got = await storage.list({
        subjectId: "s1",
        subjectType: "user",
        limit: 1,
      });
      expect(got.map((p) => p.id)).toEqual(["u"]);
    });

    test("defaults to a limit of 100", async () => {
      const { storage, mk } = await setup();
      const base = Date.parse("2026-12-03T10:00:00.000Z");
      for (let i = 0; i < 101; i++) {
        await storage.insert(
          await mk({
            id: `d${i}`,
            createdAt: new Date(base + i).toISOString(),
          }),
        );
      }
      const got = await storage.list({ subjectId: "s1" });
      expect(got).toHaveLength(100);
      expect(got[0]?.id).toBe("d100");
    });

    test("respects limit", async () => {
      const { storage, mk } = await setup();
      for (let i = 0; i < 5; i++) {
        await storage.insert(
          await mk({ id: `p${i}`, createdAt: `2026-12-03T10:00:00.0${i}0Z` }),
        );
      }
      expect(
        (await storage.list({ subjectId: "s1", limit: 2 })).map((p) => p.id),
      ).toEqual(["p4", "p3"]);
    });

    test("round trips exactly and stays verifiable", async () => {
      const { storage, mk, keys } = await setup();
      const withChoices = await mk({
        id: "a",
        createdAt: "2026-12-03T10:00:00.010Z",
      });
      const nullChoices = await mk({
        id: "b",
        createdAt: "2026-12-03T10:00:00.020Z",
        kind: "document",
        documentId: "terms",
        documentHash: "ab".repeat(32),
        action: "accept",
        choices: null,
        method: "checkbox",
        locale: "en",
        userAgent: "UA",
        ipHash: "h",
      });
      await storage.insert(withChoices);
      await storage.insert(nullChoices);
      const [b, a] = await storage.list({ subjectId: "s1" });
      expect(a).toEqual(withChoices);
      expect(b).toEqual(nullChoices);
      expect(a?.choices).toEqual({ necessary: true, analytics: false });
      expect(b?.choices).toBeNull();
      expect(a?.documentHash).toBeNull();
      expect(await verifyProof(a as Proof, keys)).toBe(true);
      expect(await verifyProof(b as Proof, keys)).toBe(true);
    });
  });
}
