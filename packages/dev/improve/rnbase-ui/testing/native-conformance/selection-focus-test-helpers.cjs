const focusPath = "utils/popups/interactions/useFocus.test.tsx";
const focusTitle = "useFocus › does not reopen when focus is restored after leaving the tab";
const pointerPath = "test/pointer.test.tsx";
const interactionsPath = "test/useTestInteractions.test.tsx";

const dedicatedCases = {
  [focusPath]: { "private-use-focus.native.test.tsx": [focusTitle] },
};

const behaviorResiduals = [
  {
    file: `src/${focusPath}`,
    title: focusTitle,
    remaining:
      "The shipped native PreviewCard trigger receives restored focus after Android window and iOS application events replayed through React Native AppState. Both paths keep the delayed popup closed and accept fresh focus with the original delay. OS delivery and focus restoration on a device remain unverified.",
  },
];

const pointerCases = {
  "reports the requested timeStamp to React handlers":
    "Native Drawer source lowering uses nativeDrawerPointer for responder gestures and nativePointer for compatibility pointer input. Both deliver 1000, 1050, and 1100 to the renderer's host callbacks.",
  "delivers the rest of the init alongside the timeStamp":
    "Checks the same pointer ID, mouse type, coordinates, button state, and explicit stamp on the nativePointer path. Native page coordinates replace PointerEvent client coordinates.",
  "rejects a non-positive timeStamp instead of falling back to the real clock":
    "Both native runner transports reject the pinned zero stamp before dispatching any callback. Their asynchronous rejection replaces the web helper's synchronous exception.",
};

const interactionsCases = {
  "correctly merges functions": {
    reason:
      "The native runner drives actual native hosts. The shipped mergePropsN path preserves all three press handlers and the distinct pointer handler, with product right-to-left ordering. The web test helper's getter does not run in the native harness.",
  },
  "does not error with undefined user supplied functions": {
    reason:
      "The packed native merger keeps an existing event handler callable when the supplied user event prop is undefined. A real Button press exercises the retained callback.",
  },
  "does not break props that start with `on`": {
    reason:
      "The packed prop merger used by native render paths retains onlyShowVotes and the original onyx function. The upstream test getter itself is not used by the native runner.",
  },
  "does not break props that return values": {
    reason:
      "The packed native prop merger leaves the non-event onyx callback and its return value intact. This checks the analogous native path rather than importing an unused web test getter.",
  },
  "adds focusable props to floating elements": {
    status: "browser-only",
    reason:
      "The web test helper adds the DOM focusable marker and tabIndex=-1. Native floating hosts use their own focus and accessibility bindings and have no matching DOM decoration.",
  },
  "strips active and selected from item props passed to item callbacks": {
    executed: false,
    reason:
      "The native private fixtures bind native item handlers directly and report selection through accessibilityState. No native runner has a getItemProps test helper that passes through and then strips synthetic active or selected inputs.",
  },
  "prop getters are memoized": {
    reason:
      "Checks the shipped native getButtonProps getter used by trigger and item renders. Its identity survives an unrelated state update, runs the effect once, and stays callable. The original three web interaction getters are absent from the native runner.",
  },
};

function infrastructureDisposition(title, reason, nativeFile, status = "test-infrastructure") {
  return {
    status,
    coverageScope: "test-infrastructure",
    reason,
    ...(nativeFile ? { nativeFile, nativeTitle: title, exactNativeTitles: true } : {}),
  };
}

function focusTestHelperDisposition(file, title) {
  if (file === `src/${focusPath}` && title === focusTitle) {
    return { coverageScope: "native-internal", exactNativeTitles: true };
  }
  if (file === pointerPath) {
    const reason = pointerCases[title.replace(/^firePointer › /, "")];
    if (reason)
      return infrastructureDisposition(title, reason, "pointer-fixture-audit.native.test.tsx");
  }
  if (file === interactionsPath) {
    const entry = interactionsCases[title.replace(/^useTestInteractions › /, "")];
    if (entry) {
      const nativeFile =
        entry.status || entry.executed === false
          ? undefined
          : "interaction-helper-audit.native.test.tsx";
      return infrastructureDisposition(title, entry.reason, nativeFile, entry.status);
    }
  }
  return undefined;
}

module.exports = { behaviorResiduals, dedicatedCases, focusTestHelperDisposition };
