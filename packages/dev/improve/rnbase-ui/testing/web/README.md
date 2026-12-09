# @-/dev.improve.rnbase-ui.testing.web

Build from the repository root with `vp run build:rn`. Then run these commands from this package or with `vp run @-/dev.improve.rnbase-ui.testing.web#<script>` from the repository root.

| Script                                                                                   | Coverage                                                                                                                       |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `test:jsdom`                                                                             | The 360 upstream React runtime test files in jsdom, including the upstream root and subpath export tests                       |
| `test:browser`                                                                           | The same 360 files in a fresh, headless Camoufox Firefox session, including cases that upstream enables only in a real browser |
| `test:chromium`                                                                          | The same 360 files in isolated headless Chromium, matching the engine used by upstream CI                                      |
| `test:types`                                                                             | The 46 colocated declaration specs and 8 public type fixtures against the generated web declarations                           |
| `test:exports`                                                                           | Node resolution against the packed tarball for default, browser, React Native and both declaration conditions                  |
| `reference:jsdom`, `reference:browser`, `reference:chromium`                             | Separate baseline runs of the original implementation at the upstream pin, including runtime skips                             |
| `test:audit <generated-jsdom> <generated-browser> <reference-jsdom> <reference-browser>` | Expected and observed case names by lane, including parameterized cases and environment-specific skips                         |

The generated runtime lanes also collect 14 local cases across three files. The package smoke checks that the root and subpath exports refer to the generated component and that React Native Web renders its host. Four regressions check focus recovery when a focused child is removed. Nine Popover regressions cover keyboard opening, native Tab order, and focus ownership. The test runner prints the path to a JSON report listing every collected case and fails when any expected file is missing or any reported file collects no cases. Pass a filename substring to a runtime script for a focused run.

The audit compares complete reports from the same pin. It fails for newly skipped cases, missing cases, failed generated tests, and incomplete collection. The ordinary audit also compares each report independently against the pinned upstream case population. This detects cases missing from both reports, including missing occurrences of duplicate titles.

Pass reports from the same browser engine to `test:audit`. The [strict parity gate](../README.md) also validates each report's assigned engine and indexed upstream revision. It requires every active generated case to pass and accepts complete reference assertion failures as baseline results when the report records a matching exit and no infrastructure or unhandled errors. The original Firefox run is the one exception. Upstream calls `setPointerCapture` with the synthetic pointer ids its tests fire, and Firefox rejects an id that no active pointer uses. The runner moves exactly that unhandled `NotFoundError` message to `rnbaseUi.vitestOutcome.baselineErrors`. Every other unhandled error still fails the report. The generated code guards these calls, so its runs keep the strict rule.

The ordinary runtime commands use the upstream retry budget of one retry with `CI=true` and zero when `CI` is unset. Reports store initial assertion failures and their attempts in `rnbaseUi.vitestOutcome.firstAttemptFailures`, with `flaky: true` for a case that passes on retry. The audit carries these diagnostics separately by lane and role. Acceptance uses the final assertion status and still checks coverage and runtime errors.

To refresh `ordinary-case-populations.json` for a new indexed pin, collect complete inventories from independent, unfiltered original jsdom, Firefox, and Chromium runs. From this directory, derive the candidate fingerprints with `node __derive-case-populations.mjs "$REFERENCE_JSDOM" "$REFERENCE_FIREFOX" "$REFERENCE_CHROMIUM"` and review the output before replacing the snapshot. Each fingerprint hashes sorted, newline-joined JSON tuples as UTF-8. The tuples contain the path relative to upstream, the suite titles, and the case title. Each occurrence contributes a tuple. Harness regression cases and result status do not enter the digest. The current Firefox and Chromium populations match. Both register 30 more occurrences than jsdom, from NumberField scrub-area and Tabs keyboard tests.

Each runtime invocation has isolated Vite and Vitest caches and a private dependency install deployed from the frozen workspace lockfile. The deploy prefers cached packages and can refresh registry metadata when pnpm requires it. The Vitest CLI, upstream test helpers, browser providers and generated package dependencies share that install. Set `RNBASE_UI_WEB_RUNTIME` to the printed frozen runtime directory to reuse the same install across lanes. Reports record its lockfile digest and list infrastructure and collection failures separately from failed assertions. Run `test:freeze` to exercise a workspace relink after the private install was created. The defaults are four workers for jsdom and three for Camoufox. Set `RNBASE_UI_WEB_WORKERS` to limit concurrency on a shared host.

Generated runs snapshot the compiled web package before resolving components. The audit checks the web file digest in both generated reports so a rebuild cannot mix production sources within a run or compare different artifacts across lanes. Set `RNBASE_UI_WEB_PACKAGE` to an existing snapshot package directory to use the same web artifact for another lane.

The declaration lane uses TypeScript 7 with the upstream compiler settings. It projects the emitted declarations beside the untouched spec files and resolves bare package imports through the generated exports. The separate public-type fixtures retain `skipLibCheck: false`.

The harness keeps the upstream test and helper identities. It resolves their component imports through the generated exports or the matching compiled file for relative source imports. Utility imports, mocks and reset hooks share the generated utility modules. The browser lane uses upstream environment guards and the Playwright provider with the installed Camoufox binary. On a CI host, install the same Camoufox Python distribution and fetch its browser. Set `CAMOUFOX_PYTHON` if that Python interpreter is outside the standard uv tool directory.

The fixture dependency named `@base-ui/react` declares a workspace alias to `@rnbase-ui/react`. The generated runtime resolver validates that alias against the published export map and rejects original Base UI imports originating inside the compiled artifact.

These are web conformance checks. The packed export check also verifies native file and declaration resolution. Runtime native conformance belongs to the native testing package.

The packed integration comparison passed all 10 unchanged end-to-end cases and matched all 247 paired screenshots in isolated headless Chromium. The [integration guide](../integration/README.md) documents the checked-in commands, artifacts, and Windows assistive technology lane.

## Firefox status at the pinned revision

The ordinary generated and reference Firefox commands default to the reviewed [three-fixture geometry patch](./firefox-fixtures.patch). The runner verifies the original bytes, stages disposable copies, and loads them under their original fixture paths. Reports identify the fixture mode, file hashes, and files loaded by Vite in `rnbaseUi.firefoxFixtures`. The ordinary audit requires matching modes and the reviewed content for both reports. This overlay applies only to the two ordinary Firefox commands.

The ordinary generated and reference Firefox commands skip two cases in `NumberFieldScrubArea.test.tsx` by exact test title. They expect immediate scrub cleanup or an immediate value commit on pointer-up. Both remain in the reports as skipped. `NumberFieldScrubArea.gecko.test.tsx` still tests that cleanup and commit occur after the 20 ms delay. The selection applies only to the ordinary Firefox commands.

Run the corrected default serially from the repository root with `RNBASE_UI_FIREFOX_FIXTURES` unset. Reuse the reference run's printed frozen dependency directory and provide the compiled package snapshot for the generated run. `CI=true` enables the upstream retry behavior.

```sh
CI=true CIRCLECI=true RNBASE_UI_WEB_WORKERS=1 \
  vp run --no-cache @-/dev.improve.rnbase-ui.testing.web#reference:browser
CI=true CIRCLECI=true RNBASE_UI_WEB_WORKERS=1 \
  RNBASE_UI_WEB_RUNTIME=/path/to/frozen/harness \
  RNBASE_UI_WEB_PACKAGE=/path/to/frozen/package \
  vp run --no-cache @-/dev.improve.rnbase-ui.testing.web#test:browser
```

To compare the untouched Firefox fixtures, set `RNBASE_UI_FIREFOX_FIXTURES=untouched` on both commands.

With the corrected default, generated Firefox exited 0 with 11,073 passes, 416 skips, zero failures, and zero unhandled errors. The original exited 1 with 11,049 passes, 416 skips, 10 assertion failures, and 33 unhandled invalid pointer IDs. Strict six-report replay exited 1 because of the original's unhandled errors.

The original assertion failures covered three Dialog and three Popover pointer-down focus-removal checks, three FloatingFocusManager restore-focus checks, and one Select closed-state typeahead reset.

The original synthetic pointer-capture errors occurred once in Slider, 25 times in Toast, and seven times in ScrollArea across 27 cases. The traces showed 32 exact dispatch frames and one inferred source line for the RTL ScrollArea thumb. The package passed all affected cases on the first attempt with zero unhandled errors.

### Earlier untouched-fixture runs

The earlier ordinary comparisons used Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, Camoufox 158.0.1-beta.41, Playwright 1.62.0, and one worker.

The original collected all 360 files and recorded 16 failed assertions and 33 unhandled invalid pointer IDs. The generated package collected all 362 files and had zero unhandled errors and seven failed assertions.

- The Combobox inner wrapper reset succeeded. Firefox also revealed the clipped active editor, moving its ancestor scroll position from 142 to 103. A plain DOM control reproduced that movement.
- The Drawer destination reached the expected scroll position of 280. The spy recorded two requests for one expected alignment scroll in the full generated run.
- NavigationMenu had three failures. Its measured two-line positioner height was 38.4px against the fixture's 36px target. Two hover cases sampled `auto` at the initial 700px width checkpoint. Both hover cases passed the focused original and generated comparison, with matching physical dimensions after the switch.
- Two NumberField assertions expected immediate scrub cleanup and a commit on pointer release. The dedicated Gecko fixture passed on both sides and confirms that the enabled state and zero commits persist until the shipped 20 ms delay finishes.

The focused follow-up used the pinned upstream Vitest 5.1.2 project and its CI retry budget, with Playwright 1.62.0 for the Camoufox transport. Both width assertions passed on the first attempt in the original and generated runs. The other five assertions failed on their first attempt on both sides. The touch-capable original Drawer case passed on retry. Generated Drawer still failed on retry, and both projects reproduced its scroll-position and duplicate-call failures across the focused runs.

Before the Popover keyboard fix, the complete ordinary runs with CI retries collected the same 360 original and 362 generated files. The original recorded 16 first-attempt failures, 14 final failures and 33 unhandled errors. The generated run recorded eight first-attempt failures, six final failures and zero unhandled errors. Each side had two retry recoveries. The two NavigationMenu width cases passed on their first attempt. The generated custom-div PopoverTrigger case failed the Shift+Tab focus assertion on both attempts.

The Popover successor collected 363 generated files. All 9,770 active jsdom cases and 11,078 active Chromium cases passed. In Firefox the upstream Popover keyboard case, all nine new Popover cases, and both NavigationMenu width cases passed on their first attempt. Before the scoped NumberField selection, five assertions remained red after retry.

In the final untouched-fixture runs, the NumberField selection brought both sides to 416 skips. Generated Firefox passed 11,070 active cases and failed three after retry, covering Combobox scrolling, Drawer alignment, and NavigationMenu height. The original reported 13 failed assertions and 33 unhandled invalid pointer IDs.

The original reports across ordinary jsdom, Firefox and Chromium and the React 18 and Compiler profiles exercised 11,447 upstream occurrences. All 28 remaining occurrences are guarded by the original source fixtures and retain their skips in every report.
