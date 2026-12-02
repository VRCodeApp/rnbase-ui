import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { upstream } from "@-/dev.improve.rnbase-ui.web-testing";
import { generatedWebResolution } from "@-/dev.improve.rnbase-ui.web-testing";
import { upstreamRequire } from "#stage";

export async function startFixtureSite(lane, { artifact, directory }, reference = false) {
  const { build, loadConfigFromFile, preview } = await import(
    pathToFileURL(upstreamRequire.resolve("vite")).href
  );
  const root = join(upstream, "test", lane);
  const label = reference ? `${lane}-reference` : lane;
  const outDir = join(directory, `${label}-site`);
  const previousEnv = process.env.NODE_ENV;
  const previousAliases = process.env.MUI_DISABLE_WORKSPACE_ALIASES;
  process.env.NODE_ENV = "production";
  restore("MUI_DISABLE_WORKSPACE_ALIASES", reference ? undefined : "1");
  try {
    const { config } = await loadConfigFromFile(
      { command: "build", mode: "production" },
      join(root, "vite.config.mjs"),
      root,
    );
    // These plugins are dependencies of the pinned docs workspace under pnpm.
    const postcss = upstreamRequire(join(root, "postcss.config.js"));
    const docsRequire = createRequire(join(upstream, "docs/package.json"));
    const plugins = Object.entries(postcss.plugins).map(([name, options]) =>
      docsRequire(name)(options),
    );
    await build({
      ...config,
      configFile: false,
      cacheDir: join(directory, `${label}-build-cache`),
      plugins: reference ? config.plugins : [generatedWebResolution(artifact), ...config.plugins],
      resolve: { ...config.resolve, dedupe: ["react", "react-dom"] },
      css: { ...config.css, postcss: { ...postcss, plugins } },
      build: { ...config.build, outDir, emptyOutDir: true },
    });
  } finally {
    restore("NODE_ENV", previousEnv);
    restore("MUI_DISABLE_WORKSPACE_ALIASES", previousAliases);
  }

  const server = await preview({
    configFile: false,
    root,
    build: { outDir },
    preview: { host: "127.0.0.1", port: 0, strictPort: true },
  });
  return {
    baseURL: `http://127.0.0.1:${server.httpServer.address().port}`,
    close: () => server.close(),
  };
}

function restore(name, previous) {
  if (previous === undefined) delete process.env[name];
  else process.env[name] = previous;
}
