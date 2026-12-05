# Drawer drag styling during a suspended render

The style getter captured before a native Drawer gesture now reports the current movement. On a 40-point drag the saved getter, current getter and mounted popup all report `translateY: 40` through the retry of a suspended render. The popup keeps the same Fabric host. On the baseline, the popup reached 40 while the saved getter still returned zero.

## Pinned assertion

Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, `src/utils/useSwipeDismiss.test.tsx:655–740`, saves the latest getter rendered while `swiping` is false. It dispatches a primary mouse down at (0, 0), a stationary baseline move, and a move to (0, 40) with `movementY: 40`, flushing microtasks after each event. It checks the element’s inline `transition` is `none`. It then calls the saved getter and checks its `transition` is `none` and its `transform` matches `translate3d(0px, 40px, 0)`, accepting `0px` for the last coordinate. The fixture configures `--x` and `--y`. The CSS-variable assertion belongs to the adjacent line 605 case. The retained call stands in for a lagging ReactDOM render. The exact line 655 test passed against the pinned source in jsdom.

## Native observations

The fixture mounts the exported Drawer inside Strict Mode with a concurrent ReactFabric root. It starts a transition that renders the popup with a revised accessibility label at rest and then suspends before committing. The original label stays mounted. The test delivers the same positions as native touch events to the popup. React Native grants its viewport the responder on the 40-point move. The harness observes the popup’s shadow props at the Fabric mounting endpoint.

| Checkpoint                                 | Saved idle getter | Current getter | Mounted popup                    |
| ------------------------------------------ | ----------------: | -------------: | -------------------------------- |
| Down and stationary move                   |                 0 |              0 | Original label, 0                |
| Move to 40 while the transition is pending |                40 |             40 | Original label, 40               |
| Retry with the gesture active              |                40 |             40 | Revised label, 40, same host tag |
| Release below the dismissal threshold      |                 0 |              0 | 0                                |
| Next gesture moves to 16                   |                16 |             16 | 16                               |
| Cancel the next gesture                    |                 0 |              0 | 0, same host tag                 |

The getter captured at 40 returned zero after release. Neither gesture requested dismissal. Each value in the table is the numeric `translateY` entry of a React Native transform array. Physical mouse delivery, OS frame presentation and the original inline CSS transition remain outside this Fabric replay.

## Reproducing the stale getter

The React archive at `bb487c7e` failed the saved-getter assertion on the first 40-point movement. With the repair, all 208 packed tests in 21 Drawer and gesture suites passed. The same archives passed 20 adjacent Android API 35 velocity cases across 110 mouse events. Those cases exercise responder and release behavior separately from the suspended-render test. [Fabric fixture](utility-swipe-dismiss-render.native.test.tsx) · [Android velocity replay](drawer-android-velocity-evidence.md)

Changing only the movement read in `dist/native/drawer/viewport/DrawerViewport.native.js` from `liveDrag.current` to the render's `drag` reproduced the zero on the first move. The other 33 swipe tests in the control run passed. The Utils archive was identical in all three runs.

| Package                | SHA-256                                                            |
| ---------------------- | ------------------------------------------------------------------ |
| Baseline React         | `a7c5335cc58ea60f5c5dafee676dcbfbbb819b39b459f1e343baa7c82da6c2ca` |
| Repaired React         | `f4baf00465f945ca388bde1b59e76e8e6d50a7a4f05676ab85f54e0580821ab4` |
| Reverted movement read | `63042347039689f8ba0f22679411c1c07ff2ee2676f7c0fe74b01eded1d8c159` |
| Utils                  | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

## Earlier package evidence

The archives were built locally from `56a5f4f0be3c4c54904fba66cbb91d89423e62a5` and packed with `pnpm pack --ignore-scripts`. The tests used React 19.3.1, React Native 0.88.1 and Jest 29.7.0. The packed resolver loaded `@rnbase-ui/react/drawer` and `@rnbase-ui/react/host` under the `react-native` export condition. The viewport, popup, pan hook and private context resolved inside the same archive. The observer, provider and popup loaded the same `DrawerViewportContext.js`.

| Archive                        | SHA-256                                                            |
| ------------------------------ | ------------------------------------------------------------------ |
| `@rnbase-ui/react@0.1.0`       | `8dba3c4b80406ec77b400fb2701ac04d8d3323c520f0658ea7b8939a30cc6a5d` |
| `@rnbase-ui/utils@0.1.0`       | `5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07` |
| Negative-control React archive | `03351ef82f30ae6ee7efd5912be37c0d97fc7f348b10c1c81dca63fe7a9f8b41` |

The negative control altered only `dist/native/drawer/popup/DrawerPopup.native.js` to use the initial getter when the consumer render function changed. It reached 40 during the gesture and passed the adjacent ordinary drag case. At retry the revised label committed with 0, failing the new public-host assertion. The baseline passed all 104 tests in nine focused suites, three Fabric harness tests and the strict native-conformance TypeScript check. The scoped inventory matched 89 upstream runs and 15 native contracts, with one exact `dedicated-partial` run for line 655.

The archives, resolver logs, negative patch, Jest results and scoped inventory are in `/tmp/rnbase-drawer-drag.V4cjJV`.
