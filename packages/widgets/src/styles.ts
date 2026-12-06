const R = ".ok-root";
// Timings, also declared on ::backdrop: older engines do not let it inherit from the dialog.
const T =
  "--ok-enter:var(--oknod-enter,.2s cubic-bezier(.16,1,.3,1));--ok-exit:var(--oknod-exit,.14s cubic-bezier(.4,0,1,1))";
// Host globals (e.g. Tailwind preflight) must not leak in: revert first, style after.
export const CSS = `
${R} :is(button,a,input,h2,h3,p,ul,li,summary,dialog),${R}:is(dialog){all:revert}
${R}{box-sizing:border-box;font-family:var(--ok-font);font-size:14px;line-height:21px;font-weight:400;color:var(--ok-fg);background:var(--ok-bg);-webkit-text-size-adjust:100%;${T};--ok-y:0px;--ok-s:1}
${R} *,${R} *::before,${R} *::after{box-sizing:border-box}
${R} h2,${R} h3{margin:0;font-size:15px;line-height:22px;font-weight:600;color:var(--ok-fg)}
${R} p{margin:0;color:var(--ok-muted)}
${R} ul{margin:0;padding:0;list-style:none}
${R} a{color:var(--ok-fg);text-decoration:underline;text-underline-offset:2px;cursor:pointer}
${R}.ok-bar{position:fixed;inset:auto 0 0 0;z-index:2147483000;border-top:1px solid var(--ok-border);box-shadow:0 -8px 24px rgba(0,0,0,.06);padding:16px 20px;--ok-y:16px;animation:oknod-in var(--ok-enter)}
${R}.ok-card{position:fixed;left:24px;bottom:24px;z-index:2147483000;width:min(380px,calc(100vw - 32px));border:1px solid var(--ok-border);border-radius:calc(var(--ok-radius) + 6px);box-shadow:0 12px 32px rgba(0,0,0,.10),0 2px 6px rgba(0,0,0,.05);padding:20px;--ok-y:12px;animation:oknod-in var(--ok-enter)}
${R}.ok-dialog{width:min(560px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;margin:auto;padding:24px;box-sizing:border-box;font-family:var(--ok-font);font-size:14px;line-height:21px;font-weight:400;border:1px solid var(--ok-border);border-radius:calc(var(--ok-radius) + 8px);box-shadow:0 24px 64px rgba(0,0,0,.22);color:var(--ok-fg);background:var(--ok-bg);--ok-y:8px;--ok-s:.98;animation:oknod-in var(--ok-enter)}
${R}.ok-dialog h2{font-size:20px;line-height:28px}
${R}.ok-dialog::backdrop{background:rgba(9,9,11,.45);${T};--ok-y:0px;--ok-s:1;animation:oknod-in var(--ok-enter)}
${R}.ok-card--right{left:auto;right:24px}
${R}.ok-bar--top{inset:0 0 auto 0;border-top:0;border-bottom:1px solid var(--ok-border);box-shadow:0 8px 24px rgba(0,0,0,.06);--ok-y:-16px}
${R}.ok-dialog--c{width:min(520px,calc(100vw - 32px))}
${R} .ok-bar-in{display:flex;align-items:center;justify-content:space-between;gap:24px;max-width:1200px;margin:0 auto}
${R} .ok-bar-text{display:flex;align-items:flex-start;gap:12px;flex:1;min-width:0}
${R} .ok-bar-text svg{flex:none;margin-top:1px}
${R}.ok-bar .ok-actions{display:grid;grid-template-columns:auto 1fr 1fr;margin-top:0;flex:none}
${R} .ok-title{display:flex;align-items:center;gap:8px}
${R} .ok-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
${R}.ok-card p,${R}.ok-dialog p{margin-top:8px}
${R} .ok-actions.ok-actions--2{display:grid;grid-template-columns:1fr 1fr}
${R} .ok-actions--2 .ok-btn--outline{grid-column:1/-1}
${R} .ok-cats{margin-top:16px}
${R} .ok-cats .ok-row{justify-content:flex-start;align-items:flex-start}
${R} .ok-cats svg{flex:none;margin-top:1px}
${R} .ok-cats p{margin-top:0;font-size:13px}
${R} .ok-cat-name{font-weight:500;color:var(--ok-fg)}
${R} .ok-foot{margin-top:16px;font-size:13px}
${R} .ok-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:16px}
${R} .ok-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 18px;border:1px solid transparent;border-radius:var(--ok-radius);font-family:var(--ok-font);font-size:14px;line-height:1;font-weight:500;cursor:pointer;text-decoration:none;white-space:nowrap;transition:background-color .15s,border-color .15s,opacity .15s,transform .15s}
${R} .ok-btn--primary{background:var(--ok-primary);border-color:var(--ok-primary);color:var(--ok-primary-fg)}
${R} .ok-btn--outline{background:transparent;border-color:var(--ok-border);color:var(--ok-fg)}
${R} .ok-btn--primary:hover,${R} .ok-btn--outline:hover{opacity:.9}
${R} .ok-btn:disabled{opacity:.5;cursor:not-allowed}
${R} .ok-btn--link{height:auto;min-height:44px;padding:0 4px;border:0;background:none;color:var(--ok-muted);font-size:13px;text-decoration:underline;text-underline-offset:2px}
${R} .ok-icon-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border:0;border-radius:var(--ok-radius);background:transparent;color:var(--ok-fg);cursor:pointer;transition:background-color .15s,transform .15s}
${R} .ok-icon-btn:hover{background:var(--ok-surface)}
${R} .ok-btn:active,${R} .ok-icon-btn:active{transform:scale(.98)}
${R} .ok-switch{box-sizing:border-box;appearance:none;-webkit-appearance:none;position:relative;flex:none;width:44px;height:26px;margin:0;border-radius:13px;background:color-mix(in srgb,var(--ok-fg) 45%,var(--ok-bg));cursor:pointer;transition:background-color .15s}
${R} .ok-switch::before{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .15s,background-color .15s}
${R} .ok-switch::after{content:"";position:absolute;inset:-9px 0}
${R} .ok-switch:checked{background:var(--ok-primary)}
${R} .ok-switch:checked::before{transform:translateX(18px);background:var(--ok-primary-fg)}
${R} .ok-switch:disabled{opacity:.6;cursor:not-allowed}
${R} .ok-check{box-sizing:border-box;appearance:auto;width:20px;height:20px;margin:0;accent-color:var(--ok-primary);cursor:pointer}
${R} .ok-row{box-sizing:border-box;min-height:44px;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 0;border-top:1px solid var(--ok-border)}
${R} .ok-services summary{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:500;color:var(--ok-fg);cursor:pointer;list-style:none}
${R} .ok-services summary::-webkit-details-marker{display:none}
${R} .ok-services summary svg{width:16px;height:16px;transition:transform .15s}
${R} .ok-services[open] summary svg{transform:rotate(180deg)}
${R} .ok-services ul{margin-top:2px}
${R} .ok-services[open] ul{--ok-y:0px;--ok-s:1;animation:oknod-in var(--ok-enter)}
${R} .ok-services li{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr) auto;align-items:baseline;gap:12px;overflow-wrap:anywhere;margin-top:6px;padding:8px 12px;border-radius:8px;background:var(--ok-surface);font-size:13px}
${R} .ok-services code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}
${R} .ok-tip{position:absolute;padding:6px 10px;border-radius:8px;background:var(--ok-fg);color:var(--ok-bg);font-size:12px;line-height:16px}
${R}.ok-trigger-box{position:fixed;bottom:20px;left:20px;z-index:2147482000;background:transparent;--ok-s:.9}
${R}.ok-trigger-box.ok-in{animation:oknod-in var(--ok-enter)}
${R}.ok-trigger-box--right{left:auto;right:20px}
${R} .ok-trigger{border:1px solid var(--ok-border);border-radius:50%;background:var(--ok-bg);box-shadow:0 4px 14px rgba(0,0,0,.10)}
${R} .ok-trigger svg{width:20px;height:20px}
${R}.ok-trigger-box .ok-tip{visibility:hidden;opacity:0;transition:opacity .12s,visibility 0s .12s;bottom:calc(100% + 8px);left:0;white-space:nowrap;pointer-events:none}
${R}.ok-trigger-box--right .ok-tip{left:auto;right:0}
${R} .ok-trigger:hover+.ok-tip:not([hidden]),${R} .ok-trigger:focus-visible+.ok-tip:not([hidden]){visibility:visible;opacity:1;transition:opacity .12s}
${R}.ok-dialog--p{width:min(600px,calc(100vw - 32px));max-height:min(720px,calc(100vh - 32px));padding:0;overflow:hidden}
${R}.ok-dialog--p[open]{display:flex;flex-direction:column}
${R} .ok-prefs-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 12px 12px 24px;border-bottom:1px solid var(--ok-border)}
${R} .ok-prefs-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:0 24px 16px}
${R} .ok-prefs-body p{margin-top:2px;font-size:13px}
${R} .ok-prefs-body .ok-cat:first-child .ok-row{border-top:0}
${R} .ok-prefs-body .ok-row>div{min-width:0}
${R} .ok-always{flex:none;font-size:13px;font-weight:500;color:var(--ok-muted)}
${R} .ok-prefs-foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:16px 24px;border-top:1px solid var(--ok-border)}
${R} .ok-prefs-foot .ok-save{margin-left:auto}
${R}.ok-policy{background:transparent;color:inherit;font-size:inherit;line-height:inherit}
${R}.ok-policy a{color:inherit}
${R} .ok-policy-label{display:flex;align-items:flex-start;gap:10px;min-height:44px;padding:11px 0;box-sizing:border-box;font-size:inherit;line-height:inherit;color:inherit;cursor:pointer}
${R} .ok-policy-check{box-sizing:border-box;appearance:auto;flex:none;width:18px;height:18px;margin:2px 0 0;accent-color:var(--ok-primary);cursor:pointer}
${R} .ok-policy-text{font-size:inherit;line-height:inherit}
${R} .ok-policy-err{margin:4px 0 0;font-size:13px;font-weight:500;color:var(--ok-fg)}
${R} .ok-policy-err:empty{display:none}
${R} .ok-gate-acts{justify-content:flex-end}
${R} .ok-actions.ok-gate-acts .ok-btn{grid-column:auto}
${R} :focus-visible{outline:2px solid var(--ok-ring);outline-offset:2px}
${R}.ok-out{animation:oknod-out var(--ok-exit) both;pointer-events:none}
${R}.ok-out::backdrop{animation:oknod-out var(--ok-exit) both}
${R}.ok-card.ok-out{--ok-y:0px}
@keyframes oknod-in{from{opacity:0;transform:translateY(var(--ok-y)) scale(var(--ok-s))}}
@keyframes oknod-out{to{opacity:0;transform:translateY(var(--ok-y)) scale(var(--ok-s))}}
@media (max-width:639px){${R} .ok-bar-in{flex-direction:column;align-items:stretch;gap:12px}${R}.ok-bar .ok-actions{grid-template-columns:1fr 1fr}${R}.ok-bar .ok-actions .ok-btn--outline{grid-column:1/-1;order:3}}
@media (max-width:479px){${R} .ok-icon-btn{width:48px;height:48px}${R} .ok-prefs-foot{display:grid;grid-template-columns:1fr 1fr}${R} .ok-prefs-foot .ok-save{grid-column:1/-1;margin-left:0}${R} .ok-btn{height:48px}${R} .ok-btn--link{height:auto;min-height:48px}${R} .ok-actions{display:grid;grid-template-columns:1fr 1fr}${R} .ok-actions .ok-btn--outline{grid-column:1/-1}}
@media (prefers-reduced-motion:reduce){${R},${R} *,${R} *::before,${R} *::after{transition:none!important;animation:none!important}${R}::backdrop{animation:none!important}${R} :is(.ok-btn,.ok-icon-btn):active{transform:none}}
`.trim();

export function injectStyles(doc: Document = document): void {
  if (doc.getElementById("oknod-styles")) return;
  const el = doc.createElement("style");
  el.id = "oknod-styles";
  el.textContent = CSS;
  doc.head.appendChild(el);
}
