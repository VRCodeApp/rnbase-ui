# Android Field and radio focus probe

Copy `field-radio-device.fixture.jsx` to `App.jsx` as the app component of a bare React Native 0.88.1 Fabric Debug fixture. Install the built React and Utils tarballs into the fixture. The app must resolve the public native package exports. Keep the native executable fixed across the baseline and patched runs if their Android native sources match.

From the fixture app, launch on an exclusive Stim emulator and save its JSON receipt. From a shell with agent-device on `PATH`, point the replay at that receipt and a new directory. Repeat with the other set of tarballs and a separate evidence directory.

```sh
stim android --variant debug --json > android.json
python3 /path/to/field-radio-device.replay.py android.json android-focus-evidence
```

The replay records both the Android accessibility tree's focused flags and the app's own focus event history. It presses a Field.Label before and after removing its first TextInput, tries imperative focus and actual Tab, Enter, Space, and directional keys on Radio, and records mount focus in a StrictMode Checkbox subtree. The Radio log shows selection, focus events, and JavaScript key phases separately.

## 2026-12-02 attempt

The fixture Metro bundle resolved the Android public exports with the patched packages. The Pixel 6 Android 36 emulator ran the retained `com.helloworld` Fabric Debug executable. Stim reported an app initialization timeout on the first baseline launch. A later Android exit record showed a startup ANR. Another retry logged the Fabric app starting and a Metro connection warning. The accessibility snapshot stalled before the first readable tree. Consequently there are zero observed OS focus transitions, and the patched packages were exercised in Metro and Jest only. The Field label focus, Radio physical key delivery and OS traversal, and StrictMode Checkbox focus evidence remain open on device.

| Artifact                  | SHA-256                                                            |
| ------------------------- | ------------------------------------------------------------------ |
| Baseline React package    | `840f0530eae07df29ea51dc6e058c0fb40d849005b8327d2deaf053051946833` |
| Patched React package     | `ad6f3043975bd5d191858b80e19c496e68aa13c3c2b71d03da139c0d7f107d4a` |
| Utils package for both    | `983b30b9aaad59ee12ec415195c87a00a2eeea5dd61de6c73586aa20f34b03d3` |
| Retained Fabric Debug APK | `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae` |

The baseline React archive was built from `531e3a6c842a792600d8fed1db688bbc63b98060`. Its runtime generation inputs, native host sources, and package manifests match the conformance baseline `eef36740ca9920da6b886a0c8259879edcd8971d`. The patched React archive was built from `3c7f416c1d3ec3f3b79143107f593f83362e87df`. Its native Android sources and package manifest matched the retained app's installed copy.
