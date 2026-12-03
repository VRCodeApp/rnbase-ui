# Composite Button and Form activation on Space

Base UI is pinned to `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The Git blob for `packages/react/src/internals/use-button/useButton.test.tsx` is `74ea4038f1319bc34aa01dd31b718b9d6cd83eef`.

- **Line 507, dedicated partial.** A stock `Button type="submit"` is registered as an item through `Toolbar.Button render` inside the built-in Form. The delivered Space keydown submits once, with the actual Form and submitter refs and the named field value. The Form callback can cancel that submit event. A repeat keydown and the separate keyup produce no additional submissions. An ordinary press submits once, and the adjacent stock Button with an omitted type only activates its own handler. HTML form default actions and focus on a real platform remain outside the replay. [Pinned upstream case](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/internals/use-button/useButton.test.tsx#L507)
- **Line 536, browser-only.** The native declarations accept `Button type="reset"` and `Form onReset`. The built-in native Form has a submit route and an imperative validation action. It has no reset action, reset event dispatch, or field restoration. The renderer check observes an ordinary Button activation on keydown and again on a separate press, no activation on keyup, zero reset callbacks, and an unchanged edited field through all three phases. [Pinned upstream case](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/internals/use-button/useButton.test.tsx#L536)

The pristine `39a66b9e` pack submitted the Button without a consumer click handler. With a consumer click handler, the pristine pack passed the key and click vetoes and submitted on an ordinary press. On Space keydown, Toolbar invoked the click handler and consumed the key before the rendered Button could submit. The fix gives the rendered Button ownership of activation so its callbacks and Form action run together. The fixture also checks that consumer click cancellation still stops the Form action. [Native fixture](composite-form-space.native.test.tsx)

The renderer delivers key events to the mounted native Pressable props. It records the composite's focus marker after a focus event. It does not measure OS focus or dispatch physical keys. The package's Android button-specific keyboard registration is for an opted-in custom Button host, so this stock Button path depends on receiving the platform key event.

## Reproduce with isolated package archives

Build the revision under test with `vp run build:rn` in its workspace. Run this from the workspace containing the fixture and its dependencies. Set `package_root` to the built revision's workspace, or omit it to use the current workspace. Run the same fixture against the pristine revision and the fix.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
package_root="${package_root:-$PWD}"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-composite-form-space.XXXXXX")"
for pkg in react utils; do
  dest="$run/app/node_modules/@rnbase-ui/$pkg"
  mkdir -p "$dest"
  pnpm -C "$package_root/npm/@rnbase-ui/$pkg" pack --ignore-scripts --pack-destination "$run"
  tar -xzf "$run/rnbase-ui-$pkg-0.1.0.tgz" --strip-components=1 -C "$dest"
done
shasum -a 256 "$run/"*.tgz

SELECT_PACKAGE_STAGE="$run/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$run/resolution.jsonl" \
  node "$fixture/__run.cjs" --testPathPattern='composite-form-space\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" \
    --json --outputFile="$run/jest.json"

node "$fixture/__inventory.cjs" --results "$run/jest.json" > "$run/inventory.json"
```

The resolution log identifies the archived native exports. In the inventory, line 507 has one exact renderer result. Line 536 has no native mapping. The two supplemental cases cover cancellation and the observed reset boundary.

The pristine React archive SHA-256 was `416fba717bfed1a091a7b9a0e277e04b6f73526cf17f34245dc999afaf3f0d6c`. It passed two fixture cases and failed the uncanceled submit assertion after Space keydown. The repaired React archive SHA-256 was `e28c85d6a8488d26d1f0e2b609a06745a4b34a12fc11c7c913aae00d6be1ad14`. It passed all three fixture cases and the 331-test run covering adjacent Button, Toolbar, and Form suites. The Utils archive SHA-256 was `5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07` in both runs.
