# Slider track and thumb taps on iPhone

The iPhone 17e simulator running iOS 27.2 received 12 finger taps across three fresh mounts of the public Slider. Each trial exercised the following four targets. The source tests are from Base UI revision `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. [Original SliderRoot tests](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/slider/root/SliderRoot.test.tsx)

| SliderRoot test line  | Target                                                          | Observed result in each trial                                                                                                                  |
| --------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 866, touch variant    | Midpoint of a controlled slider starting at 0                   | One change to 50 and one commit of 50 with reason `track-press`.                                                                               |
| 909                   | Midpoint of an uncontrolled 200 × 20 track with a 10 × 10 thumb | One change to 50 and one commit of 50 with reason `track-press`. This exercises the original callback assertion with simulator touch delivery. |
| 1062, touch variant   | Center of the thumb at 100 with step 3                          | The thumb received the touch. The displayed value stayed at 100 with zero changes and zero commits.                                            |
| Control for line 1062 | The 30% position on the same track immediately afterward        | One change and one commit of 30.                                                                                                               |

The source map matched the fixture and 97 native library modules to the two extracted package archives. The receipt includes the package hashes, the measured target rectangles, each tap, the callback sequence, and the restored executable and preference hashes. [Fixture](App.jsx.template) · [Observations](observations.json)

To repeat the trial, pass this fixture as the fourth argument to the shared staging script. Start Stim in the staged workspace and save its JSON output. Open the installed Fabric app on that Metro port using an agent-device session. With the sliders at their initial values, run the command below. The driver checks the touch landed on the thumb, reads the displayed values after release, and checks the complete change and commit history before resetting for the next trial. [Staging script](../select-ios-page-scroll/stage.py)

```sh
python3 replay.py --metro "$metro_json" --session "$session" --udid "$udid" --out "$trials_json"
```

The Fabric renderer separately exercises the pen and mouse variants, cancellation, the prevented next touch pointer-down, and the original pointer-before-touch ordering. The iPhone replay covers finger taps. Browser compatibility-event synthesis and physical pen and mouse delivery remain open. [Fabric tests](../../native-conformance/slider-mouse-capture.native.test.tsx)

## Center tap on the 200-by-20 track

SliderRoot line 909 asserts that a genuine tap at the center of the track commits once with value 50. Each of the three recorded iPhone trials meets both assertions. Run `python3 replay.py --verify-receipt observations.json` from this directory to check the target dimensions, center coordinates, release and callback history. An omitted commit, an extra commit or a shifted tap in a single saved trial each fails the verification. [Saved trials](observations.json)

The matching packed renderer case uses the original initial value of 0, a 200-by-20 track, a 10-by-10 thumb and a center contact. On `3baf52c3`, the three adjacent Slider suites passed 99 checks. A package control that skipped the commit for a track press produced zero commits for the tap and still passed the canceled-pointer drag case. The source test uses Blink CDP to provide input. The iPhone record provides the native input evidence for the callback assertions. [Renderer test](../../native-conformance/slider-contacts.native.test.tsx)

The held-contact replay measures the value and UIKit and accessibility focus when the root is disabled before the finger starts moving. [Disabled contact replay](disabled-contact/README.md)
