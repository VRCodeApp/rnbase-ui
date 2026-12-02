# @-/dev.improve.rnbase-ui.configs.patching.com.github.mui.base-ui

The build works from a fresh archive of the Base UI gitlink. Put a reusable syntax rule in the general JSSG transform when it can handle a change across the source tree. The intrinsic JSX and style rules are examples. Native behavior shared by a component family belongs in [the general rules](_lib/general/). Shared utilities are private workspace packages under `_lib/<utility>/`. Each exports its API through `+.ts`. Declare the helpers a patch uses in its own package manifest.

Add a private patch package only for an upstream module that needs further adaptation. Mirror its exact, case-sensitive path under `files/`, including the filename and extension. Its `+.ts` default export describes the shared or native edits. An ordinary component such as `packages/react/src/accordion/header/AccordionHeader.tsx` works through the general transform alone.

A native edit runs on a staged copy of the pinned module. A matching family rule runs first, then any remaining file-specific edit, and finally the shared host and import transforms. Select the smallest useful syntax node, and preserve the surrounding implementation. Use `createModule(reason, source)` for additional native capabilities with no upstream implementation, such as a portal destination or a hardware keyboard bridge. Its path is the intended new module path. The build rejects collisions, missing targets and ineffective native edits.

Native utility type adaptations use `nativeDeclaration(root)` in the package for the original utility source. These edits run on its compiler-emitted declaration after splitting the utility package. Shared type rules resolve native host refs within that package.

A source shared across platforms can use `nativeRuntime(root)` when only the emitted native JavaScript needs an edit. The build still uses TypeScript for type-aware React factory resolution, inferred declaration emission and host-type import binding. The web and native host adapters are directly tested implementations owned by the host package.

Run `vp run test:rn:ast` for the pinned transforms and drift controls, then `vp run build:rn` for both package builds.
