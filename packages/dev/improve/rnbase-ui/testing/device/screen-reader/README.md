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
