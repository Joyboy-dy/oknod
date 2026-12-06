import {
  type ConsentPayload,
  normalizeConfig,
  type OknodConfig,
} from "@oknod/core";
import { readConsent, uuidv7 } from "@oknod/core/server";
import { hashDocuments } from "./documents.ts";
import { importSigningKey, unb64 } from "./keys.ts";
import { signProof, verifyProof } from "./sign.ts";
import type { OknodStorage, Proof, UnsignedProof } from "./types.ts";
import {
  decodeToken,
  OknodBadRequest,
  OknodMethodNotAllowed,
  OknodVersionMismatch,
  truncateIp,
} from "./validate.ts";

export interface OknodServerOptions {
  config: OknodConfig;
  storage: OknodStorage;
  /** PKCS8 base64 (OKNOD_SIGNING_KEY) */
  signingKey: string;
  previousPublicKeys?: Record<string, string>;
  basePath?: string;
  getSubject?: (req: Request) => Promise<string | null> | string | null;
  rateLimit?: (req: Request) => Promise<boolean> | boolean;
  hashIp?: boolean;
}
export interface RecordAcceptanceArgs {
  subjectId: string;
  token: string;
  /** Source of userAgent and ipHash. Wins over `headers` when both are given. */
  request?: Request;
  /** Used when there is no Request, e.g. in a Better Auth database hook. */
  headers?: Headers | Record<string, string>;
}
export interface PendingDocument {
  documentId: string;
  /** Current version, the one to accept. */
  version: string;
}
export interface OknodServer {
  handler(req: Request): Promise<Response>;
  recordAcceptance(args: RecordAcceptanceArgs): Promise<Proof[]>;
  /**
   * Validate acceptance tokens exactly like `recordAcceptance`, without storing anything.
   * Throws `OknodBadRequest` when a document in `opts.require` is covered by no token.
   * Call it before creating the account, then `recordAcceptance` after.
   */
  checkAcceptance(tokens: string[], opts?: { require?: string[] }): void;
  /**
   * Newest proof for the subject and document, as stored: it may be a `withdraw`
   * or an old version. Check it before treating the subject as consenting:
   * `last?.action === "accept" && last.documentVersion === currentVersion`.
   */
  latest(subjectId: string, documentId: string): Promise<Proof | null>;
  /**
   * Documents of `opts.require` the user still has to accept: the newest user proof
   * is missing, a `withdraw`, or for an older version. Throws `OknodBadRequest`
   * on an unknown document id or a marketing document (it is refusable, never required).
   */
  pendingAcceptance(
    subjectId: string,
    opts: { require: string[] },
  ): Promise<PendingDocument[]>;
  verify(p: Proof): Promise<boolean>;
  publicKeys(): Record<string, string>;
}

const MAX_BODY = 4096;
const json = (status: number, body: unknown, h: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...h },
  });
// Answers that depend on the session cookie must not be cached or shared.
const PRIVATE = { "cache-control": "private, no-store" };
const err = (status: number, error: string) => json(status, { error });
const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

export async function createOknodServer(
  o: OknodServerOptions,
): Promise<OknodServer> {
  const config = normalizeConfig(o.config);
  const hashes = await hashDocuments(config.documents);
  const key = await importSigningKey(o.signingKey);
  const keys = { ...o.previousPublicKeys, [key.keyId]: key.publicKeySpki };
  const base = (o.basePath ?? "/api/oknod").replace(/\/$/, "");
  const { storage } = o;
  const categories = Object.keys(config.categories);
  const hmacKey = o.hashIp
    ? await crypto.subtle.importKey(
        "raw",
        await crypto.subtle.digest("SHA-256", unb64(o.signingKey)),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
      )
    : null;

  async function ipHashOf(h?: Headers): Promise<string | null> {
    const first = h?.get("x-forwarded-for")?.split(",")[0]?.trim();
    const ip = hmacKey && first ? truncateIp(first) : null;
    return ip && hmacKey
      ? hex(
          await crypto.subtle.sign(
            "HMAC",
            hmacKey,
            new TextEncoder().encode(ip),
          ),
        )
      : null;
  }

  // The only place userAgent and ipHash are read, from a Request's headers or from bare headers.
  async function store(
    h: Headers | undefined,
    p: Pick<
      UnsignedProof,
      | "kind"
      | "subjectId"
      | "subjectType"
      | "documentId"
      | "documentVersion"
      | "documentHash"
      | "action"
      | "choices"
      | "method"
      | "locale"
    >,
  ): Promise<Proof> {
    const proof = await signProof(
      {
        ...p,
        id: uuidv7(),
        userAgent: h?.get("user-agent")?.slice(0, 256) ?? null,
        ipHash: await ipHashOf(h),
        createdAt: new Date().toISOString(),
      },
      key,
    );
    await storage.insert(proof);
    return proof;
  }

  const fullChoices = (c: Record<string, boolean>) =>
    Object.fromEntries(
      categories.map((k) => [
        k,
        k === "necessary" || (Object.hasOwn(c, k) && c[k] === true),
      ]),
    );

  /** Decode and validate a token against the config. Stores nothing. */
  function parseToken(token: string) {
    const t = decodeToken(token);
    if (
      t.d.length < 1 ||
      t.d.length > 20 ||
      (t.m !== "checkbox" && t.m !== "implicit_continue") ||
      (t.l !== undefined && (typeof t.l !== "string" || t.l.length > 16))
    )
      throw new OknodBadRequest(
        "[oknod] the acceptance token is invalid (1 to 20 documents, method checkbox or implicit_continue, locale up to 16 characters): build it with encodeAcceptanceToken.",
      );
    const seen = new Set<string>();
    for (const e of t.d) {
      const [id, version] = Array.isArray(e) ? e : [];
      if (
        typeof id !== "string" ||
        typeof version !== "string" ||
        !Object.hasOwn(config.documents, id) ||
        seen.has(id)
      )
        throw new OknodBadRequest(
          "[oknod] the acceptance token lists an unknown or repeated document: declare every document in the config shared by the browser and the server, and list each one once.",
        );
      seen.add(id);
      const doc = config.documents[id];
      if (doc?.version !== version)
        throw new OknodVersionMismatch(
          `[oknod] document "${id}" has version "${version}" in the token but "${doc?.version}" on the server: import the same config in the browser and the server, then reload the page.`,
        );
      if (doc.type === "marketing" && t.m === "implicit_continue")
        throw new OknodMethodNotAllowed(
          `[oknod] marketing document "${id}" cannot be accepted implicitly: give it its own optional checkbox (mode "checkbox").`,
        );
    }
    // Spec §8: marketing consent is its own box, never bundled with another document.
    if (
      t.d.length > 1 &&
      t.d.some((e) => config.documents[e[0]]?.type === "marketing")
    )
      throw new OknodBadRequest(
        "[oknod] a marketing document shares a token with other documents: give it its own optional checkbox, so it gets its own token.",
      );
    return t;
  }

  function checkAcceptance(
    tokens: string[],
    opts?: { require?: string[] },
  ): void {
    const covered = new Set(
      tokens.flatMap((x) => parseToken(x).d.map((e) => e[0])),
    );
    const missing = (opts?.require ?? []).filter((id) => !covered.has(id));
    if (missing.length)
      throw new OknodBadRequest(
        `[oknod] no acceptance token covers ${missing.map((id) => `"${id}"`).join(", ")}: render <oknod-policy document="..."> for each required document and pass every oknod_acceptance value.`,
      );
  }

  async function recordAcceptance(a: RecordAcceptanceArgs): Promise<Proof[]> {
    const t = parseToken(a.token);
    const h = a.request?.headers ?? (a.headers && new Headers(a.headers));
    // Append-only, no rollback: a storage failure part-way can leave earlier entries stored.
    const out: Proof[] = [];
    for (const [id, version] of t.d)
      out.push(
        await store(h, {
          kind: "document",
          subjectId: a.subjectId,
          subjectType: "user",
          documentId: id,
          documentVersion: version,
          documentHash: hashes[id] ?? null,
          action: "accept",
          choices: null,
          method: t.m,
          locale: t.l ?? null,
        }),
      );
    return out;
  }

  const latest = async (subjectId: string, documentId: string) =>
    (
      await storage.list({
        subjectId,
        subjectType: "user",
        documentId,
        limit: 1,
      })
    )[0] ?? null;

  async function pendingAcceptance(
    subjectId: string,
    opts: { require: string[] },
  ): Promise<PendingDocument[]> {
    const ids = [...new Set(opts.require)];
    const unknown = ids.filter((id) => !Object.hasOwn(config.documents, id));
    if (unknown.length)
      throw new OknodBadRequest(
        `[oknod] pendingAcceptance got unknown document ${unknown.map((id) => `"${id}"`).join(", ")}: list only ids declared in config.documents.`,
      );
    const m = ids.find((id) => config.documents[id]?.type === "marketing");
    if (m)
      throw new OknodBadRequest(
        `[oknod] pendingAcceptance got marketing document "${m}": it must stay refusable, so it cannot be required. Remove it from require.`,
      );
    const out = await Promise.all(
      ids.map(async (id) => {
        const version = config.documents[id]?.version ?? "";
        const last = await latest(subjectId, id);
        return last?.action === "accept" && last.documentVersion === version
          ? null
          : { documentId: id, version };
      }),
    );
    return out.filter((x) => x !== null);
  }

  // Non-numeric content-length -> 400. The body is read incrementally and
  // cancelled as soon as it exceeds MAX_BODY, whatever the header says.
  async function readBody(req: Request): Promise<Record<string, unknown>> {
    const cl = req.headers.get("content-length");
    if (cl !== null) {
      if (!/^\d+$/.test(cl)) throw err(400, "invalid_content_length");
      if (Number(cl) > MAX_BODY) throw err(413, "payload_too_large");
    }
    const chunks: Uint8Array[] = [];
    let total = 0;
    const reader = req.body?.getReader();
    for (;;) {
      const r = await reader?.read();
      if (!r || r.done) break;
      total += r.value.byteLength;
      if (total > MAX_BODY) {
        await reader?.cancel().catch(() => {});
        throw err(413, "payload_too_large");
      }
      chunks.push(r.value);
    }
    const bytes = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      bytes.set(c, off);
      off += c.byteLength;
    }
    try {
      const b = JSON.parse(new TextDecoder().decode(bytes));
      if (isObj(b)) return b;
    } catch {}
    throw err(400, "invalid_json");
  }

  async function consent(req: Request, user: string | null): Promise<Response> {
    const b = await readBody(req);
    const { anonymousId, action, method, choices, policyVersion, locale } = b;
    if (
      typeof anonymousId !== "string" ||
      !anonymousId ||
      anonymousId.length > 64 ||
      !["accept_all", "reject_all", "custom"].includes(action as string) ||
      !["banner", "preferences", "api"].includes(method as string) ||
      !isObj(choices) ||
      typeof policyVersion !== "string" ||
      (locale !== undefined &&
        (typeof locale !== "string" || locale.length > 16))
    )
      return err(400, "invalid_payload");
    for (const [k, v] of Object.entries(choices)) {
      if (!Object.hasOwn(config.categories, k))
        return err(400, "unknown_category");
      if (typeof v !== "boolean") return err(400, "invalid_payload");
    }
    if (policyVersion !== config.cookiePolicyVersion)
      return err(409, "version_mismatch");
    const p = await store(req.headers, {
      kind: "cookies",
      subjectId: user || anonymousId,
      subjectType: user ? "user" : "anonymous",
      documentId: "cookies",
      documentVersion: config.cookiePolicyVersion,
      documentHash: null,
      action: action as ConsentPayload["action"],
      choices: fullChoices(choices as Record<string, boolean>),
      method: method as ConsentPayload["method"],
      locale: (locale as string | undefined) ?? null,
    });
    return json(201, { id: p.id });
  }

  const routes: Record<
    string,
    [string, (req: Request, user: string | null) => Promise<Response>]
  > = {
    "/consent": ["POST", consent],
    "/identify": [
      "POST",
      async (req, user) => {
        if (!user) return err(401, "unauthenticated");
        const c = readConsent(req.headers.get("cookie"), config);
        if (!c) return err(400, "no_consent");
        const p = await store(req.headers, {
          kind: "cookies",
          subjectId: user,
          subjectType: "user",
          documentId: "cookies",
          documentVersion: config.cookiePolicyVersion,
          documentHash: null,
          action: "custom",
          choices: fullChoices(c.c),
          method: "api",
          locale: null,
        });
        return json(201, { id: p.id });
      },
    ],
    "/accept": [
      "POST",
      async (req, user) => {
        if (!user) return err(401, "unauthenticated");
        const { token } = await readBody(req);
        if (typeof token !== "string") return err(400, "invalid_payload");
        try {
          const ps = await recordAcceptance({
            subjectId: user,
            token,
            request: req,
          });
          return json(201, { ids: ps.map((p) => p.id) });
        } catch (e) {
          if (e instanceof OknodBadRequest) return err(400, "bad_request");
          if (e instanceof OknodVersionMismatch)
            return err(409, "version_mismatch");
          if (e instanceof OknodMethodNotAllowed)
            return err(400, "method_not_allowed_for_document");
          throw e;
        }
      },
    ],
    "/withdraw": [
      "POST",
      async (req, user) => {
        if (!user) return err(401, "unauthenticated");
        const { documentId: id } = await readBody(req);
        if (typeof id !== "string" || !Object.hasOwn(config.documents, id))
          return err(400, "unknown_document");
        const doc = config.documents[id];
        if (doc?.type !== "marketing") return err(400, "not_withdrawable");
        const p = await store(req.headers, {
          kind: "document",
          subjectId: user,
          subjectType: "user",
          documentId: id,
          documentVersion: doc.version,
          documentHash: hashes[id] ?? null,
          action: "withdraw",
          choices: null,
          method: "api",
          locale: null,
        });
        return json(201, { id: p.id });
      },
    ],
    "/pending": [
      "GET",
      async (req, user) => {
        if (!user) return err(401, "unauthenticated");
        const ids = (new URL(req.url).searchParams.get("require") ?? "")
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean);
        if (!ids.length) return err(400, "invalid_payload");
        if (ids.some((id) => config.documents[id]?.type === "marketing"))
          return err(400, "marketing_not_required");
        try {
          return json(
            200,
            { pending: await pendingAcceptance(user, { require: ids }) },
            PRIVATE,
          );
        } catch (e) {
          if (e instanceof OknodBadRequest) return err(400, "unknown_document");
          throw e;
        }
      },
    ],
    "/keys": ["GET", async () => json(200, { keys: keys })],
    "/me/proofs": [
      "GET",
      async (_req, user) =>
        user
          ? json(
              200,
              {
                proofs: await storage.list({
                  subjectId: user,
                  subjectType: "user",
                }),
              },
              PRIVATE,
            )
          : err(401, "unauthenticated"),
    ],
  };

  return {
    async handler(req) {
      try {
        const path = new URL(req.url).pathname;
        if (path !== base && !path.startsWith(`${base}/`))
          return err(404, "not_found");
        const route = path.slice(base.length).replace(/\/$/, "");
        const r = Object.hasOwn(routes, route) ? routes[route] : undefined;
        if (!r) return err(404, "not_found");
        if (req.method !== r[0]) return err(405, "method_not_allowed");
        if (r[0] === "POST" && o.rateLimit && !(await o.rateLimit(req)))
          return err(429, "rate_limited");
        // CSRF: a cross-site form can only send simple content types; JSON forces a preflight.
        if (
          r[0] === "POST" &&
          req.headers
            .get("content-type")
            ?.split(";")[0]
            ?.trim()
            .toLowerCase() !== "application/json"
        )
          return err(415, "unsupported_media_type");
        const user =
          route === "/keys" ? null : (await o.getSubject?.(req)) || null;
        return await r[1](req, user);
      } catch (e) {
        if (e instanceof Response) return e;
        // First lines only, path without query: the rest may carry personal data.
        const line = (x: unknown) =>
          String(x instanceof Error ? x.message : x).split("\n")[0];
        const cause = e instanceof Error && e.cause ? e.cause : undefined;
        console.error(
          `[oknod] ${req.method} ${new URL(req.url).pathname} failed with ${line(e)}${cause ? ` (cause: ${line(cause)})` : ""}: check that the oknod_proofs table exists (run the migration) and that getSubject and the storage do not throw.`,
        );
        return err(500, "internal");
      }
    },
    recordAcceptance,
    checkAcceptance,
    latest,
    pendingAcceptance,
    verify: (p) => verifyProof(p, keys),
    publicKeys: () => ({ ...keys }),
  };
}
