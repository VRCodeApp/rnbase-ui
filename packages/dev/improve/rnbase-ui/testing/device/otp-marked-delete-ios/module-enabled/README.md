# iOS OTP marked-text replay

On an iPhone 17e simulator running iOS 27.2, the public six-slot OTP field kept the third slot focused while UIKit marked `a`. A simulator Backspace erased the mark, preserved the committed code `12`, and produced zero public value callbacks. The previous package emitted `12a` and moved focus to the fourth slot before deletion. [Baseline measurements](../README.md) · [Recorded trials and package identities](observations.json)

| Trial                                   | Result after the stock editor processed the input                                                        |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Delete the mark in slot three           | The key reached slot three. Its mark cleared and focus stayed there.                                     |
| Delete the mark in a plain TextInput    | The same editor delivered `a` and empty text and retained focus.                                         |
| Backspace on the empty third slot       | The OTP emitted `1` once and focused slot two.                                                           |
| Mark `d`, `dd`, `ddd` and unmark        | All three edits stayed in slot one. Unmark emitted `ddd` once, filled three slots and focused slot four. |
| Mark `1a` in a numeric field and unmark | The field reported `1a` invalid once, emitted `1` once and focused slot two.                             |
| Cancel the request to commit `dd`       | One change request reached the callback. All six slots stayed empty and slot one retained focus.         |
| Make a marked field read-only           | The buffer cleared. A subsequent unmark produced zero public callbacks.                                  |
| Disable a marked field                  | The buffer cleared. A subsequent unmark produced zero public callbacks.                                  |

The app used React 19.3.1, React Native 0.88.1, Hermes and Fabric. The replay compiled the module from the same extracted package served by Metro and loaded it into the running simulator process. UIKit supplied composition and simulator HID supplied Backspace. Installed language keyboards and physical iPhones remain unverified.

## Reproduce

1. Use the shared staging helper with a standalone consumer's dependency directory, the two packed archives, a new app directory and `App.jsx.template`. Copy `index.js.template` to the app as `index.js`. Start its Metro through Stim. The entry point displays a Begin button so the OTP package first loads after the native module becomes available. [Staging helper](../../select-ios-page-scroll/stage.py)
2. Compile the observer with `sh build-module.sh EXTRACTED_REACT_PACKAGE MATCHING_PODS_DIR RETAINED_APP_FRAMEWORKS OUTPUT_DYLIB`. Open the retained debug app using agent-device. Attach LLDB to that process, run `process load /absolute/path/to/output.dylib`, and detach. Press `id=begin`. Verify the fixture's `ready` event reports Fabric, Hermes and the marked-text module. [Compiler command](build-module.sh)
3. Use the editor lookup and UIKit snapshot commands from the previous replay. Run the trials above in order. Between trials press `id=reset`. For the first three press `id=slot-2`, `id=raw`, and `id=slot-2` respectively. Use simulator HID usage 42 for deletion. In the other trials press `id=slot-0`. Supply each marked value with `setMarkedText:selectedRange:`, and take a settled snapshot before the next operation. For the last two trials press `id=lock` and call `unmarkText` on the original slot, even if it has lost focus. Compare the six UIKit values, marked ranges, first responder and public callbacks against the saved checkpoints. [Editor lookup](../editors.lldb) · [UIKit snapshot](../snapshot.lldb) · [HID helper](../../dialog-ios-trap-tab/hid.py)
4. Run `python3 verify.py` to verify the saved trials and fixture hashes. Run the parent directory's verifier for the original regression and stock UIKit notification controls. [Evidence verifier](verify.py)
