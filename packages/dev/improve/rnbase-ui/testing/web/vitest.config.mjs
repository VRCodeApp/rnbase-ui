import { generatedWebResolution } from "#resolution";
import { runtimeFiles } from "#inventory";
import { viteOptions } from "#vite-options";

const artifact = process.env.RNBASE_UI_WEB_ARTIFACT;
if (!artifact)
  throw new Error("The generated runtime tests require a snapshot of the web artifact.");

const config = await viteOptions("rn-to-web", runtimeFiles, generatedWebResolution(artifact));
// The compiled utilities install under node_modules. Vite must still own them,
// or upstream mocks such as React 17's `@base-ui/utils/safeReact` miss the
// relative imports inside them.
const utilities = /[\\/]node_modules[\\/]@rnbase-ui[\\/]utils[\\/]/;
config.test.server = { deps: { inline: [utilities] } };
if (config.test.browser) {
  // Chromium otherwise mocks through import maps, keyed by the resolved id. Vite
  // requests node_modules files with a `?v=` hash that id lacks, so the key
  // misses. Playwright's routes match the path, as they already do in Firefox.
  config.test.browser.importMapMocks = false;
  config.optimizeDeps = {
    include: ["use-sync-external-store/shim", "use-sync-external-store/shim/with-selector"],
    exclude: ["@rnbase-ui/utils"],
  };
}
export default config;
