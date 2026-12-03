export function resetOknod(): void {
  delete (globalThis as { __oknod?: unknown }).__oknod;
}
