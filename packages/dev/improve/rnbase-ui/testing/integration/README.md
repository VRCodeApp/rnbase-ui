# @-/dev.improve.rnbase-ui.testing.integration

Run from the repository root with the upstream submodule initialized at the gitlink. On a clean checkout, install the pinned submodule workspace to make its public fixture dependencies available, including ESLint and the benchmark harness.

```sh
vp install
pnpm -C repos/com/github/mui/base-ui install --frozen-lockfile
vp run build:rn
vp run --no-cache @-/dev.improve.rnbase-ui.testing.integration#test
```

Pass one or more lane names after `#test` to run those lanes. The parity gate in the build package runs the local suite. Each invocation prints the upstream revision, archive and web hashes, and the directory containing its consumer install, reports, and local browser artifacts. The browser suites reuse the fixture checkout's Vite configuration and production CSS pipeline. The demos load Base UI utilities from the installed archive and use the test renderer's React peer.

| Lane                  | Coverage                                                                                                                                                                                            | Host requirements                                                |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `consumer`            | Imports packed web subpaths, checks Node ESM and CommonJS, and resolves browser and native export and type conditions, and compiles the original `test/public-types` fixtures with library checking | Node and TypeScript                                              |
| `upstream-lint-rules` | Original Base UI developer tooling tests from `test:lint-rules`                                                                                                                                     | Node and the pinned upstream ESLint install                      |
| `docs`                | Original docs project test files, including the filterable menu demo and per-file jsdom annotations                                                                                                 | Node and jsdom                                                   |
| `utils-jsdom`         | Original utility test files against the compiled utilities                                                                                                                                          | Node and jsdom                                                   |
| `utils-browser`       | Original utility test files with real browser layout and focus                                                                                                                                      | Headless Camoufox and the web test package’s Playwright provider |
| `utils-chromium`      | Original utility files under upstream's default browser condition                                                                                                                                   | Isolated headless Chromium                                       |
| `e2e`                 | Original scenarios against the built E2E site, with Playwright actions and assertions                                                                                                               | Isolated headless Chromium                                       |
| `regressions`         | Original route inventory and screenshot capture with local pixel diffs against upstream                                                                                                             | Isolated headless Chromium with the upstream font hinting flag   |
| `benchmark`           | Original smoke benchmarks with paired local measurements against the packed upstream pin                                                                                                            | Dedicated headless Chromium with native host rendering           |
| `screen-reader-list`  | Discovery for the original Guidepup specs                                                                                                                                                           | Node and the pinned Playwright test runner                       |
| `screen-reader`       | Original speech, focus, and keyboard assertions via NVDA                                                                                                                                            | Disposable Windows desktop with Chrome                           |

The runner uses the shared task-scoped browser launchers. Chromium is required by the original E2E and visual runners. Upstream CircleCI runs visual capture under `xvfb-run` and uploads the images to Argos. The local lane captures the packed artifact and untouched upstream and repeats both captures when a route differs with the same CSS pipeline, Chromium version, viewport, reduced motion setting, and fonts. It fails on regions whose pixels stay different across repeats and on routes whose packed and upstream dimensions disagree in every pairing. The report records the differing routes, dimensions, and repeatable pixel bounds even when other parts of the image vary. The Avatar demos wait for their real 600 ms fallback after the upstream image abort so both screenshots represent the same rendering phase. The original captures, pair diffs, and repeatable region masks stay in the run directory.

The E2E runner retains upstream’s `CIRCLECI` timeouts. Set `RNBASE_UI_E2E_TRACE=1` to record local Playwright traces. `RNBASE_UI_E2E_TIMEOUT_MS` overrides the default case timeout for diagnostics on a slow host and preserves per-case timeouts. Utilities retain the jsdom-only React 17 hydration cases and browser-only `visuallyHidden` cases. WebKit is an optional separate upstream unit project and requires its own permitted runner.

The docs, utility, and E2E lanes collect the pinned original fixtures under the same runner and environment before running the packed package. The case audit pairs each fixture path, suite path, title, and occurrence, then requires every active case to pass and every original skip to remain skipped. The reference inventory and audit are saved alongside the execution report.

## Local smoke benchmarks

The normal verification gate runs the smoke benchmarks. To reserve a quiet measurement window, run the performance lane on its own with the isolated headless agent-browser launcher.

```sh
vp run --no-cache @-/dev.improve.rnbase-ui.testing.integration#test benchmark
```

Set `RNBASE_UI_PACKED_ARCHIVE` and `RNBASE_UI_PACKED_SHA256` for the React tarball and `RNBASE_UI_PACKED_UTILS_ARCHIVE` and `RNBASE_UI_PACKED_UTILS_SHA256` for its utils tarball. The comparison builds and packs `@base-ui/react` and `@base-ui/utils` from the unchanged upstream checkout. Both production pages use the pinned benchmark toolkit, React profiling build, and original `smoke` file. The toolkit interleaves the variants in the same browser tab with its original per-case sampling, mount and update work, paint tracking, and interactions.

For separate build and measurement windows, run the same command with `benchmark-build` and save the printed artifact directory. Then use its recorded `run.json`.

```sh
vp node packages/dev/improve/rnbase-ui/testing/integration/__lane.mjs benchmark /absolute/path/to/integration-artifacts/run.json
```

The `benchmark` subdirectory holds the build receipt, browser capabilities, raw samples, and the pinned toolkit’s analysis. Missing cases, incomplete paired samples, and upstream execution errors fail the lane. Timing alarms are recorded for review with the measured environment. The reports stay local and require no CI credentials. Compare timings within a run, since the host, browser build, rendering backend, and system load affect the results.

## Windows screen reader

For the reviewed initial source delivery to `VRCodeApp/rnbase-ui`, the acceptance owner pushes the reviewed commit to `trunk`:

```sh
git push https://github.com/VRCodeApp/rnbase-ui.git HEAD:refs/heads/trunk
```

The `Packed RNBase UI Windows NVDA` workflow runs by manual dispatch on `trunk`. After approval to use headed Chrome on the disposable runner, dispatch it with the explicit browser option:

```sh
gh workflow run nvda.yml --repo VRCodeApp/rnbase-ui --ref trunk -f headed_nvda=true
gh run list --repo VRCodeApp/rnbase-ui --workflow nvda.yml --branch trunk --limit 1
```

The Ubuntu job builds from the pinned submodule and packs both public packages with pnpm. It uploads both npm tarballs and their `SHA256SUMS` in `rnbase-public-package-<attempt>`. Windows verifies both hashes before installing and serving the E2E fixtures. The reports record the React and utils hashes as `archiveDigest` and `utilsArchiveDigest`.

Guidepup requires a foreground Chrome window on an interactive Windows desktop to drive NVDA’s keyboard navigation and capture its speech. The hosted lane uses the runner’s Chrome channel in its disposable `windows-2025` desktop and a fresh Playwright browser session. The lane runs the two unchanged upstream specs with one worker. Together they cover the radio name, six filterable menu openings and one filterable submenu. The `rnbase-nvda-results-<attempt>` artifact contains `screen-reader.json` and `summary.json`. The speech gate requires every named case to pass on its first attempt. Collection, skips, missing cases and flaky results fail the gate.

To run against existing public tarballs on another disposable Windows desktop, install the workspace and pinned upstream dependencies. Set the four archive and digest variables as in the benchmark instructions, using absolute paths and lowercase digests. Set `RNBASE_UI_DISPOSABLE_NVDA_DESKTOP=1` to opt in and `CI=true` to select the same Chrome channel, then run the following command.

```powershell
node packages/dev/improve/rnbase-ui/testing/integration/__test-integration.mjs screen-reader
```

The `screen-reader-list` lane collects the cases without starting a browser or NVDA.
