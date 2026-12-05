# Client point virtual anchor ownership

The native replay covers the pinned test that clears virtual references on unmount. A reference View and a positioner View mount before the hook. An independent `FloatingRootStore` starts with a virtual object whose `getBoundingClientRect` delegates to the reference host. The hook mounts enabled, then disables without receiving any pointer events. The test reads the exact override identity after disabling and removes only the hook. The same observer store and native hosts remain mounted. [Pinned useClientPoint.test.tsx:300](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useClientPoint.test.tsx#L300-L320) · [Archive hashes and receipts](client-point-ownership-observations.json)

The API 35 Window exchange projects actual ReactFabric View hosts through stock RN 0.88.1 Android view managers. At mdpi, the reference measures `[40, 100, 120, 32]` and the positioner `[40, 132, 80, 24]`. The renderer feeds those measured bounds back to the public ref getters. Android observes the same View identities before the hook mounts and after it unmounts. The two native frames receive no input and produce no pointer packets.

| Scenario                                         | Baseline override after disable → unmount | Repaired override after disable → unmount |
| ------------------------------------------------ | ----------------------------------------- | ----------------------------------------- |
| Reinstall the same virtual object while disabled | Original virtual → original virtual       | Reference host → null                     |
| Leave the disabled fallback in place             | Original virtual → original virtual       | Reference host → null                     |
| Install a separate virtual object while disabled | Original virtual → replacement            | Reference host → replacement              |
| Install a separate virtual object while enabled  | Replacement → replacement                 | Replacement → replacement                 |

The replacement delegates the same geometry to the same host. Its distinct object identity isolates ownership from geometry. The hook remembers the virtual anchor present when it attaches for an enabled interaction. Disabling releases that exact override to the measured reference host. Unmount clears the inherited object if reinstalled, or the fallback written by the hook if it still occupies the override. An override supplied later survives both operations.

The matched baseline was built at `f9739b67fd0295e01d78c9284f33efd113d22931`. The repair passed all four ownership scenarios, all nine mounted Tooltip cases, and 60 packed neighboring renderer tests. The Tooltip cases include the retained cursor reopen at line 1481 and the zero-delay dispatch and commit checkpoints at line 1713. The existing pointer-created reference case remains in the ordinary renderer suite.

Two archive controls each changed only the compiled `useClientPoint.native.js` member. Removing the inherited-anchor cleanup left the original override or the hook-installed fallback in the store after unmount. Running that cleanup unconditionally erased both distinct replacements. The first control passed both competing-owner cases, and the second passed both cleanup cases.

The comparison covers the mounted Android JVM exchange and the packed ReactFabric renderer. The native exchange substitutes JNI transport. Physical device delivery, simulator execution and the browser's literal DOM host are outside this run.

## Reproduce

Stage the matched React and Utils archives under `$packed/node_modules/@rnbase-ui`. Run both commands with the same fresh exchange directory. [Android JVM dependencies](README.md) · [Packed resolver](../README.md#native-useclick-phases)

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*HoverWrapperOwnershipTest' -PhoverWrapperOwnershipExchange="$exchange" \
  -PrnbaseTarball="$packed/rnbase-ui-react-0.1.0.tgz" \
  -PandroidJar="$androidJar" -PdependencyJars="$dependencyJars" -ProbolectricSdk="$robolectricSdk"
```

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$checkout/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" RNBASE_CLIENT_POINT_OWNERSHIP_EXCHANGE="$exchange" \
  node "$fixture/node_modules/jest/bin/jest.js" --runInBand \
  --config "$fixture/jest.config.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='private-client-point-ownership-window[.]native[.]test'
```
