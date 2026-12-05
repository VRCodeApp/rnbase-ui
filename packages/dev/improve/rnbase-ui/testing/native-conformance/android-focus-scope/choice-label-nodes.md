# Android label nodes for Checkbox, Radio, and Switch

The mounted Android replay uses the public packed Fabric controls from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. It applies their committed props to stock React Native 0.88.1 Android Views and Text in an API 35 Activity. Android's app-process `AccessibilityNodeInfo.getLabeledBy()` returns the label node. Each result matches the framework's stored destination ID and the independently queried Text node's source ID and text. The replay also reads the choice's native ID, Android label and name tags, and content description. The same choice View remains attached across ID changes. [Fabric fixture](../choice-label-window.native.test.tsx) · [Android Activity](src/test/java/com/rnbaseui/keyboard/ChoiceLabelWindowTest.java) · [Android app-process accessibility queries](<https://developer.android.com/reference/android/view/accessibility/AccessibilityNodeInfo#setQueryFromAppProcessEnabled(android.view.View,%20boolean)>)

The original assertions use HTML labels. The packed native counterparts use `Field.Label` for sibling associations and one `Field.Item` per choice where a group shares the same `Field.Root`. Two `Field.Label` hosts succeed one another for the ID-change cases. The earlier iPhone receipt covers choice activation and separate group IDs. The earlier Android receipt exercises touch-driven label actions and control registration. This replay adds the stock Android node evidence for the seven titles below. [iPhone label receipt](../../device/associated-labels-ios/README.md) · [Android action receipt](../../device/choice-label-actions/README.md)

| Original declaration                                                                                                                                            | Mounted Android counterpart                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| [CheckboxGroup 959](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/checkbox-group/CheckboxGroup.test.tsx#L959) | The group shares one Field.Root. Parent, Fuji, and Gala each reference their own distinct Text node with All, Fuji, and Gala respectively. |
| [CheckboxRoot 1750](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/checkbox/root/CheckboxRoot.test.tsx#L1750)  | The Checkbox resolves its registered sibling named Label.                                                                                  |
| [CheckboxRoot 1763](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/checkbox/root/CheckboxRoot.test.tsx#L1763)  | The same Checkbox node changes ID from `checkbox-input-a` to `checkbox-input-b` and its label destination changes from Label A to Label B. |
| [RadioRoot 94](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/radio/root/RadioRoot.test.tsx#L94)               | The Radio resolves its registered sibling named Label.                                                                                     |
| [RadioRoot 109](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/radio/root/RadioRoot.test.tsx#L109)             | The same Radio node changes ID from `radio-input-a` to `radio-input-b` and its label destination changes from Label A to Label B.          |
| [SwitchRoot 139](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/switch/root/SwitchRoot.test.tsx#L139)          | The Switch resolves its registered sibling named Label.                                                                                    |
| [SwitchRoot 152](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/switch/root/SwitchRoot.test.tsx#L152)          | The same Switch node changes ID from `switch-input-a` to `switch-input-b` and its label destination changes from Label A to Label B.       |

The literal HTML `for` and `aria-labelledby` attributes, automatic association by a hidden input's ID, and separate HTML hidden input identity remain browser assertions. The fixture supplies the Activity's window size and visibility in Robolectric. Installed Fabric delivery, assistive-service processing and spoken output remain unmeasured.

## Label removal and order controls

The baseline clears both Android label tags when the active Field.Label unmounts. The same node still exposes “Label B” as its content description for Checkbox, Radio, and Switch. React Native 0.88.1's Android view manager skips the content-description write when the supplied name disappears and it has no other text. The candidate provides an empty Android accessibility label in that state. All three mounted nodes clear their descriptions. Remounting the control is unnecessary.

For explicit ordered IDs, React Native 0.88.1 uses the first ID for Android's single `labeledBy` relationship. Reversing the IDs changes the destination between the same two stock Text nodes. An unknown first ID leaves the relationship empty even when the second ID exists. A separate archive points Checkbox at a different Text node also named “Label”. Its node still has the expected description, and the exact target assertion detects the wrong association. [Node observations](choice-label-node-observations.json)

## Repeat the exchange

Use separately built and packed React and Utils archives for each source revision. Use the packed native resolver and the matching React archive for the JVM. Run the following commands concurrently against a fresh exchange directory. [Archive staging and Android dependencies](popup-list-scroll.md#repeat-the-exchange)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_CHOICE_LABEL_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='choice-label-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"
```

```sh
gradle --offline --no-daemon -p "$fixture/android-focus-scope" test \
  --tests '*ChoiceLabelWindowTest' \
  -PchoiceLabelExchange="$exchange" -PrnbaseTarball="$react_tarball" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir"
```

Set `RNBASE_CHOICE_LABEL_BASELINE=1` on the original archive to check the observed stale description. `RNBASE_CHOICE_LABEL_FILTER` selects one or more platform cases by ID. Each case saves its projected Fabric tree and Android nodes separately.

| Independently packed source   | React SHA-256                                                      | Utils SHA-256                                                      |
| ----------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Published baseline `36abde7d` | `1666ff606108b6e97f018f69ab5d98b3b0100265a24b866866eb5f5fd16d8753` | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
| Candidate `04fd1a68`          | `96d24e1b4800550629614954b85e4e46b6087eeb6a10b5729beedfcc2963ebff` | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

Both archives pass all eight mounted cases with 14 positive app-process label lookups per archive. All 876 packed web runtime entries match byte for byte. The six neighboring packed renderer suites pass 121 checks. The native types, AST and Vite+ check and test gates pass. [Exact registration inventory](../choice-controls-selection.cjs)
