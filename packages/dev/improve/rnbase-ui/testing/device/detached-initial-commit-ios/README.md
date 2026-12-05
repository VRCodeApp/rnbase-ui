# Detached trigger migration in the first Fabric commit

Both pinned declarations are named `handle-backed root ownership › keeps a default-open root open while a detached trigger migrates after the initial commit`. They use a new ReactDOM root, render the open root before its detached trigger in one render outside `act`, then observe the trigger's `data-popup-open`, the popup's `data-open`, the public handle's open state, and zero open-change calls. They also check for unrelated console errors. The original comments describe a queued lost-trigger microtask running before the detached trigger migrates through its passive store subscription. [Preview Card line 169](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/preview-card/root/PreviewCardRoot.detached-triggers.test.tsx#L169) · [Tooltip line 342](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tooltip/root/TooltipRoot.detached-triggers.test.tsx#L342)

The native Preview Card renderer fixture places both siblings in one render and flushes effects in `act`. Its Tooltip counterpart renders the detached trigger first in an earlier commit. The installed fixture starts each fresh case from a regular timer task after an agent-device press. It puts the public Root and detached Trigger in the same update in the original root-first order. The fixture uses the ordinary Fabric scheduler and leaves the stock hosts and public components in place. [Preview Card renderer](../../native-conformance/preview-card-lifecycle.native.test.tsx) · [Tooltip renderer](../../native-conformance/tooltip-remaining.native.test.tsx) · [Installed fixture](App.jsx.template)

The public style callbacks log each rendering of the trigger and popup open state. Stable refs log attachment and detachment with the Fabric tag and a per-case identity token. Commit, passive, microtask, task and frame observers read the public handle state. The private registration and active-anchor fields are supplementary read-only diagnostics on that same handle. Measured native bounds and agent-device AX snapshots identify the settled mounted hosts. [Capture](capture.py)

## Installed Fabric measurements

Both default-open cases initially rendered the detached trigger as closed against the inert handle store. The root's subtree layout observer then saw an open public handle and a pending trigger ID, before the trigger ref attached. At the scene's passive checkpoint the trigger ref was present and registration was still pending. By the popup ref callback the root's registration and active anchor both resolved to the original trigger ref. The popup and trigger reported open before the first sampled microtask. Both families kept those refs and their open states through the sampled frame, two tasks and the 240 ms checkpoint, with zero close requests in that window.

The trigger measured `(72,300,120,42)` in both families. Preview Card kept trigger tag 32 and popup tag 38, and its popup measured approximately `(94.33,342,75.67,41)`. Tooltip kept tags 100 and 106, and its popup measured approximately `(94.33,259,75.67,41)`. The settled AX snapshots exposed both triggers and both popups. Preview Card's trigger was a Link and Tooltip's was a Button.

| Case in each family                | Baseline                                                                                                                           | Premature-loss control                                                                                       |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Default-open with trigger          | Migrated in the initial mount and stayed open with zero close requests                                                             | Same measured migration and open state                                                                       |
| Initially closed with trigger      | Trigger registered and stayed closed, with no mounted popup or callback                                                            | Same closed state                                                                                            |
| Default-open with missing trigger  | Handle stayed open with a pending ID and no active anchor. Popup ref mounted at the unpositioned origin and stayed absent from AX. | One `onOpenChange(false, reason: "none")` before the first sampled microtask. The popup unmounted by 240 ms. |
| Default-open, then remove by touch | Open through the initial observation. The later touch detached the trigger and produced an `outside-press` close.                  | Same removal and close outcome                                                                               |

The Next press can close the preceding case via `outside-press` after its observation window. The Remove action also sends an outside press, so its callback cannot isolate the lost-trigger path. The missing-trigger pair supplies that check. Both existing renderer cases passed on each archive.

### Browser ordering

The pinned ReactDOM tests describe the lost-trigger microtask running before the detached trigger's passive-subscription migration. In the installed same-commit Fabric traces, migration was already visible at the popup ref and first sampled microtask. The rollback therefore left both installed same-commit cases open and exposed the failure only when the trigger was missing. These receipts establish the portable open and identity outcomes on Fabric. The browser scheduler order, HTML attributes and filtered console assertion remain unobserved here.

## Archive and replay scope

The private branch starts at `28b7254efe412540a23bf575cc8abb250e6f6773`. The baseline archives were built at `d984fbd7c2d438bb465caa87d25fa98245e386f4`. The checkout diff between these revisions is confined to test files. The retained iPhone 17e runs iOS 27.2 (24B8117), RN 0.88.1 Fabric, React 19.3.1 and Hermes. [Exact source, archive and timeline receipts](observations.json)

| Archive                      | SHA-256                                                            |
| ---------------------------- | ------------------------------------------------------------------ |
| Baseline React               | `0b4da48f36f870058b0ebc87162262c887cc332b8abb7d901e3cdad92c7d5820` |
| Premature-loss React control | `f0e793b2a91b4f5383cc4ef448801a6e5818953c58c5c544f02aeafaf4df1351` |
| Utils in both lanes          | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The packed control removes the decision that distinguishes a still-pending trigger ID from a previously resolved trigger. It leaves the actual deferred lost-trigger callback, store subscription, registration and scheduler in place. Only the native popup-root module differs. [Control generator](make-lost-trigger-control.py)

### Reproduce

Put the baseline archive and utils in `$run/baseline/archives`. Save the checkout revision as `$run/source.txt` and the baseline build revision as `$run/pack-source.txt`. Use the exclusively assigned retained simulator in Shutdown. Stage the same fixture and RN 0.88.1 consumer dependencies for each lane.

```sh
python3 "$fixture/make-lost-trigger-control.py" "$run/baseline/archives" "$run/premature-loss/archives"
python3 "$fixture/../select-ios-page-scroll/stage.py" "$consumer_modules" "$lane/archives" "$lane/app" "$fixture/App.jsx.template"
(cd "$lane/app" && STIM_METRO_CACHE="$lane/metro-cache" stim start --json > "$lane/metro.json")
python3 "$fixture/capture.py" "$lane" --udid "$udid"
SELECT_PACKAGE_STAGE="$lane/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$lane/jest-resolutions.jsonl" \
  node "$suite/__run.cjs" --testPathPattern 'preview-card-lifecycle|tooltip-remaining' \
    --testNamePattern 'keeps a default-open root open while a detached trigger migrates after the initial commit' \
    --resolver "$suite/select-aligned-packed-resolver.cjs" --json --outputFile "$lane/jest.json"
python3 "$fixture/verify.py" "$run" > "$run/observations.json"
```

Raw native snapshots, Stim logs and archives are in `~/Library/Caches/rnbase-ui/detached-initial-commit-28b7254e`. Each source map matched 159 React modules and 31 utils modules, and both completed captures reported zero Stim runtime errors. An Orca restart interrupted the control's first launch before it collected cases. The app and saved system preferences were restored before the complete control replay. Both completed captures returned the iPhone to Shutdown with matching app files and eight saved settings domains. Both Metro listeners stopped.
