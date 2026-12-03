# @oknod/widgets

Cookie consent widgets as Web Components (banner in three formats, preferences dialog, reopen button, document-acceptance field), built on `@oknod/core`. Work in progress: the full README comes with the last task of plan 3.

## Comportements

Probe: `test/uisdk.test.ts` (happy-dom). Size: `bun packages/widgets/scripts/measure-uisdk.ts` (Bun.build in memory, minified, gzip). Budget for UI SDK code: 15 000 B. Each "alone" number is that module bundled by itself, without core.

| Behavior                             | Choice                                  | Why                                                                                        |
| ------------------------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------ |
| Modal dialog (banner C, preferences) | native `<dialog>` + `showModal()`       | `ui-dialog` fails under happy-dom (closes itself, no focus trap); alone it weighs 60 980 B |
| Toggle (category switch)             | `<input type="checkbox" role="switch">` | `ui-switch` needs `attachInternals`, missing in happy-dom; alone 25 363 B                  |
| Acceptance checkbox                  | native `<input type="checkbox">`        | `ui-checkbox` same `attachInternals` failure; alone 28 982 B                               |
| Services list (show/hide)            | native `<details>` / `<summary>`        | `ui-collapsible` passes the probe but alone is 26 201 B, over the 15 000 B budget          |

Every UI SDK module ships a shared runtime of about 25 KB gzip, so none fits. core + dialog + checkbox + collapsible bundled together: 71 341 B (71 482 B with switch); core alone: 3 586 B.
