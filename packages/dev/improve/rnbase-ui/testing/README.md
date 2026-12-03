# @-/dev.improve.rnbase-ui.testing

- [AST transformations](ast/README.md)
- [Platform host](host/README.md)
- [Native runtime](native/README.md)
- [Native conformance](native-conformance/README.md)
- `vp run test:rn:native-e2e` replays the ten upstream end-to-end scenarios through the public React Native components. The [scenario inventory](native-conformance/e2e-scenarios.cjs) records the native assertions and remaining device or browser checks for each scenario.
- [Web runtime, types, and exports](web/README.md)
- [Packed package and Metro](package/README.md)
- [Packed integration](integration/README.md)
- [React version matrix](version-matrix/README.md)

Run the verification from the repository root.

```sh
vp run test:rn:ast
vp run test:rn:package
vp run test:rn:metro
```

- The AST check runs the pinned JSSG CLI against upstream files and verifies that a second pass leaves the output byte-identical.
- The package check packs the current build and runs publint and Are the Types Wrong? on that tarball. It verifies strict offline installs, CommonJS and ESM export identity, server rendering in Node and Vite, browser bundling, and strict web declarations with Node16, NodeNext, and bundler resolution. The React Native fixture installs without React DOM and checks all native declaration entrypoints. The two optional date adapters are checked in a separate native fixture with their date libraries installed.
- The package check also runs upstream `code-infra validate-built-types` with zero package diagnostics and checks the published browser, Node import, and Node require root declarations with the Base UI API Extractor config. It installs the tools from the Base UI lockfile at the gitlink in a temporary workspace. A fresh workspace only needs the usual `vp install` and the initialized submodule.
- `vp run test:rn:native-react-types` checks the pinned React declaration specs and public type fixtures against the packed native exports in a strict consumer without DOM libraries. See the [package checks](./package/README.md).
- The Metro check bundles the same native entrypoints on Android and iOS from isolated packed installs. It checks their resolved graphs for React DOM and DOM positioning dependencies. Run `vp run build:rn` before this check.

Set `RNBASE_UI_TEST_TARBALL` and `RNBASE_UI_TEST_UTILS_TARBALL` to absolute tarball paths to run the package and Metro checks against specific artifacts. `test:rn:exports` uses the React archive.

`vp run test:rn:parity` runs generated and upstream jsdom, Firefox, and Chromium against one frozen dependency graph. Both browser audits use the same jsdom reports. The readiness gate also runs the React version matrix.

Replay both browser audits against retained case reports from the repository root.

```sh
node packages/dev/improve/rnbase-ui/testing/__verify.ts --web-reports \
  "$generated_jsdom_json" "$generated_firefox_json" "$generated_chromium_json" \
  "$reference_jsdom_json" "$reference_firefox_json" "$reference_chromium_json"
```

In both modes each report must match its assigned role and engine, and its revision must match the Base UI gitlink in the repository index. Parity writes `audit.json` and `audit-chromium.json` for valid pairs next to the generated jsdom report and exits nonzero if a report is misfiled, stale, or fails its comparison.

Parity records assertion-only failures from a complete upstream reference as baseline results. A failing reference must include the Vitest run outcome recorded by the web runner. Missing cases, unexpected exits, suite errors, and unhandled errors still fail parity, and every active generated case must pass. Direct reference commands continue to return their test exit status.
