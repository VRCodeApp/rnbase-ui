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

const visuallyHiddenDevice = "See ../device/visually-hidden/README.md for iPhone measurements.";
const visuallyHiddenRows = {};
const directions = ["ltr", "rtl"];
for (const name of ["visuallyHidden", "visuallyHiddenInputPinned"]) {
  const suite = `visuallyHidden › ${name}`;
  for (const scroller of directions) {
    for (const content of directions) {
      visuallyHiddenRows[
        `${suite} › does not overflow a ${scroller} scroller with ${content} content`
      ] = {
        partial: `Checks native host styles for this pair of layout directions. The original browser scrollWidth and clientWidth assertions require CSS layout. ${visuallyHiddenDevice}`,
      };
    }
  }
  visuallyHiddenRows[`${suite} › does not scroll the page when focused`] = {
    partial: `Checks programmatic focus and blur in React Native TextInput state with the hidden style applied. The original window.scrollY assertion requires browser page scrolling. ${visuallyHiddenDevice}`,
  };
}

const fabricHydration =
  "Checks the server ID and a fresh native mount. Same-tree Fabric hydration remains open.";

const exceptions = {
  "getDefaultFormSubmitter.test.ts": {
    "getDefaultFormSubmitter › supports buttons with the default submit type": {
      open: "Asserts the implicit submit type of a bare HTML button. A native Button registers only when its type is explicitly submit.",
    },
    "getDefaultFormSubmitter › supports input submitters from form.elements and ignores non-submit controls":
      {
        open: "Asserts an HTML input[type=submit] alongside an HTML reset input. React Native TextInput has neither submit nor reset button semantics.",
      },
  },
  "shadowDom.test.ts": {
    "shadow DOM utilities › closest › finds an ancestor across nested shadow roots from a non-Element node":
      {
        open: "Fabric text-node ancestry is available. The positive button selector across nested ShadowRoots requires a browser.",
      },
    "shadow DOM utilities › closest › follows the composed tree through slots": {
      open: "The slot-assigned ancestry and positive data-testid selector require browser slot and ShadowRoot APIs.",
    },
    "shadow DOM utilities › closest › returns null for a detached node instead of falling back to the document element":
      {
        open: "The detached Fabric host terminates safely. The matching .match document-root control requires browser class and selector APIs.",
      },
    "shadow DOM utilities › closest › preserves native selector validation": {
      open: "The invalid [ selector exception requires Element.matches with a browser selector parser.",
    },
    "shadow DOM utilities › closest › finds an interactive ancestor outside a composed event target shadow root":
      {
        open: "The native event composed path has separate coverage. Pointer retargeting across a ShadowRoot and a positive outer button match require a browser.",
      },
    "shadow DOM utilities › getTarget › returns the composed-path target while the event is being dispatched":
      {
        partial:
          "Uses React Native's event dispatcher with a supplied parent relationship. Browser element dispatch remains open.",
      },
    "shadow DOM utilities › getTarget › falls back to `target` once dispatch has completed": {
      partial:
        "Uses React Native's event dispatcher and its cleared composed path. Browser element dispatch remains open.",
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
      partial: `Checks absolute positioning, a top of -1 and height of 1 on a native Text host. The original viewport-relative getBoundingClientRect assertion requires browser geometry. ${visuallyHiddenDevice}`,
    },
  },
};

module.exports = { exceptions, open, replay };
