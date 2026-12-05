# Popup focus and choice key integration

The popup initial-focus and choice-key repairs were applied to `cd24d3af` as `b7f2726d` and `e781bb1c`. Builds at `cd24d3af` and `e781bb1c` used the same pinned Base UI source, `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. All integration checks used the pair built at `e781bb1c`, including the replays with the repaired fixture.

| Package archive    | Source     | SHA-256                                                            |
| ------------------ | ---------- | ------------------------------------------------------------------ |
| Baseline React     | `cd24d3af` | `404d98d6407e0a0f877a58bdb7780dc08ef99fbdb10e40756b925ae2241c8bef` |
| Integrated React   | `e781bb1c` | `f3813f386191d6feb0ca5ff6ad5c2c1d5cb1ac000cd685d1b3830d6b243a4575` |
| Utils, both builds | Both       | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

## Popover focus replay

With the old fixture, both fresh package pairs passed 164 of the 166 neighboring renderer cases. Both failures occurred during the first opening focus request. The popup's mocked `contains` queried Testing Library's global `screen` before `render` had published its queries. Candidate selection threw before requesting focus. An otherwise unrelated render could also replace those queries and make the same popup reject its own button as a descendant.

The fixture now models ancestry and connectivity with the committed popup, button and editor refs. The mapped hide case delivers button focus, hides the same connected host and verifies one imperative request on the same popup. The controlled reopen case holds the first opening frame and renders a separate root so `screen` points elsewhere. It checks that the original popup initially requests button focus, then unmounts and requests focus on its new popup host when reopened. Replacing only the ref-based ancestry check with the old global lookup made that test fail on the integrated archives. A probe identified the original popup as the first request's target.

Both cases passed together on the integrated archives. All six hidden-focus cases also passed with the cases reordered using Jest seed 92321 on both archive pairs. The fixed 166-case comparison passed on the baseline. The integrated run included all 166 cases in the 852-case gate below. [Renderer fixture](../popover-hidden-focus.native.test.tsx)

## Integrated archive checks

| Check                                                                  | Passing cases |
| ---------------------------------------------------------------------- | ------------: |
| Android window initial focus                                           |            45 |
| Android window public choice and implicit Form                         |            76 |
| Android window final focus and Menu-to-Dialog                          |        40 + 6 |
| Android window Button registered route                                 |            28 |
| Android window Combobox grid, default and generic keys                 |         8 + 8 |
| Scoped renderer across popup, choice, Form, Button and Combobox suites |           852 |

The two generic Button repeat controls failed on both packs and the other 26 cases passed. Generic React Native 0.88.1 key capture omits repeat metadata on this route. Both strict TypeScript fixture checks resolved the extracted native declarations from the integrated archive pair. The 852 renderer runs span 48 suites and include 747 upstream product runs and 105 native contracts, with zero missing, duplicate or unmatched scoped mappings.

The initial-focus window results match all 24 pinned helper variants by expanded title and helper line. The choice window results cover 16 variants from 15 declarations in each key configuration. The choice fixture IDs for the two multiline Checkbox veto cases use declaration lines 804 and 832. The inventory retains the platform residuals. Popover line 111 retains its mapped hidden-button replay, and controlled reopen remains a native-only control. [Initial-focus observations](popup-initial-focus-observations.json) · [Choice declarations and replay](choice-form-keys.md)
