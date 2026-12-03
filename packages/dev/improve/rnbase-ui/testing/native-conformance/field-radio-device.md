# Android Field, RadioGroup, and Checkbox replay

Run against an exclusive, booted Pixel 6 Android API 36 emulator with the retained React Native 0.88.1 Fabric Debug `com.helloworld` already installed. Put the packed public package exports in a disposable Metro workspace. Keep the APK fixed across versions when the native Android sources match. Record the emulator's debug preferences, reverse mappings and IME state before starting. Restore those values when releasing the emulator.

```sh
vp run build:rn
testing="$PWD/packages/dev/improve/rnbase-ui/testing"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-field-radio.XXXXXX")"
bash "$testing/device/collections/stage.sh" "$run/app" \
  "$testing/native-conformance/field-radio-device.fixture.jsx"
cd "$run/app"
stim start --json > "$run/metro.json"
python3 "$testing/native-conformance/field-radio-device.replay.py" "$run/metro.json" \
  "$run/evidence" --serial emulator-5556
stim logs --source client --grep 'field-radio-device'
stim logs --errors
stim stop
```

The launcher explicitly targets `.MainActivity`, relaunches the installed app and uses the emulator host address `10.0.2.2` with Stim's isolated Metro port. Agent-device taps and captures Android input focus on the accessible nodes. The Android `input keyboard keyevent` command supplies OS hardware-key events. The fixture logs committed state from public components and reports native props passed to public render callbacks. Android accessibility snapshots confirm focus and checked state. The parent Checkbox's `aria-controls` value is observed at the render boundary, where the package exposes it. Use `--probe field`, `--probe radio`, `--probe checkbox`, or `--probe ids` to run one section.

## React 17 declarations

The Android replay below used the standard React 19 ID path. A separate renderer fixture removes the same capabilities as the upstream tests and exercises the shipped global-ID fallback on React 19. Ten parameter rows cover six declarations, including both `nativeButton` values for each Checkbox declaration. Two declarations have complete native equivalents and four retain HTML label or hydration assertions. The two HTML label-tag warning declarations are browser-only. [Packed fallback tests](choice-id-fallback.native.test.tsx)

| Original declaration                                                             | Independently reachable on React 19 and native                                                                                                                       |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Field falls back to a generated ID when an explicit control ID is removed        | Generated native ID and label-driven focus after clearing the explicit ID. The existing modern renderer case covers the same relationship.                           |
| Field allows mount-time imperative validation before the fallback ID is assigned | A parent layout effect can call `actionsRef.validate()` before any control registers. The error is observable in the native tree and the dedicated renderer test.    |
| Field reports label mismatches without the owner-stack API                       | HTML label-tag diagnostics require React DOM.                                                                                                                        |
| Field reports non-native label mismatches without the owner-stack API            | HTML non-label-tag diagnostics require React DOM.                                                                                                                    |
| Checkbox drops an explicit ID when the prop is removed                           | Generated ID, label association and label-directed focus on the same Checkbox. Existing modern renderer coverage retains its mapping.                                |
| Checkbox does not reuse an unmounted Checkbox ID for a keyed ID-less Checkbox    | Distinct ID and label-directed focus on the keyed replacement. Existing modern renderer coverage retains its mapping.                                                |
| Checkbox assigns the label association once the fallback IDs arrive              | The initial generated ID and grouped label association are observable after the first Fabric commit. The native replay has no HTML server markup or hydration phase. |
| Checkbox wires parent `aria-controls` once the fallback IDs are assigned         | Two distinct child IDs and a matching `aria-controls` string in the parent's render props. Existing modern renderer coverage retains its mapping.                    |

The StrictMode mount-focus renderer fixture explicitly delivers a focus event from a mocked host method. The Android replay separately observes Android focus and the real callback while React runs both StrictMode effects. Renderer RadioGroup tests exercise synthetic keyboard modifiers and propagation. The replay exercises the physical keys and direction settings recorded in its evidence.

## Warm Android verification

The retained APK ran React Native 0.88.1 Fabric with React 19.3.1. Metro resolved the fixture's public subpaths to the packed native exports. The two archive versions shared identical Android sources. The first replay reached Fabric, focused A and its replacement B via the label, and showed the OS moving focus between radios while React retained the original selection. The original StrictMode Checkbox made two focus requests and delivered zero focus events.

The repaired RadioGroup received Android's DPAD Down on A, selected B and moved native focus to it. Its validator ran exactly once with `b` after tapping the outside TextInput. RTL DPAD Left moved focus from A to B. A separate Android Enter activated A. The StrictMode Checkbox delivered one focus event after two mount-time requests, and the outside tap delivered its blur. Field label taps focused A, then B after A unmounted, then the same B after its explicit ID was cleared. The two direct Field text controls validated their own values when blurred.

The Android tree showed the label focusing the grouped, generated-ID and keyed-replacement checkboxes in the `nativeButton={false}` sequence. The replay now asserts that focus for the `nativeLabel={false}` labels. The initial ID and group relationships were present for both `nativeButton` settings. A snapshot timeout interrupted the later `nativeButton={true}` transitions, and the ID-only relaunch timed out at startup. Those dynamic transitions remain verified in the renderer for both settings. The recorded input focus, checked state, callback history and ID props come from the [device observations](./field-radio-device.observations.json).

The production patch uses the existing Android hardware view scope for imperative choice focus and radio arrows. The Checkbox also retains the effective ID through composed render callbacks so its parent can publish the child relation. The physical replay covers unmodified arrows and Enter on this APK. Modified arrows, key-up callbacks and other native targets remain covered at their existing verification levels. The global lint run reported 15 warnings in unchanged sources. The strict native consumer check, 119 focused Jest cases, two native forms patch checks and two Vite tests passed.

The same AVD and APK were verified after recovering the emulator from a transport failure. Both debug preference files matched their original bytes after restoration, Gboard kept its original setting, and the agent-device claim and Metro port 8085 were released. The reverse routes that appeared for the host's other services after recovery are recorded in the device observations.

## Earlier launch attempt

The fixture Metro bundle resolved the Android public exports with the patched packages. The Pixel 6 Android 36 emulator ran the retained `com.helloworld` Fabric Debug executable. Stim reported an app initialization timeout on the first baseline launch. A later Android exit record showed a startup ANR. Another retry logged the Fabric app starting and a Metro connection warning. The accessibility snapshot stalled before the first readable tree. That attempt exercised the patched packages in Metro and Jest and captured zero OS focus transitions.

| Artifact                  | SHA-256                                                            |
| ------------------------- | ------------------------------------------------------------------ |
| Baseline React package    | `840f0530eae07df29ea51dc6e058c0fb40d849005b8327d2deaf053051946833` |
| Patched React package     | `ad6f3043975bd5d191858b80e19c496e68aa13c3c2b71d03da139c0d7f107d4a` |
| Utils package for both    | `983b30b9aaad59ee12ec415195c87a00a2eeea5dd61de6c73586aa20f34b03d3` |
| Retained Fabric Debug APK | `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae` |

The baseline React archive was built from `531e3a6c842a792600d8fed1db688bbc63b98060`. Its runtime generation inputs, native host sources, and package manifests match the conformance baseline `eef36740ca9920da6b886a0c8259879edcd8971d`. The patched React archive was built from `3c7f416c1d3ec3f3b79143107f593f83362e87df`. Its native Android sources and package manifest matched the retained app's installed copy.

## Offline launch follow-up

The first attempt and one retry timed out in Android app initialization. A further retry reached the React Native entry point and warned about connecting to `10.0.2.2:8084`. Stim had configured `127.0.0.1:8084` over `adb reverse` before agent-device opened the app with its own Metro hint. The accessibility helper reported `wait_capture_stalled` with zero readable trees and one capture that exceeded the wait deadline. The JavaScript mount marker and a separate snapshot budget make it possible to observe those phases independently on the next run.

The updated fixture bundles for Android with the React archive from `489c9d5` and with the render budget repair. Both runs resolve all six public React subpaths to their native exports. The native Android package sources and the Utils archive are identical across the two runs. The offline bundles verify package and Metro compatibility. OS focus and snapshot health require an emulator run.

| Follow-up package          | SHA-256                                                            |
| -------------------------- | ------------------------------------------------------------------ |
| React baseline             | `ad6f3043975bd5d191858b80e19c496e68aa13c3c2b71d03da139c0d7f107d4a` |
| React render budget repair | `a1d1d47f12521bb9698840493b51bde6c9b9e50dee9809c7d35a412b9357caac` |
| Utils for both             | `983b30b9aaad59ee12ec415195c87a00a2eeea5dd61de6c73586aa20f34b03d3` |

## Android emulator follow-up

Stim served Metro on port 8084. Its build plan reported a cache miss for the staged React dependency. Agent-device booted the same Stim Pixel 6 Android 36 ARM64 AVD and installed the retained Fabric Debug APK. The installed APK matched SHA-256 `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae`.

Opening the app without a Metro hint cleared its saved debug address and produced an `Unable to load script` redbox. The emulator successfully fetched Metro status from `10.0.2.2:8084`. An open with that explicit address launched the baseline React archive, and Fabric logged the committed fixture mount. The Android snapshot helper timed out before capturing the fixture tree. The repaired archive was staged and served from that same host. Its launch ended in an Android initialization timeout before Fabric or the fixture logged startup. Neither run yielded a focus transition.

| HTTP bundle served by Metro | SHA-256                                                            |
| --------------------------- | ------------------------------------------------------------------ |
| React baseline              | `61d9d0f1589c5c2c462505a58272e136e3fc385f8c554d11ce6040acbf451e58` |
| React render budget repair  | `700c41584ed4d8c5b0220e9fa10033393b861515d204c05b5ab5ee53371c9915` |
