import "./dom";
import { beforeAll, expect, test } from "bun:test";

// Probe: which @ui-sdk/web modules work under happy-dom. Results are recorded in README "Comportements".
const noInternals =
  typeof document.createElement("div").attachInternals === "undefined";
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

beforeAll(async () => {
  await import("@ui-sdk/web/dialog");
  await import("@ui-sdk/web/checkbox");
  await import("@ui-sdk/web/switch"); // ui-switch lives here, not in ./checkbox
  await import("@ui-sdk/web/collapsible");
});

test("modules define their elements", () => {
  for (const name of [
    "ui-dialog",
    "ui-switch",
    "ui-checkbox",
    "ui-collapsible",
  ])
    expect(customElements.get(name), name).toBeDefined();
});

// Root cause of the ui-switch / ui-checkbox failure: they are form-associated and call
// this.attachInternals(), which happy-dom 21 does not implement. Un-skip the tests when it does.
test("happy-dom lacks attachInternals (why ui-switch and ui-checkbox are skipped)", () => {
  expect(typeof document.createElement("div").attachInternals).toBe(
    "undefined",
  );
});

test.skipIf(noInternals)(
  "ui-switch toggles checked on click [FAILS under happy-dom: attachInternals is not a function; use native input role=switch]",
  async () => {
    document.body.innerHTML = `<ui-switch id="s"><ui-switch-thumb></ui-switch-thumb></ui-switch>`;
    await tick();
    const s = document.getElementById("s") as HTMLElement & {
      checked?: boolean;
    };
    s.click();
    await tick();
    expect(s.checked).toBe(true);
  },
);

test.skip("open ui-dialog traps Tab inside its content [FAILS under happy-dom: opens then closes itself, focus never enters, no inert/trap, likely a happy-dom artifact (no layout/focus support) but unverified in a real browser; use native <dialog>]", async () => {
  document.body.innerHTML = `
    <button id="outside">outside</button>
    <ui-dialog>
      <ui-dialog-trigger><button id="open">Open</button></ui-dialog-trigger>
      <ui-dialog-backdrop hidden></ui-dialog-backdrop>
      <ui-dialog-content hidden>
        <ui-dialog-title>T</ui-dialog-title>
        <button id="a">A</button><button id="b">B</button>
      </ui-dialog-content>
    </ui-dialog>`;
  document.getElementById("open")?.click();
  await tick();
  const content = document.querySelector("ui-dialog-content") as HTMLElement;
  expect(content.hasAttribute("data-open")).toBe(true);
  (document.getElementById("b") as HTMLElement).focus();
  const ev = new KeyboardEvent("keydown", {
    key: "Tab",
    bubbles: true,
    cancelable: true,
  });
  document.activeElement?.dispatchEvent(ev);
  expect(ev.defaultPrevented).toBe(true);
});

test.skipIf(noInternals)(
  "ui-checkbox toggles checked on click [FAILS under happy-dom: attachInternals is not a function; use native input checkbox]",
  async () => {
    document.body.innerHTML = `<ui-checkbox id="c"></ui-checkbox>`;
    await tick();
    const c = document.getElementById("c") as HTMLElement & {
      checked?: boolean;
    };
    c.click();
    await tick();
    expect(c.checked).toBe(true);
  },
);

test("ui-collapsible opens on trigger click", async () => {
  document.body.innerHTML = `
    <ui-collapsible>
      <ui-collapsible-trigger><button type="button">More</button></ui-collapsible-trigger>
      <ui-collapsible-panel hidden>x</ui-collapsible-panel>
    </ui-collapsible>`;
  await tick();
  const panel = document.querySelector("ui-collapsible-panel") as HTMLElement;
  expect(panel.hidden).toBe(true);
  (document.querySelector("ui-collapsible button") as HTMLElement).click();
  await tick();
  expect(panel.hidden).toBe(false);
});
