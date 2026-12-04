import { init } from "../../packages/core/src/index.ts";
import { mountWidgets } from "../../packages/widgets/src/index.ts";

(window as unknown as { oknodDemo: unknown }).oknodDemo = {
  init,
  mountWidgets,
};
