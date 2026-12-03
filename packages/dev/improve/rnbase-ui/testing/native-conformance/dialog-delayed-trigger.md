# Detached Dialog server snapshots and delayed native mounts

The pinned Base UI revision is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The upstream `DialogRoot.detached-triggers.test.tsx` blob is `80aea7fbf015a5625fb607090e98633503e69e8c`. Both declarations map to one dedicated partial each in [the native fixture](dialog-delayed-trigger.native.test.tsx).

- **Line 315.** React's server dispatcher runs the public default-open Root and detached Trigger in the same render. The Trigger reports the button role, `trigger` ID, closed expansion and no `data-popup-open` in its native render props. A separate native mount registers the stock trigger host with the inert Dialog fallback store. Attaching the Root moves that registration to the live store and expands the same named host. A server render with the live Root already open still reads the same closed fallback. Detaching the Root restores the original fallback registration and closes the same host without an open-change request. The pinned test hydrates its server string and checks that the existing DOM button gains `aria-expanded="true"` and `data-popup-open` in place. Those hydration assertions remain browser coverage. [Pinned original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/root/DialogRoot.detached-triggers.test.tsx#L315)
- **Line 339.** The native Root commits open while Suspense keeps the trigger unmounted. The public handle closes the live store exactly once with reason `imperative-action` before the gate resolves. Server renders before mount, during the open delay and after the close consistently report the closed snapshot. The revealed trigger mounts closed with the original name and ID. Opening it by ID and closing it again update expansion and the popup marker on the same stock host. The pinned test delays same-tree DOM hydration and checks the closed `aria-expanded` state on the preexisting HTML button before and after reveal. Those DOM observations remain browser coverage. [Pinned original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/root/DialogRoot.detached-triggers.test.tsx#L339)

The server callback serializes the trigger text and captures the public Trigger's native render props. Native commits render the stock Trigger with its normal public ref.

## Packed verification

Both fixtures pass on the packages built at `0b8650441ec495e5146bef1d07a1dd1caecce61c`. The existing public native runtime already reproduced the portable behavior.

| Archive                     | SHA-256                                                            |
| --------------------------- | ------------------------------------------------------------------ |
| `rnbase-ui-react-0.1.0.tgz` | `6b7dbafba0178a7a1bb8e03e899d3c99ef4c99eb61210471fe92c6007b84ff8a` |
| `rnbase-ui-utils-0.1.0.tgz` | `5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07` |

The resolver trace shows the packed public Dialog entry, `DialogTrigger.native.js`, `DialogStore.native.js`, the Root and handle, and a single React 19.3.1 module shared with React DOM's `server.node.js`. Each negative control changes one runtime module in a separate React archive and reuses the unchanged utils archive.

| Control                                             | Detected regression                                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Read the live handle store on the server.           | Both cases report open server props while the attached root is open.                                    |
| Suppress registration in the Dialog fallback store. | Line 315 loses the mounted host from the fallback registry. Line 339 still passes.                      |
| Require a mounted trigger to close the root.        | Line 339 leaves the root open at the imperative close while Suspense is pending. Line 315 still passes. |
| Keep the native trigger's expanded prop false.      | Both cases lose the expanded named button when the live root opens it.                                  |

The packed replay passed 791 tests in 43 conformance suites and all 24 tests in the native overlay family suite. The catalog matched 756 upstream runs and 35 native contracts with zero missing, duplicate, pending or unmatched results. Three neighboring conformance suites emitted `act` warnings. The new fixture passed without warnings.

The official packed package and native React type checks passed under NodeNext and Bundler resolution. They verified 127 main native entries, two optional adapters, six pinned utility specs, 46 colocated React specs, eight public React fixtures and 125 pinned React negative assertions. Native diagnostics matched the independent React Native declaration baselines. Both workspace native TypeScript checks, `vp check`, `vp run check:rn:tooling` and `vp test run` passed.
