# Retained Tooltip cursor and zero-delay hover

The mounted replay starts from `de4615c4` and uses the Base UI pin `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The upstream file blob is `d61f90ca57babb25b0d3ac618e025b74a827d9f1`. [Archive hashes and phase receipts](tooltip-retained-hover-observations.json)

| Pinned declaration                                                                                                                                                         | Mounted native counterpart                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [TooltipRoot.test.tsx:1481](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tooltip/root/TooltipRoot.test.tsx#L1481-L1520) | Open at X=280, close with the popup retained, move to X=100 on a sibling in the owning `PortalHost`, then reopen. The same popup and positioner must become visible with center X=100.                                                                                 |
| [TooltipRoot.test.tsx:1713](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tooltip/root/TooltipRoot.test.tsx#L1713-L1742) | Zero-delay stock mouse enter synchronously reports one `trigger-hover` request with the public trigger ref. The public open state and popup mount at the first Fabric commit. The mounted host is visible and settles into position without advancing the hover clock. |

The cursor replay preserves the original 300 × 40 trigger at (40, 100), 40 × 20 popup below it, and the two cursor X coordinates. The original dispatches a synthetic move on `document.body` at a point whose screen coordinates are inside the trigger. The API 35 mouse window hit test uses Y=195 for the second move to target the sibling, while tracking X only. Controlled close and reopen set the public `open` prop directly, preserving the cursor position between these inputs. Android's first hover packet supplies the mouse modality without a preliminary trigger click.

The matched baseline placed the popup at `[260, 140, 40, 20]`, then reopened it at `[170, 140, 40, 20]` whether the mouse moved or stayed still. Closing the mounted session clears the anchor override. The repair keeps the last cursor point available for a controlled reopen and lets a retained, closed Tooltip accept samples from its current `PortalHost`. The repaired retained popup reopens at `[80, 140, 40, 20]`. Both stock Views stay mounted and hidden through the close and the move. Native positioning is inactive while hidden, so the hidden layout remains at `[0, 0, 40, 20]` and the new sample is applied at reopen. No movement, a move outside that host, a prevented move inside it and a move after unmount all preserve X=280 when reopened. Turning off cursor tracking stays at the trigger center X=190.

At line 1713, the consumer's enter handler sees no request yet. The Tooltip then requests open within that stock pointer-enter dispatch. The following consumer move handler sees one request while the committed state is still closed and the popup is absent. The first post-dispatch Fabric commit has open state and a mounted popup. The Android projection measures visibility and sends back its actual bounds. The popup settles to `[170, 140, 40, 20]` at the same JS time of 0 ms. The delayed control remains closed at 99 ms, opens at 100 ms, and stays closed past the deadline if the pointer leaves at 99 ms. The browser's later DOM listener and same-stack `flushSync` semantics remain specific to the original browser case.

The fixture projects the committed public packed hosts into a 400 × 720 mdpi API 35 Activity with stock RN 0.88.1 view managers. It dispatches mouse-source `ACTION_HOVER_MOVE` through `ViewRootImpl`, relays stock RN pointer events at their actual tags through ReactFabric, and measures Android bounds, clipping, visibility and identity using the projected layout. The JVM exchange uses a substituted JNI transport and deterministic JavaScript time. Installed Android delivery, physical input, iOS and browser routing remain outside this replay.

The repaired archive passed all nine cases. The matched baseline passed four and failed all five cases that should restore a cursor anchor on controlled reopen. The same repaired archive passed 11 mounted ownership cases, six default-key window return cases, six generic-key window return cases, and 50 neighboring packed renderer tests. The mounted neighbors cover nested and disabled triggers, delayed handoff, departure and veto cancellation, Escape, window and Activity return, and intentional refocus. [Ownership replay](hover-wrapper-ownership.md) · [Window return replay](hover-trigger-window-return.md)

Each fault changes one compiled native member of the repaired React archive. The archive contents otherwise match, and all runs use the same Utils bytes.

| Fault                                                                                     | Observed failure                                                                                     | Passing controls                     |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Skip the closed-host sample assignment in `useClientPoint.native.js`                      | The retained popup reopens at X=280 after the sibling move to X=100.                                 | Still, foreign host, immediate hover |
| Skip the reopen layout effect's anchor restore in `useClientPoint.native.js`              | The retained, still and foreign-host cases reopen at the trigger center X=190.                       | Immediate hover                      |
| Render the portal only while mounted in `TooltipPortal.native.js`                         | The closed retained host is missing.                                                                 | Transient popup, immediate hover     |
| Start the zero-delay `show` callback after 1 ms in `useHoverTriggerInteraction.native.js` | The request and open state are both absent when the hover dispatch completes at 0 ms.                | 100 ms delay, canceled entry         |
| Hide the fixture's positioner in `popupPositioner.native.js`                              | The open request and Fabric commit remain, but the immediate and delayed hosts have no visible rect. | Canceled entry                       |

## Reproduce

Stage the matching React and Utils packages in `$packed/node_modules/@rnbase-ui`, and run the Android and Fabric halves concurrently with the same fresh exchange directory. [Android JVM dependencies](README.md) · [Packed public resolver](../README.md#native-useclick-phases)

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
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" RNBASE_TOOLTIP_RETAINED_HOVER_EXCHANGE="$exchange" \
  node "$fixture/node_modules/jest/bin/jest.js" --runInBand \
  --config "$fixture/jest.config.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='tooltip-retained-hover-window[.]native[.]test'
```
