# @-/dev.improve.rnbase-ui.native

Native overrides mirror the upstream React package paths in `@overrides`.
The structural transform in `patch.ts` adapts the files listed in `overrides.ts` after the build stages the pinned upstream sources.
Run `vp run build:rn` from the workspace root to generate the package and `vp run @-/dev.improve.rnbase-ui.native#test` to check the structural patches.
