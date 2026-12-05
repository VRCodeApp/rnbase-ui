import { basename } from "node:path";
import { upstreamRuntime } from "#inventory";
import { referenceResolution } from "#resolution";
import { viteOptions } from "#vite-options";

const config = await viteOptions("dismiss-ime-reference", upstreamRuntime, referenceResolution());
const mutation = process.env.RNBASE_DISMISS_IME_WEB_MUTATION;
if (mutation) {
  const guards = {
    "drop-end-tick": "compositionEndPendingRef.current || ",
    "drop-mark": "native.isComposing || ",
  };
  const term = guards[mutation];
  if (!term) throw new Error(`Unknown IME control ${mutation}`);
  config.plugins.push({
    name: "dismiss-ime-counterfactual",
    enforce: "pre",
    transform(code, id) {
      if (basename(id) !== "useDismiss.ts") return;
      const guard = "compositionEndPendingRef.current || native.isComposing || isImeKey";
      if (!code.includes(guard)) throw new Error("Missing pinned Escape guard");
      return code.replace(guard, guard.replace(term, ""));
    },
  });
}
config.test.setupFiles.push(
  new URL("./use-dismiss-ime-reference.setup.mjs", import.meta.url).pathname,
);
export default config;
