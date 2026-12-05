# Client-point movement across native siblings

The source is pinned at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Upstream `packages/react/src/utils/popups/interactions/useClientPoint.test.tsx` has blob `257bb6a8d6ca8d81b9e04dbb504e7222a057f988`. The branch starts at `3baf52c3` and retains `f540a487` in its ancestry. The previous Android ownership work for line 300 remains in place. [Virtual anchor ownership](client-point-ownership.md)

The line 169 sequence uses stock React Native 0.88.1 View managers, a 400 × 720 mdpi API 35 Activity and mouse `ACTION_HOVER_MOVE` from `ViewRootImpl`. The Java projection reports the hit View and its ancestry. The packed Fabric renderer receives the raw pointer coordinates at the original tag and reads the hook's measured anchor from the same live store. The fixture sets the open prop deterministically as the reference and outside Views retain their identities. The browser's synthetic page coordinates exceed the native window in some phases, so the distinct targets use in-bounds native coordinates.

| Checkpoint                    | Native movement | Anchor on the basis                   | Anchor with the scoped route |
| ----------------------------- | --------------- | ------------------------------------- | ---------------------------- |
| Closed, first reference move  | (60, 95)        | (60, 95)                              | (60, 95)                     |
| Closed, second reference move | (150, 110)      | (150, 110)                            | (150, 110)                   |
| Closed, outside sibling       | (95, 230)       | (150, 110)                            | (150, 110)                   |
| Open, reference move          | (85, 100)       | (85, 100)                             | (85, 100)                    |
| Open, outside sibling         | (48, 206)       | (85, 100)                             | (48, 206)                    |
| Closed again, outside sibling | (110, 230)      | Test stops at the preceding assertion | (48, 206)                    |

The Android open path follows the accepted pointer stream in the owning `PortalHost` when the hook already owns a valid cursor anchor and its positioner is mounted in that host. The first bubbling host identifies its local stream. Parent hosts still notify their earlier observers, while the open cursor path ignores nested-host movement. An outside move before the first reference sample cannot claim the anchor. Disabled state, unmount, and a foreign anchor replacement stop that hook's open updates. The earlier retained closed path still applies when a Tooltip retains its positioner in the host. The open path is Android-specific.

The coupled line 242 behavior is verified by the close and reopen sequence, explicit disable while open, and unmount with a surviving observer store. The private scoped route restores the real host after disable and retains a later foreign anchor through unmount. For lines 415 and 452, a stock move landing in the mounted popup pauses following. Its next outside move leaves the point intact. A return to the reference resumes following, including on the next outside sibling move. In the two-hook case, the second popup still follows while the first is paused and after it is unmounted. The literal browser window listener, DOM targets and browser coordinates remain outside this equivalence.

## Public Tooltip

Two controlled Tooltip replays keep the `open` prop true while a stock cursor reaches an outside sibling. With `trackCursorAxis="x"`, the same visible popup moves from center X=280 to X=110 after the native positioner's 64 ms measurement interval. The popup remains at Y=140. Movement outside its PortalHost keeps X=110. With `trackCursorAxis="none"`, it stays at the trigger center X=190. The pre-existing line 1481 retained case still reopens the same popup at X=100 after a closed in-host move and preserves X=280 for foreign, vetoed or absent input. Line 1713 still reports its zero-delay open request during native hover and mounts at the first Fabric commit. [Retained cursor and hover checkpoints](tooltip-retained-hover.md)

The matched API 35 JVM and renderer exchange models Android mounting and relays stock ViewManager events across the JNI boundary. Installed Fabric transport, real hardware and iOS remain outside this run.

## Reproduce

Use the [client-point ownership replay](client-point-ownership.md#reproduce) with the same native `HoverWrapperOwnershipTest`. Set `RNBASE_CLIENT_POINT_SIBLINGS_EXCHANGE="$exchange"` for the renderer and select `private-client-point-siblings-window.native.test.tsx`. Use a fresh exchange directory and the same matched React and Utils archives for each run. The [Tooltip replay](tooltip-retained-hover.md#reproduce) includes `open-follow` and `open-axis-none`. The [receipts](client-point-siblings.ndjson) include the measured points and stock target packets for the private and public variants.

## Matched archives and controls

The basis fails all four private replays at the first open sibling move. In the public basis control the tracked Tooltip remains at X=280 while `trackCursorAxis="none"` passes. The repaired pair passes four private sibling cases, 11 Tooltip cases, four inherited-anchor ownership cases, 11 stock hover ownership cases, and 326 focused renderer assertions. Strict fixture types pass. The catalog retains all 10,718 registrations and statuses. Only lines 169, 242, 415, and 452 gain Android evidence, and each remains dedicated-partial.

| React archive                  | SHA-256                                                            | One-member control result                                                        |
| ------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Basis `3baf52c3`               | `25cd2c6642f7d4dba08d80b7db9a42a47b05739eceb2d295566c72e8c78c6145` | Four private cases fail at the first open sibling.                               |
| Repaired                       | `4c1cbda74310b33c09ff1cc6b562cfce744b811af2d096055840081600aefad3` | All four private cases pass.                                                     |
| Remove open subscription       | `1e814f4c592a12033b79745d1e419e0b1f0bf84d0f3013fa7d60b05ed733c4b2` | All four fail at the first open sibling.                                         |
| Accept nested-host route       | `9049133996a2e7c2d5102566014bca20cb98cc53cc0153c2897d59ca4dc88eee` | The scope case fails at the nested host. The other three pass.                   |
| Skip pause over the positioner | `20775177e2ed52dc64a86d501498511def26cebc922ecf890220836dc7cb6086` | Pause and coexistence fail when the cursor enters the popup. The other two pass. |

The shared Utils archive SHA-256 is `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Each control changes only the compiled `useClientPoint.native.js` member.
