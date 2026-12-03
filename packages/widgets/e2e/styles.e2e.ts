import assert from "node:assert/strict";
import { CSS } from "../src/styles.ts";
import { launch } from "./launch.ts";

const html = `<style>button{font:12px serif;height:30px;padding:9px;box-sizing:content-box}</style><style>${CSS}</style>
<div class="ok-root ok-card" style="--ok-font:inherit;--ok-bg:#fff;--ok-fg:#18181b;--ok-border:#e4e4e7;--ok-primary:#18181b;--ok-primary-fg:#fff;--ok-radius:10px;--ok-ring:#18181b">
<div class="ok-actions"><button class="ok-btn ok-btn--primary">Refuser</button><button class="ok-btn ok-btn--primary">Accepter</button><button class="ok-btn ok-btn--outline">Personnaliser</button></div></div>`;

// Run with node (Playwright hangs under Bun).
{
  const browser = await launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1000, height: 700 },
    });
    await page.setContent(html);
    const btn = () =>
      page.$eval(".ok-btn", (e) => {
        const c = getComputedStyle(e);
        return {
          fs: c.fontSize,
          fw: c.fontWeight,
          h: c.height,
          bs: c.boxSizing,
          r: e.getBoundingClientRect().height,
        };
      });
    let b = await btn();
    assert.deepEqual(b, {
      fs: "14px",
      fw: "500",
      h: "44px",
      bs: "border-box",
      r: 44,
    });
    await page.setViewportSize({ width: 400, height: 700 });
    b = await btn();
    assert.equal(b.r, 48);
    const cols = await page.$eval(
      ".ok-actions",
      (e) => getComputedStyle(e).gridTemplateColumns.split(" ").length,
    );
    assert.equal(cols, 2);
    console.log("e2e ok");
  } finally {
    await browser.close();
  }
}
