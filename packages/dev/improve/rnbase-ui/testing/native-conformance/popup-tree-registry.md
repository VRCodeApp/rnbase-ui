# Popup tree registry containment

Four pinned `PopupTreeRegistry` declarations exercise containment through stock React Native 0.88.1 View and Pressable refs. The fixture compares the committed refs with Fabric's document lookup and verifies that they use React Native's `Node.prototype.contains` and `compareDocumentPosition`. The shared harness projects the committed Fabric tree for the `NativeDOM` calls. Installed Android and iOS execution is outside this replay. [Pinned tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/tree/PopupTreeRegistry.test.ts) · [Fabric fixture](private-popup-tree-registry.native.test.tsx)

| Pinned line | Measured assertion                                                                                                                                                                                                        |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 29          | The registry returns the exact node and its descendant list. Removing the node clears the lookup, list and containment result while the parent View still contains the target. A sibling outside the popup stays outside. |
| 223         | An open descendant contains its target. A closed descendant counts only with `includeClosed`. A node's own popup stays outside its descendant query.                                                                      |
| 242         | The open child's trigger itself and a distinct mounted child count only with `includeTriggers`. After unmount, the saved trigger ref still contains itself.                                                               |
| 257         | The closed child's trigger itself and a distinct mounted child require both `includeClosed` and `includeTriggers`. The self-containment assertion also runs with a detached trigger ref.                                  |

The floating browser fixtures build their parent and child with `appendChild` before either is attached. The native fixture exercises the ancestry of a committed parent and child. After Fabric replaces the popup and trigger hosts, the old refs report disconnected. Their old descendants are absent from the registry query, and descendants of the replacement hosts count only after the registry snapshot receives the new refs. The catalog records the four original rows as `dedicated` native-internal checks and the replacement case as one `native-contract`. [Exact inventory bindings](selection-popup-utilities.cjs)

## Packed verification

The package build from `28b7254efe412540a23bf575cc8abb250e6f6773` passed 27 tests across five packed suites. The exact inventory audit found zero missing, duplicate or unmatched results. The identity-only control changes `if (parent.contains(child))` to `if (parent === child)` in the packed Utils `dist/native/shadowDom.js`. All five Fabric registry tests fail at the positive `descendantContains` assertion for a distinct child, after their direct host checks pass. The 12 generated registry tests pass, as do the same-ref trigger assertions that precede the failing child queries. React's archive is shared by both runs.

From the repository root, run `vp run build:rn`, pack `npm/@rnbase-ui/react` and `npm/@rnbase-ui/utils`, and extract the packages under `node_modules/@rnbase-ui` in a temporary app directory. Point `stage` to that app and `receipts` to an empty output directory. Point `identity_only_stage` to an isolated copy containing the one-line Utils control. The control path filter selects the two registry suites.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
run_registry() {
  SELECT_PACKAGE_STAGE="$1" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
    SELECT_PACKAGE_RESOLUTION="$receipts/$2-modules.ndjson" \
    node "$fixture/__run.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
    --testPathPattern "$3" --json --outputFile "$receipts/$2-jest.json"
}
run_registry "$stage" positive \
  'private-popup-tree-registry|tree--PopupTree|popup-target-ancestry|private-floating-delay-group'
run_registry "$identity_only_stage" identity-only 'private-popup-tree-registry|tree--PopupTreeRegistry'
```

The local evidence directory at `~/Library/Caches/rnbase-ui/popup-tree-registry-28b7254e/` contains the archive hashes, member-level control diff, resolver logs and both Jest receipts. `audit-summary.json` records the original and verified dispositions, outcomes and exact binding checks for both runs.
