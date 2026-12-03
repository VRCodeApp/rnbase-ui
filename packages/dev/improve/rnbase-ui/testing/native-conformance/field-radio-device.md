# Android Field and radio focus probe

Copy `field-radio-device.fixture.jsx` to `App.jsx` as the app component of a bare React Native 0.88.1 Fabric Debug fixture. Install the built React and Utils tarballs into the fixture. The app must resolve the public native package exports. Keep the native executable fixed across the baseline and patched runs if their Android native sources match.

From the fixture app, launch on an exclusive Stim emulator and save its JSON receipt. From a shell with agent-device on `PATH`, point the replay at that receipt and a new directory. Repeat with the other set of tarballs and a separate evidence directory.

```sh
stim android --variant debug --json > android.json
python3 /path/to/field-radio-device.replay.py android.json android-focus-evidence
```

The replay records both the Android accessibility tree's focused flags and the app's own focus event history. It presses a Field.Label before and after removing its first TextInput, tries imperative focus and actual Tab, Enter, Space, and directional keys on Radio, and records mount focus in a StrictMode Checkbox subtree. The Radio log shows selection, focus events, and JavaScript key phases separately. The fixture logs `[field-radio-device] fixture mounted` after React commits. The replay saves the first readable tree and waits separately for the fixture to appear if Android is still starting. Use the Stim port and loopback route by default. If a manually booted emulator uses a different verified route, supply the `metroHost` field in the launch receipt.

## 2026-12-02 attempt

The fixture Metro bundle resolved the Android public exports with the patched packages. The Pixel 6 Android 36 emulator ran the retained `com.helloworld` Fabric Debug executable. Stim reported an app initialization timeout on the first baseline launch. A later Android exit record showed a startup ANR. Another retry logged the Fabric app starting and a Metro connection warning. The accessibility snapshot stalled before the first readable tree. Consequently there are zero observed OS focus transitions, and the patched packages were exercised in Metro and Jest only. The Field label focus, Radio physical key delivery and OS traversal, and StrictMode Checkbox focus evidence remain open on device.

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
