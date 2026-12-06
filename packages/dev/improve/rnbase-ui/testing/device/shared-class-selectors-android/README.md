# Installed Android class-name coverage

All 684 shared class-name registrations passed on an Android API 36 emulator running React Native 0.88.1, Hermes and Fabric. The test located each committed host by its test ID, then queried it with the public `@rnbase-ui/utils/shadowDom` selector. This covers 1,150 native equivalents of upstream token-membership checks across 218 component arrangements in 196 files. [App fixture](App.jsx.template) · [Registration generator](../../native-conformance/__stage-android-class-membership.cjs)

| Upstream check                                | Registrations | Token checks | Registrations that failed when the render token was dropped |
| --------------------------------------------- | ------------: | -----------: | ----------------------------------------------------------: |
| String class on the default root              |           218 |          218 |                                                           0 |
| Component and render-element classes          |           233 |          466 |                                                         233 |
| Resolved component and render-element classes |           233 |          466 |                                                         233 |

Each host first matched the original token or tokens without a caller ref. On update, the same connected host matched only the replacement and was identical to the component ref and, when supplied, the render-element ref. Removing the class cleared both the token and the selector's class-attribute match. The resolved callback received component state. Each NumberField scrub cursor appeared during a primary mouse hold on its scrub area. The three upstream-skipped NavigationMenu.Content registrations used a selected item to mount the content.

Headless Camoufox ran the original tests against the web entries extracted from the matched archives. All 681 active registrations passed their 1,145 literal DOM token checks. The remaining three registrations are skipped upstream. The ordinary and Fabric test renderers each passed all 684 native registrations. [Cross-platform result verifier](../../native-conformance/__audit-shared-class-membership.cjs)

The public Fabric host exposed neither a literal class attribute value nor a callable `classList.contains` in any phase. The catalog therefore retains the browser-specific residual on each row. Earlier installed iPhone measurements cover six representative host types. [iPhone results](../shared-class-selectors-ios/README.md)

## Captures

The matched run used source `46c251b1` and upstream Base UI `ecd391a1`. Metro's source map and resolver log matched 894 React modules and 45 Utils modules to their tarball members. The matched and control runs loaded identical copies of the 199 generated and handwritten fixture files.

| Artifact                           | SHA-256                                                            |
| ---------------------------------- | ------------------------------------------------------------------ |
| Matched React archive              | `5b9f3907416c8bd72eef61d23cb677757e827b335ff4941703baa75972dd3e79` |
| Render-token control React archive | `f929089783ca2054367433e9375341c71579498fc63eee1e206d010426cdb850` |
| Utils archive in both runs         | `dd13d67ab5a567d51174c87cdd9f6a238084fa0dc0976153c13276befa6467c3` |
| Installed APK in both runs         | `6cff369f78aeb1572d53501cb117415b04aa78cfb90f160d2c1733eaf163252a` |

Only `dist/native/merge-props/mergeProps.js` differed between the React archives. The control returned `ourClassName` when both class-name arguments were present. All 466 merge cases lost precisely the render token. All 218 default-root cases and every replacement and removal check still passed. [Matched observations](matched.json.gz) · [Control observations](render-token-control.json.gz)

## Reproduce

Run `node ../../native-conformance/__audit-android-class-membership.cjs` from this directory to check both saved captures against the current pinned catalog. It checks exact titles and fixtures, host identity, token and raw attribute observations in all three phases, archive identity and the three mouse activations.

For a live replay, use the compatible RN 0.88.1 emulator shell, a fresh consumer stage, and a pair of React and Utils tarballs. The existing staging script supplies the Metro resolver that records loaded module hashes. Compile the mouse driver and push its dex jar to the emulator using the Slider fixture instructions. [Mouse driver commands](../slider-otp/README.md)

```sh
device="$PWD/packages/dev/improve/rnbase-ui/testing/device"
case_dir="$device/shared-class-selectors-android"
bash "$device/upstream-e2e/stage.sh" "$run/app" "$seed" "$archives" "$source_commit"
node "$device/../native-conformance/__stage-android-class-membership.cjs" "$run/app"
(cd "$run/app" && stim start --json > "$run/metro.json")
python3 "$case_dir/capture.py" --app "$run/app" --metro "$run/metro.json" \
  --evidence "$run/observations" --app-id com.rnbaseui.hoveraudit \
  --serial "$serial" --session "$session" --driver "$emulator_jar"
(cd "$run/app" && stim stop --json)
```

Repeat with the control archive in a separate stage and session. Pass the two resulting `capture.json` paths to `__audit-android-class-membership.cjs` to check the fresh measurements.
