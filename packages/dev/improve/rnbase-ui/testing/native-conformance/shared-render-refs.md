# Custom-render callback refs on committed Fabric hosts

At Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, `describeConformance` expands 13 API declarations across 218 invocations and 15 alternate non-native button variants. It contributes 2,999 registrations. The shared behavior helpers outside the API group contribute another 852 registrations across 255 declarations. The census excludes the 684 audited class cases and their 1,150 original membership checks. [Pinned registration helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/describeConformance.tsx#L55-L74) · [Class audit](../device/shared-class-selectors-ios/README.md) · [Reproducible census](./__audit-shared-render-refs.cjs)

| Remaining API declarations                                       | Declarations | Registrations per declaration | Assertion scope before this audit                                                                                                      |
| ---------------------------------------------------------------- | -----------: | ----------------------------: | -------------------------------------------------------------------------------------------------------------------------------------- |
| Custom prop forwarding, including default, callback, and element |            3 |                           233 | Native tests inspect the forwarded accessibility props. The pinned browser checks read `lang` and `data-foobar`.                       |
| Style forwarding from the component and the render element       |            2 |                           233 | Native tests inspect the forwarded style. The pinned browser checks read serialized `style` and look for `color: green`.               |
| Custom root rendered by a callback or element                    |            2 |                           233 | Native tests check wrapper count, wrapped root, and its forwarded prop. The pinned browser checks read `data-test-value`.              |
| Callback refs to the custom-render host                          |            2 |                           233 | Native tests checked ref shape and agreement. An independent check against the committed host was missing.                             |
| Default root ref                                                 |            1 |                           218 | Native tests check the default ref interface and detachment. The pinned test checks `instanceof` against the expected DOM constructor. |

The largest other shared helper rows in the census expand to 48 executions each, for reading positioning values and anchoring a Viewport in both directions. These have narrower family coverage. The two custom-render ref declarations are tied at the largest API registration count. [Pinned prop assertions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/conformanceTests/propForwarding.tsx#L22-L100) · [Pinned default ref](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/conformanceTests/refForwarding.tsx#L13-L24)

| Pinned `prop: render` declaration                                               | Registrations |   Callback recipients per registration | Literal browser checks |
| ------------------------------------------------------------------------------- | ------------: | -------------------------------------: | ---------------------: |
| Line 74, `should pass the ref to the custom component`                          |           233 |                              Component |                    466 |
| Line 96, `should merge the rendering element ref with the custom component ref` |           233 |           Component and render element |                    932 |
| Total                                                                           |           466 | 699 mount checks and 699 detach checks |                  1,398 |

The two cases run across 38 families and 196 generated suites. The total includes 432 active public primary registrations, 30 public non-native button variants, two private ListboxSeparator controls, and two upstream-skipped NavigationMenu.Content registrations using the selected-item fixture. Each test independently locates the committed host with `testID="wrapped"`, verifies the wrapper arrangement and native tag, and checks that each public callback receives that very Fabric instance and later receives `null` at unmount. The test resolves the host from the mounted tree and leaves component-generated `nativeID` values intact. [Pinned ref cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/conformanceTests/renderProp.tsx#L74-L125) · [Fabric assertions](api.jsx) · [Host lookup](api-fabric.jsx)

The inventory records the original `tagName === Element.toUpperCase()` and `toHaveAttribute('data-testid', 'wrapped')` expressions for each recipient. `browserRenderRefTag` records the expected tag for the primary or alternate invocation. The 1,386 active public, six private, and six adapted browser expressions are source metadata. The committed native tag, testID and ref identity cover those behaviors, and the element case's two non-null checks also have native counterparts. The 464 active public and private registrations retain complete native coverage. The two adapted NavigationMenu.Content registrations retain their skip and partial status. The test uses React Native 0.88.1's Fabric renderer with a projected native tree. Literal browser spelling and installed iOS and Android execution remain outside this replay. [Exact inventory mapping](inventory.cjs)

The official combined gate shares one packed Fabric run between the 684 class selector cases and the 466 ref cases. Its audit expects distinct exact test titles even though the two groups use the same 218 source invocations. The ref counts require a passing result for every ref title, separately from the class checks. The combined inventory adds this evidence without adding cases to the ordinary renderer totals. [Combined gate](android-drawer-text-selection/README.md#run-the-platform-gates)

The catalog comparison against `41a9e085` found identical statuses, mapped titles, and counts for all 10,670 rows after removing the two browser metadata fields from the 466 ref rows. That includes all six shared popup-list outside-press registrations at helper lines 1005 and 1020. [Catalog generator](./__inventory.cjs) · [Outside-press tests](shared-list-outside.native.test.tsx)

On the integration based on `41a9e085`, the combined runner's freshly packed archives passed all 1,150 Fabric API checks together, all six shared outside-press tests, and all ten mounted Drawer platform checks. The ordinary API sweep passed 2,998 of 2,999 tests. The `Avatar.Image` component-style assertion expected opacity `0.375` from the caller and observed `0` while the image was loading. The same exact test failed with both the original `41a9e085` fixture and the integrated fixture against the same packed runtime. The repository-wide ordinary run was stopped after that baseline failure was confirmed.

The pristine package pair from `d47a0424` passed all 466 mounted checks and all 2,999 ordinary packed API tests. In the mutated pair, all 233 function-render checks passed and all 233 element-merge checks failed specifically at the render element's callback. The component callback still matched the mounted host in every mutation case. The audit matched each result to its generated suite and exact upstream-backed title. The pristine runtime required no repair.

| Package archive    | SHA-256                                                            |
| ------------------ | ------------------------------------------------------------------ |
| React, both stages | `07592838f3f0b62253bd78567142747130e4e847f216faea5c75aaad327bd583` |
| Utils, pristine    | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
| Utils, mutated     | `eae128f112b339cd1070f16d68e749a7312e7b1f38b4765f906431def0799d23` |

## Reproduce

Build and pack React and Utils with `vp run build:rn` and `pnpm pack --ignore-scripts` in each of `npm/@rnbase-ui/react` and `npm/@rnbase-ui/utils`. Extract each pair into its own staged app's `node_modules/@rnbase-ui`. Run this command once for the pristine stage and once for the mutation stage, with a different `report` for each.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_API_FABRIC=1 SELECT_PACKAGE_STAGE="$app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$report.modules.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern 'api--' \
    --testNamePattern 'should (pass the ref to the custom component|merge the rendering element ref with the custom component ref)$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" --json --outputFile="$report"
node "$fixture/__audit-shared-render-refs.cjs" "$mounted_report" "$mutation_report"
```

Pass no arguments to the audit command to print the census alone. Use just `--testPathPattern 'api--'` and the packed resolver without `RNBASE_API_FABRIC` for the ordinary prop, style, and ref suite. The mutation changes the single ref lookup return in `package/dist/native/getReactElementRef.js` in the Utils tarball to `return null;`. Set `pristine` and `negative` to the two archive directories and run this before staging the mutation.

```sh
mkdir "$negative"
cp "$pristine/rnbase-ui-react-0.1.0.tgz" "$negative/"
python3 - "$pristine/rnbase-ui-utils-0.1.0.tgz" "$negative/rnbase-ui-utils-0.1.0.tgz" <<'PY'
import gzip, io, sys, tarfile

utils_source, utils_negative = sys.argv[1:]
member = 'package/dist/native/getReactElementRef.js'
before = b'return (isReactVersionAtLeast(19) ? propsWithRef?.ref : reactElement.ref) ?? null;'
with tarfile.open(utils_source) as original, open(utils_negative, 'wb') as raw:
    output = gzip.GzipFile(fileobj=raw, filename='', mode='wb', mtime=0)
    matches = 0
    with output, tarfile.open(fileobj=output, mode='w') as modified:
        for entry in original:
            data = original.extractfile(entry) if entry.isfile() else None
            if entry.name == member:
                code = data.read()
                assert code.count(before) == 1
                changed = code.replace(before, b'return null;')
                entry.size = len(changed)
                data = io.BytesIO(changed)
                matches += 1
            modified.addfile(entry, data)
    assert matches == 1

def members(archive):
    with tarfile.open(archive) as tar:
        return {entry.name: tar.extractfile(entry).read() for entry in tar if entry.isfile()}

old, new = members(utils_source), members(utils_negative)
assert old.keys() == new.keys()
assert [path for path in old if old[path] != new[path]] == [member]
PY
```
