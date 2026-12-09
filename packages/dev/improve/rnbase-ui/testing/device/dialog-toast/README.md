# Dialog and Toast on installed Android

`dialog-toast.json` records an Android API 36 Fabric app (React Native 0.88.1) driving the packed package with injected mouse, touch and keys, and with the notification shade for window blur and focus. Each case names its upstream test, and every case has a control: a package with one behaviour broken that fails the same check.

The package was packed from `a8aa5e53` ("Enter the Android Toast viewport with F6 when nothing had focus") before the branch was rebased. Later rebases added an iOS file and a change to the Android modal Tab loop to the packaged sources. All 34 cases passed again on a package built with them, without rerunning the controls.

## Run

```sh
cp App.jsx.template <app>/App.jsx
python3 run.py out.json --serial <serial> --injector <contact.jar>
python3 verify.py --report out.json
```

The injector is the one in `../drawer-contacts`. `control.py` builds the broken JavaScript packages. The four `java-*` controls in `receipt.py` need the APK rebuilt: `java-stock-traversal` uses the four keyboard sources from before the modal Tab trap, `java-f6-keeps-focus` removes `focused.clearFocus()` from `RnbaseToastKeyboard.java`, and `java-tab-keeps-viewport` adds `if (canFocus(origin)) return;` after that file's attempt to focus the first toast on Tab. `java-no-origin-restore` stops that file refocusing the origin of a Toast visit. `receipt.py` assembles `dialog-toast.json` and rejects a replay that fails or a control that does not.

## Bug found by this replay

With nothing focused, F6 into the Toast viewport let Android's default focus land on the window's first control, so the viewport had no origin to return to. `RnbaseToastKeyboard` now leaves touch mode without focusing a control. `ToastShortcutTest.noFocusEntryInTouchModeSkipsTheWindowsDefaultControl` fails without the fix.

## Limits

- Android gives focus to the first control when the focused one is removed. Scenes that expect focus to return to a control put a decoy ahead of it, so a missing return cannot pass.
- `dialog-no-default-popover-return` is intermittent on a heavily loaded host: the programmatically opened Dialog sometimes takes no initial focus. A run like that fails its `opened` step and proves nothing either way.

- Nothing here ran on iPhone. The closed rows depend on a mouse, hardware keys, Android view focus, or Android's window focus and blur events, which React Native does not emit on iOS.
- `dialog-drag-outside-*` covers a mouse on Android; [the touch drag on both platforms](../dialog-completion/README.md) is separate.
- `dialog-contents-trap` covers the Android half of its row; [the iPhone half](../dialog-tab-trap-ios/README.md) is separate.
- The `modal-tab-*` cases check a port bug (Tab leaving a modal Dialog for its backdrop) and close no catalog row by themselves.

## Floating focus rows

`floating-focus.json` records `FloatingFocusManager.test.tsx:2289` (Escape closes a hover-opened popup and it stays closed) and `:2671` (the last connected popup keeps its Android focus) with three controls, each failing at the replay step. `no-escape-dismiss` fails 2289 after the Escape. `unstable-popup-trigger` and `no-dialog-focus-scope` fail 2671 at its `after-escape` and `drawer-open` steps.

The replay found three port bugs, each with a test that fails without the fix:

- `RnbaseHardwareKeyScope.focusPopupView` treated the focus Android hands over when it removes a closing popup as a newer owner, so the popup it opened never kept focus (`PopupMouseFocusTest.focusesTheRequestedViewAfterTheFocusedViewIsRemoved`).
- A popup trigger remounted whenever a modal opened under `PortalHost`, because it counted as hosted only while the host's Tab order was not suspended (`popup-trigger-stable-host.native.test.tsx`).
- A modal Dialog opened by code with `initialFocus` moved focus without the focus scope, and a popup closing under another modal restored focus into the page behind it (`dialog-popover-handoff-focus.native.test.tsx`).

`floating-focus.json` was recorded again for the seven rows below. Each has a control that fails at the step that measures it: `FloatingFocusManager` 2270 (`no-any-return-focus` fails the focused reference after Escape) and 2409 (`no-nearest-restore` fails the nearest tabbable control after the focused one is removed), `useFocus` 17 (`no-use-focus-blur` fails `after-restore`), and `useHoverTriggerInteraction` 365 (`no-hover-close` leaves the popup open after leave), 475 (`no-reset-rest-on-large-move` opens before the reset timer expires), 512 (`reset-rest-on-move` fails `after-rest`) and 541 (`wrong-hover-reason` reports reason `none`).

Dropped, with the reason:

- `FloatingFocusManager` 2263: `hover-focuses-reference` passed. Calling `focus()` on the reference host does not give an Android View focus, so the case cannot fail.
- `FloatingFocusManager` 2278: the replay found a port bug, where the popup's own close control removed the View Android had focused, so focus moved to the window's first control instead of the reference. The attempted fix (kept in `~/Library/Caches/rnbase-ui/ffm-inside-close.patch`) had no JavaScript test that failed without it, so it is not in the tree.
- `useHoverTriggerInteraction` 374: `always-hoverable-tooltip` passed. The popup closes on the move onto it with or without `safePolygon`, so the control cannot isolate the row.
- `useDismiss` 279: `stale-touch-dismiss` failed the 12 px case and passed the 6 px case, so one of the two distances has no control.

The Java fix has a JVM regression test and no device control, which needs an APK rebuild.
