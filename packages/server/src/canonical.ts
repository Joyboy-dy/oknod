/** Deterministic JSON: keys sorted by UTF-16 code unit (RFC 8785 / JCS), undefined properties omitted.
 * Throws on values JSON cannot represent faithfully (Date, Map, class instances, functions...). */
export function canonicalJson(value: unknown): string {
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new Error(
      "[oknod] canonicalJson got a non-finite number: convert it to a finite number or a string first.",
    );
  }
  if (
    typeof value === "function" ||
    typeof value === "symbol" ||
    typeof value === "bigint"
  ) {
    throw new Error(
      `[oknod] canonicalJson got an unsupported ${typeof value}: pass only JSON values (strings, finite numbers, booleans, null, arrays, plain objects).`,
    );
  }
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    throw new Error(
      "[oknod] canonicalJson got a non-plain object: convert Date, Map and class instances to JSON values first.",
    );
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}
