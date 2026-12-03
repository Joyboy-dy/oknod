import type { OknodDocument } from "@oknod/core";

const defaultReadFile = async (p: string): Promise<string> => {
  if ((globalThis as { Bun?: typeof Bun }).Bun) return Bun.file(p).text();
  const { readFile } = await import("node:fs/promises");
  return readFile(p, "utf8");
};

const sha256Hex = async (s: string): Promise<string> =>
  [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  ]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");

/** SHA-256 hex of each document's text (\r\n -> \n); null when only a url is known. */
export async function hashDocuments(
  docs: Record<string, OknodDocument>,
  readFile: (path: string) => Promise<string> = defaultReadFile,
): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  for (const [id, doc] of Object.entries(docs)) {
    let text = doc.text;
    if (text === undefined && doc.source !== undefined) {
      try {
        text = await readFile(doc.source);
      } catch (e) {
        throw new Error(
          `[oknod] cannot read source "${doc.source}" for document "${id}": fix the path (it resolves against the process working directory), or pass the document as text instead.`,
          { cause: e },
        );
      }
    }
    out[id] =
      text === undefined ? null : await sha256Hex(text.replace(/\r\n/g, "\n"));
  }
  return out;
}
