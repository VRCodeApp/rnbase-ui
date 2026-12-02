# @-/dev.improve.rnbase-ui.build

From the repository root, initialize the Base UI submodule and install the workspace dependencies.

```sh
git submodule update --init
vp install
vp run build:rn
```

The builder reads the checked-in Git submodule pin and stages that commit's React and utility sources. The JSSG passes rewrite intrinsic JSX, the shared render path and Base UI module references. The builder stages the platform host adapters, applies the [general and file-specific JSSG rules](../configs/patching/com/github/mui/base-ui/README.md), and emits web and native JavaScript and declarations.

The web build bundles the locked React Native Web `createElement` graph, with the stylesheet factory patched to preserve upstream stylesheet adoption. Its third-party notices ship alongside the generated module.

The build copies the pinned Floating UI React DOM and DOM runtime modules and declarations into the web output and ships their MIT notices with both web formats. The web modules resolve React and React DOM from the consumer. The native exports use the platform-neutral Floating UI utilities and core.

Metro selects compiled modules under `dist/native` through the `react-native` export. The generated native entry modules forward to extensionless paths so Metro selects any matching native override. TypeScript selects the native declarations when the consumer includes `react-native` in `customConditions`. Browser bundlers and SSR bundlers that set the `module` condition use the ESM modules under `dist/web`. Node `require()` uses `dist/web-cjs`, and Node `import` forwards to the same CommonJS modules through ESM entry points under `dist/web-node`. Both Node loaders share component contexts and utility instances. The builder moves the compiled utilities into `npm/@rnbase-ui/utils/dist` and makes the generated components import them by public subpath. A successful build replaces both packages’ `dist` directories.

Run the verification from the repository root.

```sh
vp run test:rn:ast
vp run test:rn:package
vp run test:rn:metro
```

- The AST check runs the pinned JSSG CLI against upstream files and verifies that a second pass leaves the output byte-identical.
- The package check packs the current build and runs publint and Are the Types Wrong? on that tarball. It verifies strict offline installs, CommonJS and ESM export identity, server rendering in Node and Vite, browser bundling, and strict web declarations with Node16, NodeNext, and bundler resolution. The React Native fixture installs without React DOM and checks all native declaration entrypoints. The two optional date adapters are checked in a separate native fixture with their date libraries installed.
- The package check also runs upstream `code-infra validate-built-types` with zero package diagnostics and checks the published browser, Node import, and Node require root declarations with the Base UI API Extractor config. It installs the tools from the Base UI lockfile at the gitlink in a temporary workspace. A fresh workspace only needs the usual `vp install` and the initialized submodule.
- The Metro check bundles the same native entrypoints on Android and iOS from isolated packed installs. It checks their resolved graphs for React DOM and DOM positioning dependencies. Run `vp run build:rn` before this check.

Set `RNBASE_UI_TEST_TARBALL` and `RNBASE_UI_TEST_UTILS_TARBALL` to absolute tarball paths to run the package and Metro checks against specific artifacts. `test:rn:exports` uses the React archive.

`vp run test:rn:parity` runs generated and upstream jsdom, Firefox, and Chromium against one frozen dependency graph. Both browser audits use the same jsdom reports. The readiness gate also runs the React version matrix.

Replay both browser audits against retained case reports from the repository root.

```sh
node packages/dev/improve/rnbase-ui/build/__verify.ts --web-reports \
  "$generated_jsdom_json" "$generated_firefox_json" "$generated_chromium_json" \
  "$reference_jsdom_json" "$reference_firefox_json" "$reference_chromium_json"
```

In both modes each report must match its assigned role and engine, and its revision must match the Base UI gitlink in the repository index. Parity writes `audit.json` and `audit-chromium.json` for valid pairs next to the generated jsdom report and exits nonzero if a report is misfiled, stale, or fails its comparison.

Parity records assertion-only failures from a complete upstream reference as baseline results. A failing reference must include the Vitest run outcome recorded by the web runner. Missing cases, unexpected exits, suite errors, and unhandled errors still fail parity, and every active generated case must pass. Direct reference commands continue to return their test exit status.

`vp run pack:rn` builds from the pinned sources and creates both npm tarballs. pnpm writes the resolved public `@rnbase-ui/utils` version into the React tarball.
