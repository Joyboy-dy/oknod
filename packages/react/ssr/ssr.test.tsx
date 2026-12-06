import { expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import {
  AcceptanceGate,
  ConsentGate,
  CookieBanner,
  OknodProvider,
  PolicyAcceptance,
} from "../dist/index.js";

// No DOM here on purpose: the built bundle must import and render in plain Node/Bun.
test("built bundle renders on the server without a DOM", () => {
  expect("document" in globalThis).toBe(false);
  const html = renderToString(
    <OknodProvider
      config={{ cookiePolicyVersion: "1", categories: { analytics: {} } }}
    >
      <CookieBanner />
      <PolicyAcceptance documents={["terms"]} />
      <ConsentGate category="analytics">secret</ConsentGate>
      <AcceptanceGate require={["terms"]} onSignOut={() => {}} />
    </OknodProvider>,
  );
  expect(html).not.toContain("secret");
  expect(html).not.toContain("oknod-");
});
