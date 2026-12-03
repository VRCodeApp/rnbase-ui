# @-/dev.improve.rnbase-ui.testing.package

Run `vp run build:rn`, `vp run test:rn:package`, and `vp run test:rn:metro` from the repository root. See the [verification guide](../README.md) for coverage and tarball options.

Run `vp run test:rn:native-react-types` after the build to check the 46 colocated React specs and eight public type fixtures from the Base UI gitlink. The lane installs both tarballs in the same isolated React Native consumer used by the package check. It accepts the same tarball overrides and runs from the parity gate. The utility-spec lane runs separately through `vp run test:rn:package`.

The React lane reads the pinned Git objects, rewrites public imports to their exact `@rnbase-ui` specifiers, and imports private popup contracts from the installed declarations. Twenty-three fixtures need only import projection. The [platform projection](./-native-react-type-platform.ts) lists the edits in the other 31 fixtures for native event payloads, host props, refs, and Toast manager access. The lane retains the upstream equality helper and all 125 error directives, and shares portable inference, state, handle, and reason assertions directly from the pinned files.

Compatibility props such as link `href` and form attributes can still appear on public components. The render fixtures use the props of their actual React Native hosts. The native Tooltip input override selects a shared prop and uses its own TextInput ref contract, since the trigger's host ref is typed for View. Browser-specific render props, event constructors, and DOM refs remain covered by `vp run test:rn:types`.

Both NodeNext and bundler use TypeScript 7 with strict checking, the ES2023 library, and the `react-native` export condition. The runner matches the independently compiled React Native declaration diagnostics exactly, checks the selected paths against both packed manifests, and verifies that the compiler loads no DOM library or web declaration tree from either package. It also compiles the fixtures with their error directives disabled, checks three explicit compiler failures, and verifies that the browser condition selects the web Button declaration.

The strict native package check reads the six utility type specs from the indexed Base UI
revision and compiles them against the installed tarball under both NodeNext and Bundler
resolution with the `react-native` condition. The five store, selector, and controlled-state
specs retain their pinned assertion bodies. The check compares the upstream spec inventory and
verifies that the public imports used by each fixture resolve to the installed native declarations.

The `addEventListener` fixture retains the generic custom-event cleanup assertion on a structural
target. It also checks function listeners and their `this` binding, object listeners, cleanup
returns, and errors for mismatched listeners or targets that cannot remove a listener. These
cases from the upstream spec require browser-only overloads.

- `Window` infers `PointerEvent` for `pointermove`, returns a cleanup, and rejects a keyboard handler.
- A `div` created by `document.createElement` infers `KeyboardEvent` for `keydown`, returns a
  cleanup, and rejects a pointer handler. A DOM `Element` annotation on the `div` also infers
  `KeyboardEvent` and returns a cleanup.
- `window.matchMedia` infers `MediaQueryListEvent` for `change` and returns a cleanup.
