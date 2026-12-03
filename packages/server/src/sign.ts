import { canonicalJson } from "./canonical.ts";
import { b64, type SigningKey, unb64 } from "./keys.ts";
import type { Proof, UnsignedProof } from "./types.ts";

const enc = new TextEncoder();
const toB64url = (b: ArrayBuffer | Uint8Array) =>
  b64(b).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const fromB64url = (s: string) =>
  unb64(s.replaceAll("-", "+").replaceAll("_", "/"));

// Everything except `signature` is signed, keyId included.
const payload = (p: object) => enc.encode(canonicalJson(p));

export async function signProof(
  p: UnsignedProof,
  key: SigningKey,
): Promise<Proof> {
  const { keyId } = key;
  const sig = await crypto.subtle.sign(
    { name: "Ed25519" },
    key.privateKey,
    payload({ ...p, keyId, signature: undefined }),
  );
  return { ...p, keyId, signature: toB64url(sig) };
}

export async function verifyProof(
  p: Proof,
  publicKeys: Record<string, string>,
): Promise<boolean> {
  try {
    const spki = Object.hasOwn(publicKeys, p.keyId)
      ? publicKeys[p.keyId]
      : undefined;
    if (!spki) return false;
    const { signature, ...rest } = p;
    const pub = await crypto.subtle.importKey(
      "spki",
      unb64(spki),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    const sig = fromB64url(signature);
    // Reject non-canonical spellings (padding, whitespace, +/, unused bits).
    if (toB64url(sig) !== signature) return false;
    return await crypto.subtle.verify(
      { name: "Ed25519" },
      pub,
      sig,
      payload(rest),
    );
  } catch {
    return false;
  }
}
