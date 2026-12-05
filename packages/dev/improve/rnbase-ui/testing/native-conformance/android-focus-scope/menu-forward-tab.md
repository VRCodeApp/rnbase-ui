# Forward Tab from an open Menu on Android

Base UI's pinned Menu.Root declaration at line 1877 runs with contained and detached triggers. It opens a nonmodal Menu between two editors, focuses Item 1, presses Tab, and requires the next editor to own input focus as the Menu unmounts. Both declarations have the same observable native focus destination. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/root/MenuRoot.test.tsx#L1877) · [Android and Fabric replay](../popup-list-scroll-window.native.test.tsx)

The private baseline is `43cc7db2` with the typeahead fixture `bf4e17b6` reapplied as `47a6b462` and the Toast height repair `d22ab894` reapplied as `9e89f4dc`. The replay uses packed public React and Utils packages, a Fabric renderer, and a stock React Native 0.88.1 Android API 35 Activity under Robolectric.

| Scenario in both trigger arrangements   | Baseline at key release                                       | Repaired at key release                                            |
| --------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------ |
| Accepted Tab from Item 1                | Menu unmounts and Before takes focus.                         | Menu unmounts and After takes focus.                               |
| Accepted Tab inside a Popover           | The same Popover remains mounted and its trigger takes focus. | The same Popover remains mounted and its After editor takes focus. |
| Caller cancels `focus-out`              | The Menu stays open with Item 1 focused.                      | The Menu stays open with Item 1 focused.                           |
| Caller requests another editor on close | The requested editor takes focus.                             | The requested editor takes focus.                                  |

In the baseline, Tab down reports Item 1 and already resolves After. In the commit applied before key release, Android removes Item 1 and may assign focus to the first available host. The previous focus command then preserves that host. The repaired Android trigger scope observes focus across that one handoff and recognizes the first focus assignment after the source becomes ineligible. The Java command still runs only after Menu accepts the close. Its destination search still uses the committed native order. Before can briefly emit focus and blur during unmount, and the requested editor owns focus by key release. This repair leaves Menu.Popup final-focus policy unchanged.

Stock window controls also cover focus placed on Before or Toggle while Item 1 is still mounted, a caller taking focus after Android has cleared it, and a loss and return of window focus during the transfer. Existing reverse Tab, submenu and nested Dialog cases preserve their ownership. The retained APK predates the bridge, and installed Android and iOS keyboard transport remain unverified. No APK was built or installed.

## Verification

Use the [packed Android exchange recipe](popup-list-scroll.md#repeat-the-exchange) with `RNBASE_POPUP_SCROLL_FILTER='^menu-forward-tab-'` and both values of `-PpopupScrollGenericKeys`. The exchange records the command, the popup's mounted state, the native focus events and exact focus tag, and the close requests. The replay also checks that an outer Popover keeps its original tag. The [shared popup Tab exchange](README.md#tab-dismissal-from-a-highlighted-popup-list) and [Toast exchange](toast-focus-window.md#reproduce) reuse the same packs.

| Neighbor                                                                   | Verified result                                                         |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Menu forward Tab, roving focus, typeahead, Space, and popup-to-Dialog keys | 34 cases with generic capture off and 40 with it on.                    |
| Shared Android popup initial and final focus                               | 48 initial-focus cases and 40 final-focus cases with default key flags. |
| Nested Menu and Dialog                                                     | Six mounted cases.                                                      |
| Shared Menu, Select and Combobox Tab                                       | Both directions for all three, with seven renderer checks.              |
| Android Menu and Popover Tab bridges                                       | 22 mounted checks, including caller and window focus controls.          |
| Android Toast                                                              | 10 mounted cases in each key mode.                                      |
| Packed neighboring renderer suites                                         | 1,161 cases across 64 suites.                                           |

The baseline React archive has SHA-256 `a85b6b2a25980c322027e557bc8dd68def3fc92ac3df7604bbdb566d17a02d73`. The repaired React archive has SHA-256 `e7f0adb7eb7fde536253e343e758579e7e1a4802047c1484fa623432cafbd1c8`. All runs use Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

Each control changes one module in the repaired React archive. Use `menu-roving-control.py` in this directory and stage each archive independently with the same Utils package and fresh exchange directory. The Android controls also compile the modified Java file from the corresponding archive.

| Control                   | Observed regression                                                                                                               | React SHA-256                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `forward-tab-no-handoff`  | Both standalone runs stay on Before and both nested runs stay on the outer trigger. All four veto and caller-focus controls pass. | `bfc47380001efe01635f2a999d89a2e26a36d41aa522f3cca66a361330366a1c` |
| `forward-tab-ignore-host` | Both caller-focus runs finish on After instead of the caller editor. All four accepted Tab runs and both veto runs pass.          | `72961752515b7a43ddb1f03c47ecc390d7b8001485d49d5fcff1b8227c5f91b8` |
| `toast-stale-height`      | A retained Toast that resizes during exit reopens with the old height. The other eight Toast public contract checks pass.         | `a2ee999d21b2a7ad059213cb72bb4e55aed56f9afd2b0cd70e12a77468ec9607` |

## Combined replay on 422bcb86

After replaying the typeahead fixture, Toast height repair, and Android Tab handoff onto `422bcb86`, the exchanges all used one matched pack. React SHA-256 was `fd5d38cd2004b97d83ebef740a6971f3649804baa715227b5f1da540fadf3e68`. Utils SHA-256 was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

| Replay                                   | Stock Android flags                                                               | Generic key capture                                                                          |
| ---------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Menu forward Tab and adjacent list cases | 14 passed, including all eight forward-Tab rows and six default navigation cases. | 43 passed, including all eight forward-Tab rows, typeahead, Space, and nested Dialog Escape. |
| Popup final focus                        | 46 passed.                                                                        | 46 passed.                                                                                   |
| Toast focus                              | 10 passed.                                                                        | 10 passed.                                                                                   |

With `finalFocus={false}`, a mouse release closes Menu and leaves the Android window active with no focused View in either mode. Forward Tab still focuses After through release in both trigger arrangements and leaves the outer Popover mounted. The same packed Toast passed the renderer's retained-height regression. [Menu final-focus replay](popup-final-focus.md#menu-mouse-dismissal-with-finalfocus-false) · [Toast height replay](../../device/toast-layout/README.md)
