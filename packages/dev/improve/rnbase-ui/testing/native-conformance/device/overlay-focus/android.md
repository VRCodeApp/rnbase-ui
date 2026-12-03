# Android overlay keyboard replay

The baseline ran the public React Native package at `99211e73cc834791644e37fbef43e3953215081e` on a Pixel 6 Android 16 API 36 emulator with React Native 0.88.1 Fabric. The React tarball SHA-256 was `18f6cb7b4de2c7a165fcf63ec8562fae2ecfcbc717964dc61228429a7913aeff`. The unchanged `com.helloworld` Debug APK SHA-256 was `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae`.

## Replay

Use a disposable copy of the compatible bare React Native application with its installed APK and install the public native React and utils packages under test in that copy. Copy `AndroidApp.tsx.txt` to the app as `App.tsx` and `metro.config.js.txt` as `metro.config.js`. Ensure that the app entry resolves this `App.tsx`.

```sh
stim start --json > metro.json
jq '{origin: ("http://10.0.2.2:" + (.port | tostring))}' metro.json > connection.json
python3 "$FIXTURE/android-replay.py" --metro metro.json --serial emulator-5556 \
  --bundle-id com.helloworld --evidence "$EVIDENCE" \
  --probe dialog kept combo-next combo-prev menu adjacent separated before hidden \
  adjacent-reverse separated-reverse before-reverse
stim logs --errors --json
stim stop --json
```

The replay uses agent-device for taps and snapshots and Android's `input keyboard` transport for Tab, Shift+Tab, Enter and Escape. Pass `--reuse-session` when the fixture is already running in the same agent-device session. The replay stores the full snapshots and a summary of app nodes. The Metro middleware records native module resolutions and ordered state, callback and focus observations. An accessibility focus request and a focused Android node are separate evidence.

The Popover replay accepts a repeatable `--arrangement` option. The three values reproduce the contained trigger, the detached trigger, and both detached triggers through the public `Popover.createHandle()` API. `--retained-apk` opens the already-installed app without relaunching it through the device CLI. `--single-pass` skips the extra fresh-open Combobox repeat and Menu Escape control. The reverse routes preserve the pinned layout's trailing outside input and may omit the `afterTrigger` input used by the forward case.

```sh
python3 "$FIXTURE/android-replay.py" --metro metro.json --serial emulator-5562 \
  --bundle-id com.helloworld --evidence "$EVIDENCE" --session rn-popover-hardware-matrix \
  --retained-apk --single-pass \
  --arrangement contained --arrangement detached --arrangement multiple-detached \
  --probe combo-next combo-prev menu adjacent adjacent-reverse separated separated-reverse before before-reverse
```

Read the `*-initial` checkpoint before treating a later input tap as evidence of automatic focus. The inside editor tap establishes native focus for layouts that need that precondition. The events record native callbacks and focus requests separately from the Android snapshot's focused node. A physical Tab result depends on the installed platform's traversal. The packed renderer independently checks how the public components handle a delivered Tab or an accepted focus destination.

## Observations

| Case                                         | Android baseline                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Short Dialog ScrollArea                      | The viewport measured 200 × 200 and the content measured about 100 points tall. The open Dialog issued a popup accessibility focus request. The second forward Tab reached the outside `dialog-before` button, with a direct focus event and a focused Android button in the snapshot. Closing restored ordinary traversal. Reopening issued a new request and Shift+Tab still focused outside in the native trace. |
| Kept Popover                                 | Closed Tab reached the surrounding input and trigger without reaching the hidden content. Native host tag 712 persisted through the first open, close and reopen. The inside button was visible on both openings. Both opens requested focus for the popup, while the reopened snapshot still had the outside input focused.                                                                                        |
| Adjacent, separated and preceding placements | Tapping focused the inside editor. Forward Tab moved to the trigger in all three placements. On the fresh opening, Shift+Tab moved to the outside editor with actual blur and focus events and the public popup stayed open. The subsequent Tab reentered the editor.                                                                                                                                               |
| Nested Combobox                              | The native input press opened both original options. Forward Tab and Shift+Tab focused an Android dismiss control, with both the Combobox and Popover still open. Both outcomes repeated after a fresh opening.                                                                                                                                                                                                     |
| Nested Menu                                  | Opening focused the menu item. Tab went to the parent trigger and both overlays remained open. In the fresh opening, Escape closed the Menu once, returned focus to its trigger, and left the Popover open.                                                                                                                                                                                                         |
| Hidden child                                 | The stock button handled Hide and disappeared. Its initial Android focus was absent, so the capture leaves restoration from a focused hidden host unresolved.                                                                                                                                                                                                                                                       |

The scoped JSSG repair handles the demonstrated Android transfer from an observed focused Popover to the hosted app underlay. The public renderer checks accepted and canceled dismissal, the native event identity, continued outside input focus, and a fresh opening without a stale focus owner. Popup traversal direction and modal focus confinement need the native keyboard traversal path. The installed keyboard scope does not dispatch KEYCODE_TAB to JavaScript.

[Stock snapshots](android-baseline-checkpoints.ndjson) and [native event traces](android-baseline-events.ndjson) preserve the baseline. [The per-original audit](remaining-originals.md) records conditions and residuals.

## Exact default-open Dialog with short ScrollArea

The packed public native package at `7be2f4b` reproduced DialogRoot line 2125 on the same retained Debug APK. This fixture starts open with `modal="trap-focus"`, two outside buttons, and no trigger. Its 200 × 200 viewport enclosed a 100 × 100 styled child, measured as about 100.19 × 100.19 after Android pixel rounding. The [baseline capture](android-dialog-scroll-trap-baseline.json) contains the package and APK digests, checkpoint focus targets and ordered native event trace.

| Step      | Observed Android input focus                                                         |
| --------- | ------------------------------------------------------------------------------------ |
| Open      | The popup received an accessibility focus request. No focused app node was reported. |
| Tab       | Outside before                                                                       |
| Tab       | Outside after                                                                        |
| Shift+Tab | Outside before                                                                       |

The three keyboard steps had corresponding app focus events from the outside controls. The passive native JavaScript capture recorded no key-down or key-up phases. The popup remained present through the replay. The installed Android bridge exposes Tab to the Toast keyboard path and leaves Dialog's Tab to the normal Android window focus search.

For this case, use `AndroidDialogScrollTrapApp.tsx.txt` in place of `AndroidApp.tsx.txt` and run `dialog-scroll-trap-replay.py` with the same Metro and serial arguments. `--no-relaunch` skips the tool's forced-close preflight if that check times out. The replay waits for the fixture's unique content text. Add `--expect-contained` to require an observed in-popup focus owner at each checkpoint. A final foreground timeout in `agent-device close` occurred after all four snapshots. The isolated daemon released the claim, the app process was stopped, and the original debug preferences, IME, accessibility settings and reverse mapping were verified before handoff.

## Popover accepted-focus follow-up

The follow-up used `9f009f9` on `e8874bf`, a Pixel 6 Android 16 API 36 emulator, and the same Fabric Debug APK identified above. The installed public React archive had SHA-256 `fef64136ba79f2a42634fc706e370c267ebd4f9caf1142a39d37c19991c849e9`. The utils archive had SHA-256 `983b30b9aaad59ee12ec415195c87a00a2eeea5dd61de6c73586aa20f34b03d3`. TalkBack stayed off. The run used native Android key input and had no JavaScript event injection.

After tapping the Combobox input and observing both list options, physical Tab focused Android's button labeled Dismiss in all three arrangements. The app observed input blur and both popups remained open. Physical Shift+Tab reached the original trigger in the two detached arrangements. The app reported `focus-out` and removed only the Combobox list. The immediate contained snapshot still showed the editor focused and the list visible. The app trace for that case also recorded a trigger focus and Combobox `focus-out`. The trace has no action timestamps to establish whether that callback preceded the next tap. A preliminary layout had reached the contained trigger on two physical attempts, so the exact contained order remains unresolved. All three initial editor snapshots lacked native input focus before the tap.

Opening the Menu focused the native item in each arrangement. Forward Tab reached the Popover trigger, and the app first reported item blur, then Menu `focus-out`, then trigger focus. The Popover remained visible. The pinned web test starts with focus on the Menu popup and expects the following inside button. The `Dismiss` button and the remaining native traversal differences are recorded below.

The renderer verifies the required destinations separately. It delivers focus to the originally specified host, checks native event identity and dismissal, and proves each veto independently. During a held exit, it delivers Tab to the trigger and focus to the following input. That input keeps focus through the exact popup's animation completion and unmount. The Android captures establish which node the OS selected. Automatic initial focus remains unverified where the fixture tapped an editor or Android focused the Menu item instead of the Menu popup.

| Pinned `PopoverRoot.test.tsx` row | Contained trigger                                                                       | Single detached trigger           | Multiple detached triggers        |
| --------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------- | --------------------------------- |
| 1162, adjacent forward            | Trigger, popup open                                                                     | Trigger, popup open               | Trigger, popup open               |
| 1187, Combobox forward            | Dismiss, both open                                                                      | Dismiss, both open                | Dismiss, both open                |
| 1238, Combobox reverse            | Immediate snapshot shows editor and both layers open. Trace also records trigger focus. | Original trigger, Combobox closed | Original trigger, Combobox closed |
| 1351, separated forward           | Exact layout pending                                                                    | Original trigger, popup open      | Original trigger, popup open      |
| 1458, preceding forward           | Exact layout pending                                                                    | Original trigger, popup open      | Original trigger, popup open      |
| 1680, Menu forward                | Original trigger, Menu closed                                                           | Original trigger, Menu closed     | Original trigger, Menu closed     |

The contained pilot reached the original trigger in the separated and preceding forward layouts. In its reverse probes, Shift+Tab moved to the input after the trigger in all three layouts. The adjacent and separated popups were already absent at that checkpoint. The preceding popup was still visible and was absent by the following Tab, which reached the trigger. The pilot shared an after-trigger input and differed from the pinned trailing-input setup. The exact reverse and reentry sequences in 1287, 1378 and 1484 remain open. The handed-off AVD went away after the recovered detached run and device-state restoration. The next attempt to open the contained layouts returned `device 'emulator-5562' not found`.

[Physical keyboard checkpoints](android-popover-checkpoints.ndjson) and [app-side focus and dismissal events](android-popover-events.ndjson) preserve the completed observations. [The Popover ledger](../../popover-remaining-originals.md) records the residual scope for each original.

## Contained trigger traversal on the packed candidate

The replay used the native public package built from `cf54b3c1196d5cd5d66c32007bc479ca1e978420`. Metro resolved the React and utils exports from the unpacked tarballs. Their SHA-256 sums were `2bde021cd9774c69c755f03bca33ad0fdc6e252fbabf40ab36f7a4604e6b927b` and `17d6bebd5d176cf559f86b594ebe90e755b036bdb5cae879501b15fc1bd4615a`. The warm Pixel 6 Android 16 API 36 emulator used the unchanged RN 0.88.1 Fabric APK identified above. TalkBack stayed off.

The script keeps the separate trailing editor and includes the input immediately after the trigger only in the source rows that have one. The initial snapshots had no focused app node, so each route starts its key sequence after an explicit tap on the inside editor. In particular, that tap supplies the focus precondition for line 1378 manually. Android's `input keyboard` delivered all physical keys.

| Pinned Root line | Stock hardware observation                                                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1351             | Physical Tab focused the original trigger and the popup stayed open. The expected after-trigger editor was present.                                                     |
| 1458             | With the portal before the trigger in source order, physical Tab focused the original trigger and the popup stayed open. The expected after-trigger editor was present. |
| 1287             | Shift+Tab focused the trailing editor and dismissed the popup. Tab then focused the trigger with the popup closed.                                                      |
| 1378             | With the intervening input present, Shift+Tab skipped to the trailing editor and dismissed the popup. Tab then focused the trigger with the popup closed.               |
| 1484             | With the portal before the trigger in source order, Shift+Tab focused the trailing editor and dismissed the popup. Tab then focused the trigger with the popup closed.  |

All three reverse traces show one `focus-out` callback, an accepted trailing-editor focus event, and trigger focus after the following Tab. The packed renderer separately verifies close on the expected target of each forward row and an open-popup round trip when the pinned reverse destinations accept focus. The physical after-trigger destination, trigger-to-popup round trip, and both detached reverse arrangements remain open. The close command's final foreground check timed out after capture. The app process stopped, the agent-device daemon released its claim, Metro stopped, and the emulator's debug preferences, input method, accessibility state, APK and reverse mappings matched the entry snapshot before handoff.

[Contained checkpoints](android-popover-contained-traversal-checkpoints.ndjson) and [app-side trace](android-popover-contained-traversal-events.ndjson) preserve the observations.
