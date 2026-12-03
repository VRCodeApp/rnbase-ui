# Android overlay keyboard replay

The baseline ran the public React Native package at `99211e73cc834791644e37fbef43e3953215081e` on a Pixel 6 Android 16 API 36 emulator with React Native 0.88.1 Fabric. The React tarball SHA-256 was `18f6cb7b4de2c7a165fcf63ec8562fae2ecfcbc717964dc61228429a7913aeff`. The unchanged `com.helloworld` Debug APK SHA-256 was `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae`.

## Replay

Use a disposable copy of the compatible bare React Native application with its installed APK and install the public native React and utils packages under test in that copy. Copy `AndroidApp.tsx.txt` to the app as `App.tsx` and `metro.config.js.txt` as `metro.config.js`. Ensure that the app entry resolves this `App.tsx`.

```sh
stim start --json > metro.json
jq '{origin: ("http://10.0.2.2:" + (.port | tostring))}' metro.json > connection.json
python3 "$FIXTURE/android-replay.py" --metro metro.json --serial emulator-5556 \
  --bundle-id com.helloworld --evidence "$EVIDENCE" \
  --probe dialog kept combo-next combo-prev menu adjacent separated before hidden
stim logs --errors --json
stim stop --json
```

The replay uses agent-device for taps and snapshots and Android's `input keyboard` transport for Tab, Shift+Tab, Enter and Escape. Pass `--reuse-session` when the fixture is already running in the same agent-device session. The replay stores the full snapshots and a summary of app nodes. The Metro middleware records native module resolutions and ordered state, callback and focus observations. An accessibility focus request and a focused Android node are separate evidence.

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
