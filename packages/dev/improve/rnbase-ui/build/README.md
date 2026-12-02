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

See the [verification guide](../testing/README.md) for tests and parity audits.

`vp run pack:rn` builds from the pinned sources and creates both npm tarballs. pnpm writes the resolved public `@rnbase-ui/utils` version into the React tarball.
