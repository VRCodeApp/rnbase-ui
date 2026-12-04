import { generatedWebResolution } from "#resolution";
import { runtimeFiles } from "#inventory";
import { viteOptions } from "#vite-options";

const artifact = process.env.RNBASE_UI_WEB_ARTIFACT;
if (!artifact)
  throw new Error("The generated runtime tests require a snapshot of the web artifact.");

const config = await viteOptions("rn-to-web", runtimeFiles, generatedWebResolution(artifact));
if (config.test.browser) {
  config.optimizeDeps = {
    include: ["use-sync-external-store/shim", "use-sync-external-store/shim/with-selector"],
  };
}
export default config;
