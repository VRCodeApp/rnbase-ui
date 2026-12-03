# Android Drawer keyboard and window layout

The retained Android API 36 app ran React Native 0.88.1 with Fabric and Gboard. Metro loaded independently packed public React and Utils packages from `be43076f` and `9ee54043`. The retained APK SHA-256 stayed `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae`. [Baseline identity](retained/baseline-undocked/identity.json) · [Candidate identity](retained/candidate-docked/identity.json)

| Android trial                      | Observed result                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Direct fields without a ScrollView | One finger tap focused the first field. Two real Gboard Next presses transferred focus to the number field and then the last field. Done blurred the last field. Each input received one focus. The popup stayed in its window layout.                                                                                                                                                  |
| Gboard changes height              | The number keyboard measured 268.19 points, down from 312.38. Android WindowManager reported top y=1633 pixels for number input and y=1517 for text. The React Native window stayed 914.29 points high. The provider revealed both late fields. With the provider absent, their bottoms stayed at 827.05 and 902.48 points, below the corresponding keyboard tops of 622.10 and 577.90. |
| Drawer layout catches up to Gboard | Applying Gboard's measured top to the drawer shrank its viewport from 914.29 to 577.90 points. The underlying React Native window stayed at 914.29. Content height returned from 1089.90 to 764.95 points. The last field kept focus and was fully visible with no new provider command.                                                                                                |
| Plain window resize                | Android Back hid Gboard while the last field stayed focused. WindowManager reduced the real window by 49.90 and 300.19 points. The measured content height stayed 764.95 with zero provider scroll commands. Android adjusted the stock scroll offset as the host resized.                                                                                                              |
| Undocked Gboard stylus surface     | WindowManager reported a visible IME source with a zero-height frame. React Native reported −24 points and the same focused field in both builds. Baseline content rose from 764.95 to 777.90 points. The candidate held it at 764.95.                                                                                                                                                  |

[Docked Gboard and window samples](retained/candidate-docked/steps.json) · [Undocked baseline](retained/baseline-undocked/steps.json) · [Undocked candidate](retained/candidate-undocked/steps.json)

## Pinned source audit

The eight declarations on lines 654, 2008, 3140, 4304, 4349, 4400, 4455 and 4495 each map to one passing mounted native test with a residual. The audit also checks seven adjacent dispositions and both supplemental Android nonpositive-height cases. [Exact row audit](retained/rows.json)

The pinned geometry on lines 4304, 4349 and 4400 already places the measured scroll body at 100–480 while the field is at 650–690 before scrolling. The native renderer scrolls by 218 points to put the field's bottom at 472. Chrome's midpoint is 290 and its staged `innerHeight`, VisualViewport and `100svh` behavior remain browser assertions. The slack case on line 4495 moves the 420-point host from 300–720 to 60–480, removing 220 points of native slack while preserving 20 points of caller padding. The renderer supplies the original geometry. The Android replay separately measures real Gboard, native focus and actual host layout.

The two supplemental tests failed against the baseline because both an incoming −24-point frame and a cached zero-height frame added a 13-point spacer. Both pass after normalizing the incoming and cached native frames. No iOS device or browser was used in this replay.

## Replay and verify

Use the stopped retained app on the handed-off `stim-app` API 36 emulator and a compatible bare React Native seed with its dependencies already available. Pack the requested source into `react.tgz` and `utils.tgz`. Stage each source into a fresh directory and run its own Stim Metro server.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/drawer-android-keyboard"
run_dir="$(mktemp -d /tmp/rnbase-drawer-keyboard.XXXXXXXX)"
python3 -B "$fixture/replay.py" stage "$seed_app" "$pack_dir" "$run_dir/app" --source "$source_commit"
(
  cd "$run_dir/app"
  trap 'stim stop' EXIT
  stim start --json > "$run_dir/metro.json"
  python3 -B "$fixture/replay.py" capture "$run_dir/app" "$run_dir/metro.json" \
    "$run_dir/undocked" --serial "$android_serial" --undocked
  python3 -B "$fixture/replay.py" capture "$run_dir/app" "$run_dir/metro.json" \
    "$run_dir/docked" --serial "$android_serial"
)
python3 -B "$fixture/check_receipts.py"
```

The undocked trial needs the emulator's stock Gboard stylus surface in its original configuration. The docked trial temporarily disables stylus handwriting and restores the secure setting, display size, Metro preferences, and reverse routes. Agent-device taps the actual keyboard controls through their accessibility nodes. The replay pairs React Native measurements with WindowManager inset sources. The verified receipts retain actions, focus events, layout and scroll samples, restoration state, and the resolved package hashes. The large bundles and full Metro logs stay in the capture directory. [Android release receipt](retained/android-release.json)

To verify a new comparison, pass `--root` to `check_receipts.py` with the output directories named `baseline-undocked`, `candidate-undocked`, and `candidate-docked`.

```sh
native=packages/dev/improve/rnbase-ui/testing/native-conformance
report=/tmp/drawer-native-jest.json
node "$native/__run.cjs" --testPathPattern '/[^/]*drawer[^/]*\.native\.test' --json --outputFile "$report"
node "$native/drawer-keyboard-audit.cjs" "$report"
```
