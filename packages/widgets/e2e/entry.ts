import { init } from "@oknod/core";
import { mountWidgets } from "../src/banner.ts";

(window as unknown as { oknodE2E: unknown }).oknodE2E = { init, mountWidgets };
