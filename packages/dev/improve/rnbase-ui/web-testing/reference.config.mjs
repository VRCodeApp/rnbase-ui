import { referenceResolution } from "#resolution";
import { upstreamRuntime } from "#inventory";
import { viteOptions } from "#vite-options";

export default viteOptions("upstream-reference", upstreamRuntime, referenceResolution());
