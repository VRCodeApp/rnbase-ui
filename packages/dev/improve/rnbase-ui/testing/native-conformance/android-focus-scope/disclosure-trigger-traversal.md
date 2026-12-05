# Disabled custom disclosure triggers

The pinned AccordionTrigger line 53 disables the item, and CollapsibleTrigger line 65 disables the root. Both render their trigger with `nativeButton={false}` and a span, assert `aria-disabled="true"`, `tabindex="-1"`, and absence of the HTML `disabled` attribute, then press Tab and check that the trigger did not take focus. Both exact titles retain their renderer mappings in `disclosure.native.test.tsx` and link to a mounted Android replay. [Accordion original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/accordion/trigger/AccordionTrigger.test.tsx#L53-L73) · [Collapsible original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/collapsible/trigger/CollapsibleTrigger.test.tsx#L65-L81)

The replay supplies `nativeButton={false} render={<View />}` through the public API. The host adapter recognizes the direct View override and supplies the Pressable-backed stock ReactViewGroup for its activation handlers. The packed public Button provides distinguishable preceding and following Android Views. The two default disclosure triggers, custom Button, and default Button repeat the same sequence. The Activity uses the stock Android API 35 Window key route with React Native 0.88.1. It exercises both the default pointer flag and explicit pointer opt-in.

From the preceding Button, Tab skips the disabled trigger and focuses the following Button. From the following Button, Shift+Tab returns to the preceding Button. The exchange dispatches the Shift press and release and each Tab phase through the window. Enabling the trigger preserves its Fabric tag and Android View identity and inserts it in both directions. A primary mouse press and release at the View's measured center opens the panel, and a second press closes it. When disabled, the same coordinates hit the nearest enabled ancestor in stock RN touch targeting. Both panels stay closed and their value and open callbacks remain silent across the disabled contacts. The re-disabled View again leaves the forward and backward sequences with both sibling Buttons intact.

The committed host prop `focusable` follows false, true, false across the three phases. Stock Android reports `View.isFocusable()` true throughout because the host remains accessible. Native enabled state and accessibility enabled state follow false, true, false. For the independent control, use the same packages and apply only `View.setEnabled(true)` to the mounted trigger after applying the stock props. The disabled trigger then enters the actual traversal while the JavaScript trigger still reports disabled and suppresses activation. This demonstrates which native property is needed for this window's skip. Literal HTML attributes and installed input delivery remain separate.

Use the archive and Gradle dependency locations in the [Android fixture setup](README.md). Run the Java and Jest commands concurrently with a fresh exchange directory and matched React and Utils packages.

```sh
gradle --offline -p android-focus-scope test \
  --tests '*PopupFinalFocusTest.dispatchDisclosureTriggerInputInTheActivity' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PdisclosureTriggerExchange="$exchange"
RNBASE_DISCLOSURE_TRIGGER_EXCHANGE="$exchange" node __run.cjs \
  --resolver "$PWD/select-aligned-packed-resolver.cjs" --testPathPattern=disclosure-trigger-window
```

For pointer opt-in, add `-PdisclosureTriggerPointerEvents=true` and set `RNBASE_DISCLOSURE_TRIGGER_POINTER_EVENTS=1` on the Jest command. For the independent negative, set `RNBASE_DISCLOSURE_TRIGGER_KEEP_ENABLED=1` and `RNBASE_DISCLOSURE_TRIGGER_FILTER='^(accordion|collapsible)-view$'`. The unchanged assertions should then reject those two scenarios. [Fabric fixture](../disclosure-trigger-window.native.test.tsx) · [Android Activity exchange](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java)
