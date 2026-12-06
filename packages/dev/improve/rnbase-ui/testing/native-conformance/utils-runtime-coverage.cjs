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

const visuallyHiddenReceipts =
  "See android-focus-scope/visually-hidden-window.md for mounted Android and ../device/visually-hidden/README.md for iPhone measurements.";
const visuallyHiddenRows = {};
const directions = ["ltr", "rtl"];
for (const name of ["visuallyHidden", "visuallyHiddenInputPinned"]) {
  const suite = `visuallyHidden › ${name}`;
  for (const scroller of directions) {
    for (const content of directions) {
      visuallyHiddenRows[
        `${suite} › does not overflow a ${scroller} scroller with ${content} content`
      ] = {
        partial: `Yoga and the stock API 35 horizontal scroller confirm 100-point viewport and content widths and a zero end offset for this pair of directions. The literal browser scrollWidth and clientWidth metrics remain CSS assertions. ${visuallyHiddenReceipts}`,
      };
    }
  }
  visuallyHiddenRows[`${suite} › does not scroll the page when focused`] = {
    partial: `Programmatic editor focus moves the default stock API 35 ScrollView from 1500 to 0. With scrollsChildToFocus disabled, the same focus keeps 1500. The original default no-scroll result and window.scrollY metric remain distinct. ${visuallyHiddenReceipts}`,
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
      partial: `Yoga and the mounted stock API 35 View measure a window-edge box at [0, -1, 1, 1] and a nested absolute box that takes no space in sibling layout. The original CSS fixed containing block and getBoundingClientRect metric remain browser assertions. ${visuallyHiddenReceipts}`,
    },
  },
};

module.exports = { exceptions, open, replay };
