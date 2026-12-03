# Native screen-reader replay

The fixture uses the public packed Menu, PortalHost, Radio and RadioGroup exports. It copies the options, queries and default selection from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Its diagnostics record open provenance, native host focus callbacks, editor text, highlight callbacks and reader-enabled state. Announcements come from the system and the shipped components. The submenu is placed below its trigger to fit the phone viewport.

## Stage the public packages

Use a compatible bare React Native 0.88.1 Fabric Debug consumer with a retained native executable. The selected device and existing app must come from an exclusive handoff. The staging step supplies JavaScript to the retained app on private Stim Metro.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/screen-reader"
run="$(mktemp -d /tmp/rnbase-screen-reader-android.XXXXXXXX)"
mkdir "$run/packs"
vp run build:rn
pnpm -C npm/@rnbase-ui/react pack --ignore-scripts --pack-destination "$run/packs"
pnpm -C npm/@rnbase-ui/utils pack --ignore-scripts --pack-destination "$run/packs"
mv "$run"/packs/rnbase-ui-react-*.tgz "$run/packs/react.tgz"
mv "$run"/packs/rnbase-ui-utils-*.tgz "$run/packs/utils.tgz"
bash "$fixture/stage.sh" "$seed_app" "$run/packs" "$run/app"
git rev-parse HEAD > "$run/app/source-commit.txt"
cd "$run/app"
stim start --json > "$run/metro.json"
export AGENT_DEVICE_STATE_DIR="$(jq -r '.agentDevice.stateDir' "$run/metro.json")"
metro_port="$(jq -r '.port' "$run/metro.json")"
agent-device open "$bundle_id" --platform android --serial "$android_serial" \
  --session reader --foreground --no-test-ime --metro-host 10.0.2.2 --metro-port "$metro_port"
stim logs --source client --grep RNBASE_SCREEN_READER --json > "$run/fixture.ndjson"
```

Record the executable hash and OS from the handoff. The local `package-sha256.txt` records both tarballs and the fixture. Metro writes `resolution.ndjson` and verifies every public package import resolves within the unpacked native distribution. Preserve the existing input method with `--no-test-ime`.

## Capture controls and actions

Record TalkBack's initial service setting and any speech display setting before changing them. With TalkBack disabled, verify that a single touch activates Actions and that the radio tree includes Fuji. With TalkBack enabled, verify the native reader-enabled diagnostic. Use TalkBack navigation or touch exploration to target Actions, then use the reader's activation gesture. Capture single-touch exploration as a control before double-tapping. Reload for each independent attempt. Keep keyboard Enter separate from TalkBack double tap and verify which input actually reached the trigger.

For each of three Enter openings and three reader activations, capture the initial Filter actions focus and New file highlight. The subsequent upstream actions are ArrowUp to the input, ArrowUp to Keep available offline, ArrowDown to the input, type Save, ArrowDown to Save, and Escape to Actions. In the nested case, open Actions, type Move, press ArrowDown and Right. Capture the Filter folders focus and Desktop highlight, then ArrowUp to Filter folders, type Projects, ArrowDown to Projects, and Escape back to Filter actions. For radio, switch to the apple choices, navigate to Fuji using the reader, and capture the label and announced role. Record any physical action the available transport cannot generate.

Collect agent-device snapshots for OS nodes and independent screenshots or recordings for TalkBack's focus indicator and any speech display. Capture the full opening interval when checking for a later announcement that interrupts the first option. Preserve the original settings on release and stop the private Metro server. The Windows Guidepup lane in [integration](../../integration/README.md#windows-screen-reader) owns the original NVDA statements.

### Retained Android touchscreen transport

Wait for the agent-device snapshot to expose the mounted Actions button after each reload. Use the retained `stim-app` emulator controller for touchscreen exploration and gestures so TalkBack receives them at the hardware input boundary. Use agent-device for snapshots, screenshots and device recording, and Stim for the JavaScript bundle and fixture events. Check that exploration moves the green outline to Actions while the popup stays closed before attempting either activation.

On the measured 1080 × 2400 screen, the following touches explore Actions and activate the focused button with a double tap in blank space. The press log reports `actionName: "activate"` and `reason: "trigger-press"`. Take a separate capture of the same exploration followed by one Enter for the Enter rows.

```sh
python3 "$fixture/hardware.py" "$android_serial" tap 145 310
python3 "$fixture/hardware.py" "$android_serial" double-tap 540 1550
```

The controller's `key ArrowUp`, `key ArrowDown` and `key ArrowRight` actions deliver keyboard samples. The Android keyboard route for Escape is `adb -s "$android_serial" shell input keyboard keyevent KEYCODE_ESCAPE`. Verify the exact query at the editor. Issuing `adb -s "$android_serial" shell input text "$character"` once per character with 550 ms between characters preserved the submenu queries in this replay. Record both the highlights in the fixture log and what TalkBack visibly displays. Moving the accessibility outline directly to New file, Filter actions, and Keep available offline produces a separate control for stale captions. On the radio route, explore Fuji and swipe right to Gala and Granny Smith before returning to Fuji.

## Renderer control

```sh
vp run test:rn:native-conformance --testPathPattern screen-reader-device-controls
```

The renderer supplies the Android View click, accessibility action and editor hardware-event boundary. It verifies the input receiving a focus request and the `aria-activedescendant` property matching the item's native ID. The semantic tree verifies the public radio's accessible name and role. Device snapshots, OS accessibility events, TalkBack's visual speech display and captured audible speech each require their own evidence.

| Original declaration                                   | Passing renderer control                                                                                                                                                                                        |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `menu-filter.spec.ts:12`, Enter (1)                    | Android default View click and the full Actions sequence below                                                                                                                                                  |
| `menu-filter.spec.ts:12`, Enter (2)                    | Android default View click and the full Actions sequence below                                                                                                                                                  |
| `menu-filter.spec.ts:12`, Enter (3)                    | Android default View click and the full Actions sequence below                                                                                                                                                  |
| `menu-filter.spec.ts:12`, screen reader activation (1) | Registered accessibility action and the full Actions sequence below                                                                                                                                             |
| `menu-filter.spec.ts:12`, screen reader activation (2) | Registered accessibility action and the full Actions sequence below                                                                                                                                             |
| `menu-filter.spec.ts:12`, screen reader activation (3) | Registered accessibility action and the full Actions sequence below                                                                                                                                             |
| `menu-filter.spec.ts:67`, nested menu                  | Type Move, highlight Move to folder, open the nested menu, focus Filter folders, highlight Desktop, ArrowUp clears the active ID, type Projects, highlight Projects, and Escape returns focus to Filter actions |
| `radio.spec.ts:7`, Fuji                                | The public radio tree exposes Fuji as the named checked radio and Gala and Granny Smith as unchecked radios                                                                                                     |

The Actions controls verify initial focus on Filter actions and New file's native ID, ArrowUp clearing the active ID, ArrowUp assigning Keep available offline's ID, ArrowDown clearing the ID, the exact Save value with New file hidden, ArrowDown assigning Save's ID, and Escape closing the popup and returning focus to Actions.

RN 0.88.1 exposes the filter's highlight at the React host prop boundary. Its stock native accessibility APIs lack an `aria-activedescendant` mapping. The test therefore records renderer active IDs and OS accessibility observations separately. The Menu spec's Windows guard, zero retries, and the exact positive and negative NVDA phrase matches remain in the original Guidepup lane. The Radio spec has no explicit Windows guard.

## Packed build controls

The fixture controls and four adjacent Menu and Radio suites passed 53 tests on the built `c595a4f` workspace exports and again on the extracted `d54ec5b` tarballs. The scoped inventory links all eight controls as native contracts. The packed `d54ec5b` fixture resolved 27 native module specifiers and returned HTTP 200 from Android Metro.

| Package or fixture     | SHA-256                                                            |
| ---------------------- | ------------------------------------------------------------------ |
| React from `c595a4f`   | `2cfb40f99b2a245378a55113145327b2d666198631c40b5b5b1e82b150f38b4d` |
| React from `d54ec5b`   | `8d74afbff2c7cbb8fcebb178c7b0cf587fc0e658e816d7e35c035598f6cd2083` |
| Utils from both builds | `983b30b9aaad59ee12ec415195c87a00a2eeea5dd61de6c73586aa20f34b03d3` |
| Staged fixture         | `d22c3d504678f88692f8bf217e269f0f44ae64c70241a42fc7530d3b62d06451` |

## Android and TalkBack observations

The original AVD returned a process probe error after boot, and an attempt to open its Settings app timed out. Stim adopted a second Pixel 6 API 36 AVD in the same exclusive window and installed the retained RN 0.88.1 Fabric Debug APK from its local cache. The packed `d54ec5b` fixture opened on the recovery AVD. Its initial native accessibility query reported the reader disabled, and one touch opened Actions. Opening the main Settings page produced an Android Settings ANR. Opening the Accessibility settings activity directly reached TalkBack 16.0.0, where both TalkBack and Display speech output were enabled for the replay.

| Original action       | Android observation with TalkBack enabled                                                                                                                                                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enter (1)             | Enter dispatched. The recorded screen remained closed.                                                                                                                                                                                                            |
| Enter (2)             | Enter dispatched. The captured screen was closed and the speech display read “collapsed”.                                                                                                                                                                         |
| Enter (3)             | Enter dispatched. The captured screen was closed and the green Actions outline was absent.                                                                                                                                                                        |
| Reader activation (1) | Double tap on blank space produced an Actions focus outline and the caption “Button”. The menu stayed closed.                                                                                                                                                     |
| Reader activation (2) | Double tap on blank space with the Actions outline already present. The recorded screen remained closed.                                                                                                                                                          |
| Reader activation (3) | Double tap on Actions left the menu closed. The Android snapshot reported keyboard focus on Actions.                                                                                                                                                              |
| Nested menu           | Its ArrowDown, Right, ArrowUp and Escape sequence ran in the renderer. The Android replay lacked an agent-device transport for those hardware keys.                                                                                                               |
| Fuji                  | The Android tree exposed a checked `android.widget.RadioButton` with the label `Fuji, \uFFFC` and a separate Fuji text child. Touch exploration, a right swipe and a slow pan left the TalkBack indicator on Best apple. Fuji's spoken name and role remain open. |

The next Enter, with both the Actions outline and Android keyboard focus on Actions established, opened the popup. A delayed Android snapshot reported `focused: true` on Filter actions and exposed New file as a visible item. Its earlier screenshot still showed the trigger, so the opening was only confirmed by the later snapshot. Android's view tree did not expose the active ID or the first option's spoken name. The post-opening ArrowUp, ArrowUp, ArrowDown, Save, ArrowDown and Escape sequences for all six original rows remain renderer observations.

The TalkBack speech display showed “Actions”, “Button” and “collapsed” in separate observations. These captions identify output selected by TalkBack. The recordings contain video and metadata streams, and the replay captured no audible transcript. The capture did not include an OS accessibility-event stream for focus or announcement dispatch. The original NVDA phrases and interruption assertions remain in the Windows lane. [Android evidence](android-evidence.json)

Both TalkBack and Display speech output were restored to off and checked in screenshots. The replay used `--no-test-ime` throughout and reopened the app with the recovery AVD's original Stim debug host. The agent-device close foreground check timed out. Its daemon release cleared the claim, Stim freed the private Metro port, and the recovery AVD was handed off warm.

## TalkBack replay on the integrated c009baa2 package

Three real TalkBack activations opened Actions with one `trigger-press` request each. In all three, the native editor took focus, the initial highlight was New file, and the first three arrow keys moved the highlight through the editor, Keep available offline, and the editor again. Two trials committed the exact Save query, hid New file, and highlighted Save. The third text command reached the editor as Sae and left the highlight empty. Escape returned native focus to Actions in all three. Each fresh Enter attempt with only the Actions accessibility outline left the menu closed. A later Enter after establishing native trigger focus opened Actions in a separate control.

The sampled opening and arrow-navigation captions showed the previous Actions guidance or had no caption. Direct exploration of New file, Filter actions, and Keep available offline produced fresh captions in the expected label and role order. Returning to New file produced its label again. The direct exploration changed TalkBack focus and served as a control for reading a stale caption during the opening.

The submenu's original Enter step also left Actions closed. A separate control opened Actions with TalkBack activation and entered the exact Move query with paced keyboard characters. ArrowDown highlighted Move to folder, ArrowRight focused Filter folders and highlighted Desktop, and ArrowUp cleared the highlight. The exact Projects query and ArrowDown highlighted Projects, then Escape restored native focus to Filter actions. TalkBack displayed “Editing,” “Filter folders,” and “Edit box” on submenu opening. The sampled ArrowUp caption retained a TalkBack keyboard hint, and the sampled Projects highlight had no caption.

TalkBack displayed “checked,” then “Fuji” with an object replacement glyph and “Radio button.” The next options displayed “not checked,” and the corresponding Gala and Granny Smith names. Returning to Fuji restored its checked, name and role sequence. Those visual observations support the Radio name and role assertion at the TalkBack display boundary. The video streams carry no recorded speech audio. The Menu phrase and interruption checks and the Guidepup speech assertions remain in their original integration lane. [Exact original dispositions and receipts](android-c009baa2-evidence.json)

The first row shows Fuji's captions in order. The second samples adjacent radio options. The last two rows show the direct Menu exploration controls.

![Cropped TalkBack captions from the Radio and Menu controls](talkback-captions.png)

TalkBack and its speech display were restored to off. The secure settings, app preference files, reverse port mappings and retained APK matched the intake. The app was stopped, Stim released Metro, agent-device released the claim, and the retained emulator returned to its initial shutdown state.
