const replay = [
  "addEventListener.test.ts",
  "areArraysEqual.test.ts",
  "clamp.test.ts",
  "createLogOnce.test.ts",
  "empty.test.ts",
  "formatErrorMessage.test.ts",
  "formatNumber.test.ts",
  "getDefaultFormSubmitter.test.ts",
  "getReactElementRef.test.tsx",
  "mergeCleanups.test.ts",
  "shadowDom.test.ts",
  "store/Store.test.ts",
  "store/StoreInspector.test.tsx",
  "store/createSelector.test.ts",
  "store/createSelectorMemoized.test.ts",
  "stringifyLocale.test.ts",
  "useIdleCallback.test.tsx",
  "useIdleCallback.fallback.test.ts",
  "useId.test.tsx",
  "useId.react17.test.tsx",
  "hydration.test.tsx",
  "useAnimationFrame.test.ts",
  "usePreviousValue.test.tsx",
  "useMergedRefs.test.tsx",
  "useControlled.test.tsx",
  "store/ReactStore.test.tsx",
  "visuallyHidden.test.tsx",
];

const open = {};

const visuallyHiddenEvidence = {
  platform: "android-fabric-api-36",
  receipt: "../device/visually-hidden/android-metrics.md",
};
const visuallyHiddenRows = {};
const directions = ["ltr", "rtl"];
for (const name of ["visuallyHidden", "visuallyHiddenInputPinned"]) {
  const suite = `visuallyHidden › ${name}`;
  for (const scroller of directions) {
    for (const content of directions) {
      visuallyHiddenRows[
        `${suite} › does not overflow a ${scroller} scroller with ${content} content`
      ] = { platformEvidence: visuallyHiddenEvidence };
    }
  }
  visuallyHiddenRows[`${suite} › does not scroll the page when focused`] = {
    partial:
      "On installed Android the one-point editor takes native focus and the default ScrollView scrolls to the top. The zero-size editor keeps the offset but receives no Android focus. iOS preserves the offset with both editors focused.",
    platformEvidence: visuallyHiddenEvidence,
  };
}

const fabricHydration =
  "Checks the server ID and a fresh native mount. Same-tree Fabric hydration remains open.";

const exceptions = {
  "shadowDom.test.ts": {
    "shadow DOM utilities › closest › finds an ancestor across nested shadow roots from a non-Element node":
      {
        partial:
          "Finds the nearest of two matching button hosts from a Fabric text node through nested native hosts. Crossing two ShadowRoots requires a browser.",
      },
    "shadow DOM utilities › closest › follows the composed tree through slots": {
      partial:
        "A projected Fabric child finds its mounted PortalHost ancestor, including after switching destinations. HTML slot assignment and ShadowRoot traversal require a browser.",
    },
    "shadow DOM utilities › closest › finds an interactive ancestor outside a composed event target shadow root":
      {
        partial:
          "A descendant's Fabric pointer-down reaches the listener once and closest finds its native button ancestor. ShadowRoot pointer retargeting remains browser coverage.",
      },
  },
  "useId.test.tsx": {
    "useId › returns the provided ID": { partial: fabricHydration },
    "useId › generates an ID if one isn't provided": { partial: fabricHydration },
  },
  "useId.react17.test.tsx": {
    "useId with the React 17 id fallback › matches the server markup on the first client render": {
      partial:
        "Checks absence of the server ID and the first native render, then observes the generated ID after mount. Same-tree Fabric hydration and execution on React 17 remain open.",
    },
  },
  "visuallyHidden.test.tsx": {
    ...visuallyHiddenRows,
    "visuallyHidden › places visuallyHidden just above the viewport": {
      platformEvidence: visuallyHiddenEvidence,
    },
  },
};

module.exports = { exceptions, open, replay };
