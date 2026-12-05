# Autocomplete closes on Tab after selecting and retyping

This replay covers the single unparameterized declaration at `AutocompleteRoot.test.tsx:348`, **closes popup on Tab after selecting with Enter and typing again**. The Base UI pin is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` and the test blob is `73dc6e473b9d420954f66aca58614001f11d1c4c`. The original includes a following button and asserts that its list closes after Tab. The existing `autocomplete-interactions.native.test.tsx` renderer case checks the role, highlight and close event, and supplies the final focus change directly. The window exchange measures that change using the exact stock editor and following View tags. [Pinned source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/autocomplete/root/AutocompleteRoot.test.tsx#L348) · [Native mapping](../selection-collections.cjs) · [Renderer case](../autocomplete-interactions.native.test.tsx)

The packed public Autocomplete mounts with `items={['alpha', 'alpine', 'beta']}`, `autoHighlight`, a native `PortalHost` and the stock Pressable equivalent of the original following button. The API 35 Activity projects the committed Fabric tags through the React Native 0.88.1 View and TextInput managers. Its `ViewRootImpl` receives the editor mouse click and both phases of each key. The focused stock `ReactEditText` input connection commits each character and clears the editor by replacing its full selection. Each packet feeds the Android event back through the mounted ReactFabric host. The following host keeps window focus through Tab release and the next committed hierarchy. [Fabric fixture](../text-popup-field-window.native.test.tsx) · [Android exchange](src/test/java/com/rnbaseui/keyboard/TextPopupFieldWindowTest.java)

| Action                       | Editor and popup                                                                                          | Android window focus                                               |
| ---------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Mouse click, enter `al`      | Public value is `al`. The visible list highlights `alpha`.                                                | Stock editor                                                       |
| Enter down and up            | One `topSubmitEditing` on down, text becomes `alpha`, and the list unmounts after one `item-press` close. | Same stock editor                                                  |
| Clear and enter `a`          | Public and native text are `a`. The popup opens again and the list is visible in the window.              | Same stock editor                                                  |
| Tab down, up and next commit | Text stays `a`. The editor blurs once and the list unmounts after one `focus-out` close.                  | Stock following View from down through release and the next commit |

With default Android key settings, the editor's submit event commits Enter and the actual Android focus notifications close the popup. With generic key capture enabled, Tab down additionally reports `topKeyDown` on the editor and release reports `topKeyUp` on the new host. Both profiles enable React Native's imperative focus events to observe native focus changes. No renderer focus command is issued for Tab. The Android event collector keeps the latest coalescible `topChange` from a single input transaction to model Fabric's event queue. It preserves both discrete key phases.

The window exchange projects fixture layout and substitutes for the JNI mount and event boundary. Installed Android Fabric delivery, physical keyboards and installed IME delivery, and iOS remain open. The original uses an intrinsic HTML input and button. The native equivalent checks the stock host identities and actual Android focus. Intrinsic HTML identity and browser traversal remain browser assertions.

## Packed archives

The baseline is local trunk `41a9e0856e97d783e12ceacc10f47343d69fbf3e`. Its React SHA-256 is `a72c58cee50c433b0647585a81ac19e28223352f439ab194fc4bbefff8a1f115`. All runs use Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The selectively faulted React archive has SHA-256 `4497b516e3bc827be2b13f325bb077652043bc8f7b180db7e0d17d9dd4bf957b` and removes only the packed portal's accepted-focus close call. Its Android sources are byte-identical to the baseline.

The baseline passes the pinned original in both key profiles. With generic capture enabled, inserting a stock Pressable immediately before the original next host sends Tab to the inserted host and still closes the list. The 162 neighboring packed tests also pass. The isolated branch adds window verification and per-declaration evidence.

The faulted archive preserves the Enter commit, clear, retype, native blur and Tab destination. In both key profiles, the reopened list stays visible after Tab and the `focus-out` callback never fires. The pinned case and inserted-host control both detect that regression.

## Replay

Use fresh stage and exchange directories. Stage the React and Utils archives under `$stage/node_modules/@rnbase-ui` using the [archive setup](../composite-form-space.md#reproduce-with-isolated-package-archives). Use the API 35 dependencies listed in the [Gradle setup](README.md). Start Gradle while Jest waits for the window response. Pass `false` for the default profile and `true` for generic key events. The two profile runs need separate exchange directories.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
mkdir -p "$exchange"
RNBASE_TEXT_POPUP_FIELD_EXCHANGE="$exchange" RNBASE_TEXT_POPUP_FIELD_FILTER='^autocomplete-348' \
  SELECT_PACKAGE_STAGE="$stage" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='text-popup-field-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk" \
  -PtextPopupFieldExchange="$exchange" -PtextPopupFieldGenericKeys=false
```
