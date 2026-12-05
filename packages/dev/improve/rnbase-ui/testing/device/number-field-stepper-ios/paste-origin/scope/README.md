# UIKit paste action timing on iOS

A disposable iPhone 17e simulator running iOS 27.2 reproduced all four rows at pinned NumberFieldRoot line 2686 with the original packed React and Utils archives. Each System paste replaced the selected zero, kept the source glyphs while focused and emitted one value change to 123. All four reasons were `input-change`. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/root/NumberFieldRoot.test.tsx#L2686)

The probe adds two action wrappers to one stock editor instance and forwards both calls to UIKit and React Native. For Command+V, the fullwidth edit arrived after `paste:` returned. UIKit never sent `pasteItemProviders:` to that editor. A rejected paste into a full one-character field also entered and returned from `paste:`. The first subsequent Fabric change in that field was the typed `4`, with the cached paste flag still set. An action scope misses the accepted edit, and carrying its marker forward to the next edit would mislabel the typed one.

With a text paste delegate installed, UIKit called the default item transform inside `paste:`, combined the attributed strings later, and delivered the localized edit after the combination marker had expired on the main queue. The full-field rejection followed the same order through combination and expiry. Its next change was the ordinary keystroke. The fixture matched each observation to its Fabric tag and event count. [Probe](Probe.mm) · [UIKit paste delegate](https://developer.apple.com/documentation/uikit/uitextpastedelegate)

Pasting `4` through the iOS edit menu and typing `4` after the length-limit rejection produced the same text, event count and provenance readings, including the cached flag and the order of action, combination and change. A direct call to `pasteItemProviders:` with an item provider for `8` exercised the second action wrapper as a positive control. The change arrived after that wrapper returned, and the cached flag was false. The tested signals could not identify the source of an individual edit.

The delegate also changed the empty-text case. The stock editor emitted one native change with a trailing space before the NumberField settled to `0`. The delegate runs UIKit's default item transform and concatenates the attributed results, but the empty-text paste emitted zero native changes and left the cached paste flag set on the subsequent keystroke. The stock field exposes no default implementation of the delegate's optional final insertion method to forward. The earlier replacement experiment bypassed the field's length gate. [Earlier negative controls](../README.md)

Changing the pasteboard between edits produced `7` from System paste, `4` from a hardware keystroke while the pasteboard also held `4`, and `8` from System paste. Detach restored the original class and paste delegate on the same field. It remained editable via System paste, and the outside TextInput accepted a localized paste without observations from the probe. The receipt includes the 24 trials, exact upstream rows, the compiled probe hash and the archive-to-Metro checks. [Observations](observations.json)

## Replay

Run `python3 verify.py` here for the recorded checks. Pass `--upstream /path/to/base-ui` to confirm the pinned test source and line numbers against the Git object. Pass `--archives /path/to/archives` to confirm the archive checksums from the files used in the run.

Stage the pinned archives in an isolated Stim project with a standalone React Native 0.88.1 consumer. Use a matching arm64 Hermes and Fabric debug shell on a disposable iPhone simulator. Copy the test-only native source separately from the Metro packages. The factory loads the fixture after Begin so it can see the diagnostic library. [Staging helper](../../../select-ios-page-scroll/stage.py) · [Loader instructions](../../../otp-marked-delete-ios/module-enabled/README.md)

```sh
fixture_dir=$PWD
devices_dir=$(cd ../../.. && pwd)
python3 "$devices_dir/select-ios-page-scroll/stage.py" \
  "$consumer_modules" "$archives" "$run_dir/app" "$fixture_dir/App.jsx.template"
cp "$devices_dir/otp-marked-delete-ios/module-enabled/index.js.template" "$run_dir/app/index.js"
mkdir -p "$run_dir/probe/ios"
cp "$fixture_dir/Probe.mm" "$run_dir/probe/ios/RnbaseOtpMarkedText.mm"
sh "$devices_dir/otp-marked-delete-ios/module-enabled/build-module.sh" \
  "$run_dir/probe" "$matching_pods" "$app_frameworks" "$run_dir/probe.dylib"
(cd "$run_dir/app" && STIM_METRO_CACHE="$run_dir/metro-cache" stim start --json --reset-cache)
```

Open the retained Fabric shell on the assigned simulator with agent-device and the isolated Metro port. Attach LLDB, load the dylib and detach. Press Begin. Each `PASTE_SCOPE` ready record identifies the library, Fabric, Hermes, Metro URL, mounted editor tag and whether the probe attached. Use the Snapshot button to record the selection and UIKit text at each checkpoint. Next case removes the probe, records the resulting editor class and mounts a new editor. [HID sender](../../../dialog-ios-trap-tab/hid.py) · [UIKit editor lookup](../../editor.lldb)

For the localized rows, focus the number editor, select all with Command+A and paste the corresponding localized digits with Command+V. Tap the outside editor to blur. For at-limit, empty and empty-board, collapse the selection at offset 1 with Right. Paste `7` in the full field, a supported empty plain-text item, or an empty pasteboard, respectively. For same, paste `0` over the selection. Follow each with Command+A and a hardware `4`. For changed-source, paste `7`, set the clipboard to `4` and type `4` over the selection. Select all again and paste `8` from the new source. For bulk-type, call `insertText:@"１２３"` on the selected editor with an empty pasteboard. For invalid, paste `abc` over `12` and then select all and type `4`. For cleanup, paste `7`, press Detach and paste `8` over the result in that same field. Paste `１２３` over the selection in the outside TextInput. Restore the simulator's clipboard, close the owned agent-device session and stop the project's Stim run.

In the menu trial, set the clipboard to `4`. Long-press the zero, tap Select All in the iOS edit menu and then tap Paste. After recording the result, select all again and send `pasteItemProviders:@[[[NSItemProvider alloc] initWithObject:@"8"]]` to the same editor from LLDB. Record the result, blur and detach.
