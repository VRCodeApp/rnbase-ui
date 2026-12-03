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
    settings: {
      flatcap: {
        rootDir: ".",
        definitionPackagesDir:
          "packages/dev/improve/rnbase-ui/configs/patching/com/github/mui/base-ui/files/packages",
      },
    },
    jsPlugins: [
      ...flatcap.configs.oxlint.jsPlugins,
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
    ],
    overrides: [
      {
        files: ["vite.config.ts", "packages/dev/improve/rnbase-ui/**"],
        rules: flatcap.configs.oxlint.rules,
      },
      {
        // Patch subpackages mirror case-sensitive upstream filenames, including extensions.
        // Their default export is executable JSSG configuration. Discovery verifies the
        // private package manifest and path together; the catalog has one authoring guide.
        files: [
          "packages/dev/improve/rnbase-ui/configs/patching/com/github/mui/base-ui/files/packages/*/src/**/+.ts",
        ],
        rules: {
          "flatcap/public-entrypoints": "off",
        },
      },
    ],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true },
  },
  test: {
    exclude: [
      ...configDefaults.exclude,
      ...generated,
      "packages/dev/improve/rnbase-ui/testing/{native,web}/**",
      "packages/dev/improve/rnbase-ui/testing/host/*.native.test.{jsx,ts,tsx}",
      "packages/dev/improve/rnbase-ui/testing/host/generated.web.test.tsx",
      "packages/dev/improve/rnbase-ui/testing/native-conformance/**/*.native.test.{jsx,ts,tsx}",
      "packages/dev/improve/rnbase-ui/testing/native-conformance/e2e-*.test.tsx",
    ],
  },
  run: {
    cache: true,
  },
});
