// Usage: bun run demo  → http://localhost:4321
// Interactive playground for the widgets, backed by the real @oknod/server (in-memory storage, throwaway key).
import type { Proof } from "../../packages/server/src/index.ts";
import {
  createOknodServer,
  generateKeyPair,
  memoryStorage,
} from "../../packages/server/src/index.ts";

const built = await Bun.build({
  entrypoints: [`${import.meta.dir}/entry.ts`],
  format: "iife",
  target: "browser",
});
if (!built.success)
  throw new Error(`[oknod] demo bundle failed: ${built.logs.join("\n")}`);
const bundle = await built.outputs[0]?.text();

const config = {
  cookiePolicyVersion: "1",
  endpoint: "/api/oknod",
  privacyPolicyUrl: "#privacy",
  categories: { analytics: {}, marketing: {}, preferences: {} },
  services: [
    {
      id: "Google Analytics",
      category: "analytics",
      cookies: ["_ga", "_ga_*"],
    },
    { id: "Meta Pixel", category: "marketing", cookies: ["_fbp"] },
    { id: "Langue", category: "preferences", cookies: ["lang"] },
  ],
  texts: {
    "service:Google Analytics:duration": "13 mois",
    "service:Meta Pixel:duration": "3 mois",
    "service:Langue:duration": "12 mois",
    "doc:terms": "conditions d'utilisation",
    "doc:privacy": "politique de confidentialité",
    "doc:newsletter": "conditions de la newsletter",
  },
  documents: {
    terms: { version: "3", url: "#terms", text: "Conditions v3" },
    privacy: { version: "2", url: "#privacy", text: "Politique v2" },
    newsletter: {
      version: "1",
      type: "marketing" as const,
      text: "Newsletter v1",
    },
  },
};

const proofs: Proof[] = [];
const base = memoryStorage();
const storage = {
  insert: async (p: Proof) => {
    proofs.unshift(p);
    await base.insert(p);
  },
  list: base.list,
};
const { privateKeyPkcs8 } = await generateKeyPair();
const oknod = await createOknodServer({
  config,
  storage,
  signingKey: privateKeyPkcs8,
  // "Simulate a signed-in user": the session is just a demo_user cookie.
  getSubject: (req) =>
    /(?:^|;\s*)demo_user=([\w-]+)/.exec(req.headers.get("cookie") ?? "")?.[1] ??
    null,
});

const page = (q: URLSearchParams) => {
  const variant = q.get("variant") ?? "banner";
  const locale = q.get("locale") === "en" ? "en" : "fr";
  const dark = q.get("dark") === "1";
  const accent = q.get("accent") ?? "";
  const radius = q.get("radius") ?? "";
  const position =
    variant === "corner" ? (q.get("position") ?? "bottom-left") : "bottom";
  const opt = (_name: string, value: string, label: string, current: string) =>
    `<option value="${value}"${value === current ? " selected" : ""}>${label}</option>`;
  return `<!doctype html><html lang="${locale}"${dark ? ' class="dark"' : ""}><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>oknod · démo</title>
<style>
:root{--d-page:#f4f4f5;--d-card:#fff;--d-ink:#18181b;--d-muted:#52525b;--d-line:#e4e4e7;${accent ? `--oknod-primary:${accent};--oknod-primary-fg:#fff;` : ""}${radius ? `--oknod-radius:${radius}px;` : ""}}
html.dark{--d-page:#09090b;--d-card:#18181b;--d-ink:#fafafa;--d-muted:#a1a1aa;--d-line:#3f3f46}
body{margin:0;background:var(--d-page);color:var(--d-ink);font-family:system-ui,sans-serif;font-size:14px}
.wrap{max-width:1040px;margin:0 auto;padding:24px;display:grid;gap:16px;grid-template-columns:minmax(0,1fr) 300px}
.card{background:var(--d-card);border:1px solid var(--d-line);border-radius:12px;padding:20px;display:grid;gap:12px;align-content:start}
h1{font-size:20px;margin:0}h2{font-size:15px;margin:0}
label{display:grid;gap:4px;color:var(--d-muted)}select,input[type=color],input[type=range]{font:inherit}
select{height:36px;border-radius:8px;border:1px solid var(--d-line);background:var(--d-card);color:var(--d-ink);padding:0 8px}
button.act{height:40px;border-radius:8px;border:1px solid var(--d-line);background:var(--d-card);color:var(--d-ink);font:inherit;cursor:pointer}
form input[name]{height:40px;border:1px solid var(--d-line);border-radius:8px;padding:0 12px;background:transparent;color:inherit;font:inherit}
form button{height:44px;border:0;border-radius:10px;background:var(--d-ink);color:var(--d-card);font:inherit;font-weight:600;cursor:pointer}
pre{margin:0;max-height:320px;overflow:auto;font-size:12px;background:var(--d-page);border-radius:8px;padding:12px;white-space:pre-wrap;word-break:break-all}
.status b{font-weight:600}a{color:inherit}
@media (max-width:820px){.wrap{grid-template-columns:1fr}}
</style>
<script type="text/plain" data-oknod="analytics">document.getElementById("s-analytics").textContent = "chargé";</script>
<script type="text/plain" data-oknod="marketing">document.getElementById("s-marketing").textContent = "chargé";</script>
</head><body>
<div class="wrap">
  <main style="display:grid;gap:16px;align-content:start">
    <section class="card">
      <h1>Démo oknod</h1>
      <p style="margin:0;color:var(--d-muted)">Les widgets sont les vrais, construits depuis les sources. Le serveur aussi : chaque choix produit une preuve signée Ed25519, visible à droite.</p>
      <p class="status" style="margin:0">Script statistiques : <b id="s-analytics">bloqué</b> · Script marketing : <b id="s-marketing">bloqué</b></p>
      <p style="margin:0"><a href="#" id="manage">Gérer les cookies</a> (lien de pied de page, appelle <code>openPreferences()</code>)</p>
    </section>
    <section class="card">
      <h2>Formulaire d'inscription</h2>
      <form id="signup" style="display:grid;gap:12px;max-width:420px">
        <input name="email" type="email" placeholder="vous@exemple.com" required>
        <oknod-policy-acceptance documents="terms,privacy"></oknod-policy-acceptance>
        <oknod-policy-acceptance documents="newsletter" optional></oknod-policy-acceptance>
        <button type="submit">Créer mon compte</button>
        <p id="signup-result" style="margin:0;color:var(--d-muted)"></p>
      </form>
    </section>
  </main>
  <aside class="card">
    <h2>Réglages de la démo</h2>
    <label>Format<select id="variant">${opt("variant", "banner", "A · Bandeau bas", variant)}${opt("variant", "corner", "B · Carte de coin", variant)}${opt("variant", "modal", "C · Fenêtre centrée", variant)}</select></label>
    <label>Coin (format B)<select id="position">${opt("position", "bottom-left", "Bas gauche", q.get("position") ?? "bottom-left")}${opt("position", "bottom-right", "Bas droite", q.get("position") ?? "bottom-left")}</select></label>
    <label>Langue<select id="locale">${opt("locale", "fr", "Français", locale)}${opt("locale", "en", "English", locale)}</select></label>
    <label>Thème<select id="dark">${opt("dark", "0", "Clair", dark ? "1" : "0")}${opt("dark", "1", "Sombre", dark ? "1" : "0")}</select></label>
    <label>Couleur principale de l'app<select id="accent">${opt("accent", "", "Par défaut", accent)}${opt("accent", "#2563eb", "Bleu", accent)}${opt("accent", "#0f766e", "Vert", accent)}${opt("accent", "#c2410c", "Orange", accent)}</select></label>
    <label>Rayon des coins<select id="radius">${opt("radius", "", "Par défaut (10 px)", radius)}${opt("radius", "0", "0 px", radius)}${opt("radius", "18", "18 px", radius)}</select></label>
    <button class="act" id="reset" type="button">Effacer mon choix et recommencer</button>
    <button class="act" id="gate" type="button">Simuler un utilisateur connecté sans preuve</button>
    <p id="gate-result" style="margin:0;color:var(--d-muted)"></p>
    <h2>Preuves enregistrées</h2>
    <pre id="proofs">Aucune pour l'instant.</pre>
  </aside>
</div>
<script>${bundle}</script>
<script>
const { init, mountWidgets } = window.oknodDemo;
const config = ${JSON.stringify({ ...config, locale })};
const oknod = init(config);
mountWidgets(oknod, { variant: ${JSON.stringify(variant)}, position: ${JSON.stringify(position)} });
document.getElementById("manage").onclick = (e) => { e.preventDefault(); oknod.openPreferences(); };
for (const id of ["variant", "position", "locale", "dark", "accent", "radius"]) {
  document.getElementById(id).onchange = () => {
    const q = new URLSearchParams(location.search);
    q.set(id, document.getElementById(id).value);
    location.search = q.toString();
  };
}
document.getElementById("reset").onclick = () => {
  document.cookie = "oknod=; Max-Age=0; Path=/";
  location.reload();
};
// A fresh "signed-in" user has no proof yet: the gate asks for terms and privacy.
document.getElementById("gate").onclick = () => {
  document.cookie = "demo_user=gate-" + Date.now() + "; Path=/";
  document.querySelector("oknod-acceptance-gate")?.remove();
  const gate = document.createElement("oknod-acceptance-gate");
  gate.setAttribute("require", "terms,privacy");
  document.body.appendChild(gate);
};
const gateDone = (msg) => {
  document.cookie = "demo_user=; Max-Age=0; Path=/";
  document.getElementById("gate-result").textContent = msg;
};
document.addEventListener("oknod-signout", () => {
  document.querySelector("oknod-acceptance-gate")?.remove();
  gateDone("Déconnecté (événement oknod-signout).");
});
document.addEventListener("oknod-accepted", () => gateDone("Acceptation enregistrée (événement oknod-accepted)."));
document.getElementById("signup").onsubmit = async (e) => {
  e.preventDefault();
  const tokens = new FormData(e.target).getAll("oknod_acceptance").filter(Boolean);
  const r = await fetch("/api/demo/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tokens }) });
  const j = await r.json();
  document.getElementById("signup-result").textContent = j.ok ? "Compte créé, " + j.count + " preuve(s) d'acceptation signée(s)." : j.error;
};
const show = async () => {
  const list = await (await fetch("/api/demo/proofs")).json();
  if (list.length) document.getElementById("proofs").textContent = JSON.stringify(list, null, 2);
};
setInterval(show, 1000);
</script></body></html>`;
};

Bun.serve({
  port: Number(process.env.PORT ?? 4321),
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/") {
      return new Response(page(url.searchParams), {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
    if (url.pathname === "/api/demo/proofs") {
      return Response.json(
        proofs.slice(0, 10).map(({ signature, ...p }) => ({
          ...p,
          signature: `${signature.slice(0, 16)}…`,
        })),
      );
    }
    if (url.pathname === "/api/demo/signup" && req.method === "POST") {
      const { tokens } = (await req.json()) as { tokens: string[] };
      try {
        oknod.checkAcceptance(tokens, { require: ["terms", "privacy"] });
      } catch (e) {
        return Response.json({
          ok: false,
          error: `Inscription refusée : ${(e as Error).message}`,
        });
      }
      const subjectId = `demo-user-${proofs.length + 1}`;
      let count = 0;
      for (const token of tokens)
        count += (
          await oknod.recordAcceptance({ subjectId, token, request: req })
        ).length;
      return Response.json({ ok: true, count });
    }
    if (url.pathname.startsWith("/api/oknod")) return oknod.handler(req);
    return new Response("Not found", { status: 404 });
  },
});
console.log("oknod demo: http://localhost:4321");
