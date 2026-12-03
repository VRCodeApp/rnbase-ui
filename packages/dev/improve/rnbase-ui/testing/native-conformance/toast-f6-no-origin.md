# Toast F6 from a window without a focused control

Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, `ToastViewport.test.tsx:503`, “returns focus to the body on F6 when nothing had focus before entering.” The original starts with one toast, observes `document.body`, sends F6 and Tab, asserts focus on the toast root, then sends F6 and asserts `document.body` again. The source remembers the body as the origin and blurs the current element on return.

The packed Android baseline had two independent gaps. Android's ordinary view dispatch needs a focused branch, so the first F6 never produced a Toast event in the foreground window with no focused View. The existing return policy required a valid origin View, so a deliberately empty origin needed its own visit state.

On Android API 28 and newer, a registered PortalHost listens for an unhandled plain F6 when its foreground window has no focused View. The PortalHost itself is the event source. The command checks window focus and checks the whole window again for a focused View before entering. F6 from within that visit clears focus while briefly blocking the window's automatic descendant refocus. Focused-control shortcuts still use the focused View's tag and the existing origin eligibility rules.

## Focus observations

The API 35 Robolectric Activity dispatches key down and key up through Android's `ViewRootImpl`. Its event dispatcher records the React event. The harness separately applies the command that the packed public React Native renderer verifies. The initial and final checks use both `Activity.getCurrentFocus()` and the decor view's `findFocus()`.

| Step                 | Actual keyboard focus in the mounted Activity | React key source |
| -------------------- | --------------------------------------------- | ---------------- |
| One toast, before F6 | No View, window focused                       |                  |
| First F6 accepted    | Toast viewport                                | PortalHost       |
| Tab accepted         | Toast root                                    | Viewport         |
| Second F6 accepted   | No View, window still focused                 | Toast root       |

The packed renderer mounts the public PortalHost and Toast parts, including the Close and Action controls from the original list. It verifies the three command sources, the viewport's expanded state during the visit and the collapsed state when Android reports `focusedTag: 0`. The exact title maps once as `dedicated-partial`.

## Controls

| Pinned case or control                                          | Evidence                                                                                                                                                                    |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Focused origin, line 246                                        | A mounted stock ReactEditText regains focus following the same three keys.                                                                                                  |
| Consumer cancellation, line 350                                 | The packed renderer consumer prevents F6 and suppresses the restore command. The mounted two-provider replay retains the actual current focus when the command is withheld. |
| Manual focus, lines 369 and 388                                 | The focused toast receives both F6 phases through its Android key listener. The same check passes after a completed no-focus visit.                                         |
| Removed, disabled, hidden or blocked origin, lines 413 and 1847 | Ordinary key delivery remains with the actual focused viewport. Disabling the origin mid-chord suppresses the stale release command.                                        |
| Empty viewport, line 442                                        | The mounted Activity callback receives both F6 phases with no registered active toast. Control+F6 also reaches the callback.                                                |
| Two providers, lines 461 and 550                                | The first active viewport owns entry and return within the same host. The renderer and prior hardware replay also cover returning to a focused editor with two providers.   |
| Wrong tag or focus acquired before command                      | A viewport tag cannot stand for an absent origin. A focused sibling outside PortalHost and a focused PortalHost both invalidate the pending no-focus command.               |

The baseline delegates both phases of the first F6 to the Activity and delivers zero Toast events. A packed variant that uses ordinary `clearFocus()` reaches the toast and executes the return command, then Android refocuses the viewport. These failures distinguish missing entry from unsuccessful return.

The preceding hardware replay established the focused-editor route, consumer veto and return with two providers on an older Android Fabric build. The retained emulator had no installed Toast fixture during this audit, so it was left in its original state.

## Verification

- The baseline and candidate React tarballs differed only in `RnbaseToastKeyboard.java`. The packed Jest resolver checked that public Toast and PortalHost imports selected the native exports.
- The packed renderer gate passed 239 checks across 16 suites, including the generated Toast Root and Viewport suites and neighboring hardware suites. The title audit counted 208 upstream runs and 31 native contracts with zero mismatches. Changing the line 503 title in the result produced one mismatch and one unmatched test.
- The Java harness passed 29 tests against the candidate tarball, including 10 Toast cases and the shared Menu, Dialog, Popover and editor controls. It uses the offline Gradle recipe in [the Android focus harness](android-focus-scope/README.md).
- Strict conformance types, the packed public native type checks under NodeNext and Bundler, and the root Vite+ checks passed.

## Outstanding assertions

- Physical keyboard delivery through a Fabric Activity linked with the new Java bridge, including its real event transport and focus notifications.
- The pinned browser's literal `document.body` identity, browser default action, and DOM focus guards. The Android observations establish absence of control focus in a still-focused window.
- No-control entry on Android API 24–27, where the unhandled-key API is unavailable, and on iOS.
