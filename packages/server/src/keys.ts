export interface SigningKey {
  keyId: string;
  privateKey: CryptoKey;
  /** base64 */
  publicKeySpki: string;
}

export const b64 = (b: ArrayBuffer | Uint8Array): string =>
  btoa(String.fromCharCode(...new Uint8Array(b)));
export const unb64 = (s: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function keyIdOf(spkiBase64: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", unb64(spkiBase64));
  return [...new Uint8Array(d)]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

export async function generateKeyPair(): Promise<{
  privateKeyPkcs8: string;
  publicKeySpki: string;
  keyId: string;
}> {
  const kp = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
    "sign",
    "verify",
  ])) as unknown as CryptoKeyPair;
  const publicKeySpki = b64(
    await crypto.subtle.exportKey("spki", kp.publicKey),
  );
  return {
    privateKeyPkcs8: b64(await crypto.subtle.exportKey("pkcs8", kp.privateKey)),
    publicKeySpki,
    keyId: await keyIdOf(publicKeySpki),
  };
}

export async function importSigningKey(
  pkcs8Base64: string,
): Promise<SigningKey> {
  const algo = { name: "Ed25519" };
  let pkcs8: Uint8Array<ArrayBuffer>;
  let tmp: CryptoKey;
  try {
    pkcs8 = unb64(pkcs8Base64);
    // WebCrypto cannot derive the public key from PKCS8: go through the JWK `x`.
    tmp = await crypto.subtle.importKey("pkcs8", pkcs8, algo, true, ["sign"]);
  } catch (cause) {
    throw new Error(
      "[oknod] the signing key is missing or is not an Ed25519 PKCS8 key in base64: set OKNOD_SIGNING_KEY to the privateKeyPkcs8 printed by generateKeyPair().",
      { cause },
    );
  }
  const { x } = await crypto.subtle.exportKey("jwk", tmp);
  const pub = await crypto.subtle.importKey(
    "jwk",
    { kty: "OKP", crv: "Ed25519", x },
    algo,
    true,
    ["verify"],
  );
  const publicKeySpki = b64(await crypto.subtle.exportKey("spki", pub));
  return {
    keyId: await keyIdOf(publicKeySpki),
    privateKey: await crypto.subtle.importKey("pkcs8", pkcs8, algo, false, [
      "sign",
    ]),
    publicKeySpki,
  };
}
