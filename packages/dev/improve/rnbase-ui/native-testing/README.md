# @-/dev.improve.rnbase-ui.native-testing

Run `vp run build:rn` from the workspace root before running `vp run test:rn:native`.
Jest selects the generated React Native public exports and renders them with the React Native Testing Library.
Use `vp run @-/dev.improve.rnbase-ui.native-testing#typecheck` to verify the native consumer declarations.
