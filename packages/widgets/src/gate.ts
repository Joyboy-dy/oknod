import type { NormalizedConfig, Oknod } from "@oknod/core";
import { claim, esc, leave, live, openModal, release } from "./dom.ts";
import { docsText, type PolicyDoc, policyDocs } from "./policy.ts";
import { type TextKey, t } from "./texts.ts";
import { applyTheme, resolveTheme } from "./theme.ts";

let bound: Oknod | undefined;
let uid = 0;
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;
const emit = (el: Element, type: string) =>
  el.dispatchEvent(new Event(type, { bubbles: true, composed: true }));

/** Asks a signed-in user to accept the documents of `require` they have no valid proof for. Cannot be dismissed. */
class OknodGate extends Base {
  static observedAttributes = ["require"];
  #run = 0;
  #on = false;
  #token = "";
  #done = false;

  constructor() {
    super();
    this.addEventListener("change", () => {
      const b = this.querySelector<HTMLButtonElement>("[data-act=accept]");
      if (b)
        b.disabled = !this.querySelector<HTMLInputElement>("input")?.checked;
    });
    this.addEventListener("click", (e) => {
      const act = (e.target as Element)
        .closest?.("[data-act]")
        ?.getAttribute("data-act");
      if (act === "signout") emit(this, "oknod-signout");
      else if (act === "accept") void this.#accept();
    });
  }

  connectedCallback() {
    this.#on = true;
    void this.#check();
  }

  disconnectedCallback() {
    this.#on = false;
    this.#run++; // a pending answer arriving after removal opens nothing
    release(this);
  }

  // Skipped before connectedCallback (upgrade, createElement then setAttribute): it checks once.
  attributeChangedCallback(_n: string, old: string | null, now: string | null) {
    if (!this.#on || old === now) return;
    this.#run++;
    this.#done = false;
    this.replaceChildren();
    void this.#check();
  }

  async #check() {
    const o = live(bound);
    if (!o || this.firstChild || !claim(this)) return;
    const c = o.config;
    const ids = (this.getAttribute("require") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    // A misconfigured gate frees its slot, so it does not block a correct one.
    const fail = (m: string) => {
      release(this);
      console.error(`[oknod] ${m}`);
    };
    const m = ids.find((id) => c.documents[id]?.type === "marketing");
    if (m)
      return fail(
        `${m} is a marketing document and cannot be required by <oknod-acceptance-gate>: remove it from require and offer it with <oknod-policy-acceptance optional>.`,
      );
    const src = "require on <oknod-acceptance-gate>";
    const v = policyDocs(c, ids, false, false, src);
    if (typeof v === "string") return fail(v);
    if (!c.endpoint)
      return fail(
        '<oknod-acceptance-gate> has no endpoint to ask: set endpoint in init(), e.g. "/api/oknod".',
      );
    const run = ++this.#run;
    let pending: { documentId: string }[] = [];
    const url = `${c.endpoint}/pending?require=${encodeURIComponent(ids.join(","))}`;
    let why = "";
    try {
      const r = await fetch(url, { credentials: "include" });
      // 401: nobody is signed in, nothing to ask.
      if (r.ok) pending = (await r.json()).pending ?? [];
      else if (r.status !== 401) why = `HTTP ${r.status}`;
    } catch (e) {
      why = String(e);
    }
    if (run !== this.#run) return;
    if (why)
      console.warn(
        `[oknod] <oknod-acceptance-gate> could not read ${url} (${why}): it stays closed. Enforce acceptance on the server with pendingAcceptance().`,
      );
    const r = policyDocs(
      c,
      pending.map((p) => p.documentId).filter((id) => ids.includes(id)),
      false,
      false,
      src,
    );
    if (typeof r !== "string") this.#open(c, r.docs, r.token);
  }

  #open(c: NormalizedConfig, docs: PolicyDoc[], token: string) {
    this.#token = token;
    const id = `ok-g${++uid}`;
    const x = (k: TextKey) => esc(t(c, k));
    this.innerHTML = `<dialog class="ok-root ok-dialog ok-dialog--c" aria-labelledby="${id}" aria-describedby="${id}b">
<h2 id="${id}">${x("gateTitle")}</h2><p id="${id}b">${x("gateBody")}</p>
<label class="ok-policy-label"><input type="checkbox" class="ok-policy-check" required><span>${docsText(c, docs, "acceptDocs")}</span></label>
<p class="ok-policy-err" role="alert"></p>
<div class="ok-actions ok-gate-acts"><button type="button" class="ok-btn ok-btn--outline" data-act="signout">${x("signOut")}</button><button type="button" class="ok-btn ok-btn--primary" data-act="accept" disabled>${x("gateAccept")}</button></div></dialog>`;
    const d = this.firstElementChild as HTMLDialogElement;
    applyTheme(d, resolveTheme());
    openModal(d, () => {});
    // Not dismissable: keep Escape, and reopen if the browser closes it anyway (repeated Escape, Android back).
    d.addEventListener("keydown", (e) => {
      if (e.key === "Escape") e.preventDefault();
    });
    d.addEventListener("close", () => {
      if (!this.#done && d.isConnected) d.showModal?.();
    });
    d.querySelector("input")?.focus();
  }

  async #accept() {
    const o = live(bound);
    const d = this.querySelector("dialog");
    const b = this.querySelector<HTMLButtonElement>("[data-act=accept]");
    const err = this.querySelector(".ok-policy-err");
    if (!o || !d || !b || !err || b.disabled) return;
    b.disabled = true;
    err.textContent = "";
    let ok = false;
    try {
      const r = await fetch(`${o.config.endpoint}/accept`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: this.#token }),
      });
      ok = r.ok;
      if (r.status === 409)
        console.warn(
          "[oknod] the server refused the acceptance with 409 because its document versions differ from the browser config: import the same config on both sides.",
        );
    } catch {}
    if (!ok) {
      b.disabled = !this.querySelector<HTMLInputElement>("input")?.checked;
      err.textContent = t(o.config, "gateError");
      return;
    }
    this.#done = true;
    leave(d, () => {
      d.close();
      this.replaceChildren();
    });
    emit(this, "oknod-accepted");
  }
}

export function defineGate(oknod: Oknod): void {
  bound = oknod;
  if (!customElements.get("oknod-acceptance-gate"))
    customElements.define("oknod-acceptance-gate", OknodGate);
}
