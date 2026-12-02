import flatcap from "eslint-plugin-flatcap";
import { configDefaults, defineConfig } from "vite-plus";

const generated = ["repos/**", "**/dist/**", "**/.build-*/**", "**/rnbase-metro-*/**"];

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: { ignorePatterns: generated },
  lint: {
    ignorePatterns: generated,
    jsPlugins: [
      ...flatcap.configs.oxlint.jsPlugins,
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
    ],
    overrides: [
      {
        files: ["vite.config.ts", "packages/dev/improve/rnbase-ui/**"],
        rules: flatcap.configs.oxlint.rules,
      },
    ],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true },
  },
  test: {
    exclude: [
      ...configDefaults.exclude,
      ...generated,
      "packages/dev/improve/rnbase-ui/{native-testing,web-testing}/**",
      "packages/dev/improve/rnbase-ui/host/*.native.test.{jsx,ts,tsx}",
      "packages/dev/improve/rnbase-ui/host/generated.web.test.tsx",
      "packages/dev/improve/rnbase-ui/native-conformance/**/*.native.test.{jsx,ts,tsx}",
    ],
  },
  run: {
    cache: true,
  },
});
