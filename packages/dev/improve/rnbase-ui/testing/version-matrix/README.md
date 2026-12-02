# @-/dev.improve.rnbase-ui.testing.version-matrix

Build with `vp run build:rn`, then run the complete matrix from the repository root.

```sh
pnpm -C repos/com/github/mui/base-ui install --frozen-lockfile
vp run --no-cache @-/dev.improve.rnbase-ui.testing.version-matrix#test
```

The command packs the existing output once and installs that tarball with strict peers in each profile. It runs the packed React 18 consumer, declaration checks, and comparisons of the original React, docs, and utility projects for React 18 and React Compiler. It deploys one private copy of the harness for the runtime suites and keeps the upstream fixture paths anchored to the pinned checkout. Chromium runs copy their driver into the corresponding fixture install and record its source digest and browser capabilities. The printed `summary.json` records each result, the tarball and dependency digests, and the raw reports and case audits. The React audit requires the four local focus-removal cases to pass in both environments. Runtime suites run without filename filters.

Pass `--stage "$ci_stage"` to reuse a retained `react18-ci` stage. Add `--react18-only` when running the React 18 comparison in a dedicated slot. The default command checks both profiles.

Pass `--references receipt.json` to reuse the React component reports. The receipt contains absolute paths in `stage`, `jsdom`, and `chromium` for React 18 and accepts the same fields under `compiler`. `stage` is the reference install directory, and `jsdom` and `chromium` are the raw Vitest case reports. An optional `generated` object under each profile accepts the same lane fields for the sealed package. Use `compiler.generated.stage` for the retained compiled package. The verifier runs omitted component lanes and the live docs and utility pairs. The generated lanes attach the sealed web files to the reference fixture install and keep both archive and lock digests in their reports.

Live and retained reference reports use the same checks. A complete reference may record failing upstream assertions together with the original exit code and exact failed case identities. Incomplete runs, unattributed exits, infrastructure errors, and generated assertion failures fail verification.

## Docs and utility projects

Run the additional CI projects independently after installing the pinned dependencies and building the package.

```sh
vp run --no-cache @-/dev.improve.rnbase-ui.testing.version-matrix#test:projects
```

Pass `--stage "$ci_stage" --compiler-stage "$compiler_stage"` to reuse the two packed stages. Pass `--project-lanes nonbrowser` for docs and jsdom utility pairs, or `--project-lanes chromium` for Chromium utility pairs. Use `--components-only --references receipt.json` with the main test command for an offline audit when the receipt includes both sides of every component lane. The printed scope and summary identify the projects selected by the invocation.

Docs keeps the upstream Node default and the original per-file environment annotations for both CI jobs. Each profile installs the pinned docs dependencies in a separate fixture directory and retains its lockfile. Utilities run in both jsdom and isolated headless Chromium. The original compiler runs use the authentic compiled package for bare utility imports and keep the original relative utility imports to source, as upstream CI does with its workspace aliases disabled. The packed variants use their archived web modules. The runner records the resolved React and external-store shim paths and compares test identities, duplicate occurrences, and original skip states for each project.

## Individual checks

Run the commands below from this directory. `prepare` also accepts a previously built tarball after the profile name. Each stage installs the tarball with strict peers and records its archive and compiled web SHA-256 digests.

```sh
node __run.mjs prepare react18
node __run.mjs consumer "$stage"
node __run.mjs types "$stage" public

node __run.mjs prepare react18-ci
node __run.mjs types "$ci_stage"
node __run.mjs reference "$ci_stage" jsdom
node __run.mjs generated "$ci_stage" jsdom
node __run.mjs reference "$ci_stage" chromium
node __run.mjs generated "$ci_stage" chromium
```

Set `stage` and `ci_stage` to the directories printed by their `prepare` commands. A runtime command accepts filename filters after the lane. The original fixtures and setup run unchanged. Component imports resolve through the packed browser exports or their matching compiled modules. Each run writes a JSON case report. Use `test:audit` from the [web test package](../web/README.md) to compare four manually collected full reports from the same stage.

For a focused timing check, set `RNBASE_UI_MATRIX_CASE_PATTERN` and pass at least one filename filter. The resulting report identifies the run as partial. `RNBASE_UI_WEB_WORKERS` sets the worker count, which is recorded in each report. The complete verification command uses one worker by default.

If the reference cases were collected before the tarball was sealed, set `RNBASE_UI_MATRIX_FIXTURE_STAGE` to the retained reference stage when running an individual generated lane. The runner verifies the fixture versions and package dependency fields before using that exact dependency install with the sealed web files. The report keeps the raw fixture lock digest, artifact lock digest, and both archive digests.

The upstream React 18 job pins React, React DOM, React Is, Scheduler, and React Router 7 while retaining React 19 declaration packages. `react18-ci` follows that job. The `react18` profile installs the same runtime and matching React 18 declaration packages for the stricter consumer check. Running the colocated upstream fixtures with React 18 declarations also exposes the upstream fixture assumptions about writable refs and `RefObject<T | null>`. [Base UI CI configuration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/.circleci/config.yml)

```sh
node __run.mjs prepare compiler
node __run.mjs compile "$compiler_stage"
node __run.mjs upstream-compile "$compiler_stage"
node __run.mjs reference "$compiler_stage" jsdom
node __run.mjs generated "$compiler_stage" jsdom
node __run.mjs reference "$compiler_stage" chromium
node __run.mjs generated "$compiler_stage" chromium
```

Set `compiler_stage` to the directory printed by `prepare compiler`. The compiler job applies Base UI's `infer` mode and React 17 compiler target to the packed generated TypeScript and JSX before the normal web emit. The React Compiler runtime shim supports that target in the React 19 consumer. The original is built in a private checkout of the pinned upstream revision using its frozen build dependencies and `release:build --enableReactCompiler`. Its public and internal imports resolve to the emitted ESM files. Both build digests and transformed module lists are recorded with the runtime reports. [Base UI workstream](https://github.com/mui/base-ui/issues/809) · [Pinned CI orb](https://raw.githubusercontent.com/mui/mui-public/54994858a4669d5d5a3553f29573524a882eb421/.circleci/orbs/code-infra.yml)

The web package declares React 18 and 19. React Native Web 0.21.4 supports those majors. The React 18 declaration range starts at `@types/react@18.2.72`, which provides `React.JSX` and drops the legacy Scheduler tracing type dependency. A React 17 smoke run with the bundled `createElement` passed basic refs and clicks and warned about `aria-description`. React Native 0.88.1 requires React `^19.3.0` when installed for the native platform.
