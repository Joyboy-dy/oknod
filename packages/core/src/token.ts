export interface AcceptanceToken {
  d: [string, string][];
  m: "checkbox" | "implicit_continue";
  l?: string;
}

/** base64url (no padding) of the UTF-8 JSON; the server decodes it. */
export const encodeAcceptanceToken = (t: AcceptanceToken): string =>
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(t))))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
