# Android Combobox composition with Gboard

The retained Android 16 emulator passed the first marked `a` assertion in Base UI `ComboboxInput.android.test.tsx:23` at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The public `Combobox.Root` and `Combobox.Input` used the stock React Native Fabric editor and default autocorrect behavior. The fixture renders the callback history separately from the native editor.

With Simplified Chinese Pinyin and **Inline composing** enabled in Gboard, tapping the lowercase `a` key put underlined `a` in the focused editor and delivered one `input-change` callback with `"a"`. The Android input-method dump associates Gboard's cursor monitor with the served `ReactEditText`. Gboard reported composing text `a` starting at `0`, and Android reported the candidate range `[0, 1]`. A second read without input preserved both the mark and the single callback. [First marked letter](retained/pinyin-first-a.png) · [Pinyin device receipt](retained/pinyin.json)

Tapping Gboard's `啊` candidate changed the same editor to `啊` and added exactly one callback, leaving the history `["a", "啊"]`. Gboard's composing start returned to `-1` with null composing text and Android's range returned to `[-1, -1]`. [Finished candidate](retained/pinyin-candidate.png)

## English (US) results

The default field and the `autoCorrect` comparison produced the same callback order. Gboard 15.1.08's cursor monitor reported composing start `-1` and composing text `null` after the key tap in both trials. The app-side candidate range was `[-1, -1]`. The first callback arrived before any candidate tap. These checkpoints establish the English delivery and commit behavior, with the composing mark verified by the Pinyin trial. [English device receipt](retained/english.json)

| Gboard action               | Native editor value | Cumulative callback values |
| --------------------------- | ------------------- | -------------------------- |
| Focus the empty field       | `""`                | `[]`                       |
| Tap the letter `a`          | `"a"`               | `["a"]`                    |
| Tap the candidate `a`       | `"a "`              | `["a", "a "]`              |
| Switch to the symbol layout | `"a "`              | `["a", "a "]`              |
| Tap the digit `1`           | `"a 1"`             | `["a", "a ", "a 1"]`       |

The caret, native editor identity, callback reason, and composing status were captured at each focused checkpoint. [Default first letter](retained/default-first-a.png) · [Autocorrect first letter](retained/autocorrect-first-a.png) · [Candidate with trailing space](retained/autocorrect-candidate-a.png) · [Committed digit](retained/autocorrect-committed-digit.png)

The Android APK hash was `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae` throughout. The public native export, Combobox runtime modules, and utility module came from fresh packs of rnbase-ui source `768856334f8938cbeba20f25169d699a9a69cd4c`. Both reports tie those bytes to the loaded bundle and record the packed archives and fixture digests. The emulator returned to its original keyboard layout and stopped state after restoration. [Device handoff](retained/handoff.json)

## Replay

Check the Stim workspace and agent-device claim for the retained Pixel 6 API 36 AVD before use. In an exclusive slot, boot the existing `stim-app` in a disposable read-only session. The retained `com.helloworld` APK and the snapshot helper matching the agent-device CLI should already be installed.

```sh
adb devices -l
stim status
agent-device device status --platform android
"$ANDROID_HOME/emulator/emulator" -avd stim-app -port 5556 \
  -read-only -no-snapshot-load -no-snapshot-save -no-window -no-audio
```

In another shell, set `SEED_APP` to the compatible retained React Native 0.88.1 staging app and `SERIAL` to the emulator you booted. Wait for `adb -s "$SERIAL" shell getprop sys.boot_completed` to return `1`. Pack the source under test and stage a fresh app for Stim.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/combobox-android-ime"
run=$(mktemp -d)
mkdir "$run/archives"
vp run pack:rn
cp npm/@rnbase-ui/react/rnbase-ui-react-0.1.0.tgz "$run/archives/"
cp npm/@rnbase-ui/utils/rnbase-ui-utils-0.1.0.tgz "$run/archives/"
bash "$fixture/../upstream-e2e/stage.sh" "$run/app" "$SEED_APP" "$run/archives" "$(git rev-parse HEAD)"
cp "$fixture/App.jsx.template" "$run/app/App.jsx"
cd "$run/app"
stim start --json > "$run/metro.json"
python3 "$fixture/replay.py" --app "$run/app" --metro "$run/metro.json" \
  --serial "$SERIAL" --evidence "$run/evidence"
stim logs --errors --json
stim stop
adb -s "$SERIAL" emu kill
```

The driver opens the existing APK with `--no-test-ime`. It verifies the native source-map bytes against Metro's resolution log and the packed archives. It records the keyboard touch targets, native editor values, callback order, cursor monitor data, and screenshots. Close and restoration checks cover the APK, package versions, React Native preferences, secure settings, reverse mappings, foreground app, and Android claim. Shutting down the disposable AVD discards transient keyboard and app state.

For the Pinyin trial, open Gboard Settings on the disposable AVD, then open **Languages** and **Add keyboard**. Select **Simplified Chinese** (`简体中文`), leave the **Pinyin** (`拼音`) layout selected, enable **Inline composing**, and tap **Done**. Focus an editor and use Gboard's globe key to switch to Pinyin before closing the editor. Run the same replay command with `--pinyin` and a fresh evidence directory from the stopped retained app. The replay checks the active Gboard language and configuration before the first letter. After collecting both trials, stop the workspace Metro and shut down the disposable session.
