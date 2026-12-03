/** Test helper: forget the page-wide oknod instance (init() is idempotent). */
export const resetOknod = () => {
  delete (globalThis as { __oknod?: unknown }).__oknod;
};
