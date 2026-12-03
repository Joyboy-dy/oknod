let last = 0;

export function uuidv7(): string {
  // monotonic ms so successive calls always sort in order
  last = Math.max(Date.now(), last + 1);
  const b = crypto.getRandomValues(new Uint8Array(16));
  for (let i = 5, t = last; i >= 0; i--, t = Math.floor(t / 256))
    b[i] = t % 256;
  b[6] = ((b[6] as number) & 0x0f) | 0x70;
  b[8] = ((b[8] as number) & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
