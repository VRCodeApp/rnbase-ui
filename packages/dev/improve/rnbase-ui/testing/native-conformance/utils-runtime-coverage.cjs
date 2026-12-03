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
];

const open = {
  "visuallyHidden.test.tsx":
    "Requires CSS scrollWidth/clientWidth, page scrollY after HTML input focus, or getBoundingClientRect at the viewport edge.",
};

const fabricHydration =
  "Checks the server ID and a fresh native mount. Same-tree Fabric hydration remains open.";
const legacyServer =
  "Runs the original fallback branch with React 17 capabilities simulated on React 19. Execution on React 17 remains open.";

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
        open: "Requires nested ShadowRoots, a DOM text node and selector matching.",
      },
    "shadow DOM utilities › closest › follows the composed tree through slots": {
      open: "Requires a slotted DOM element and ShadowRoot ancestry.",
    },
    "shadow DOM utilities › closest › returns null for a detached node instead of falling back to the document element":
      {
        open: "Requires a detached Element and a CSS selector matching the document root.",
      },
    "shadow DOM utilities › closest › preserves native selector validation": {
      open: "Requires a browser Element that validates CSS selectors.",
    },
    "shadow DOM utilities › closest › finds an interactive ancestor outside a composed event target shadow root":
      {
        open: "Requires pointer dispatch across a ShadowRoot and selector matching on its outer host.",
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
  "hydration.test.tsx": {
    "hydration › React 17 paths › never reports hydrated on the server": { partial: legacyServer },
    "hydration › React 17 paths › reports hydrating while rendering on the server": {
      partial: legacyServer,
    },
  },
  "useId.test.tsx": {
    "useId › returns the provided ID": { partial: fabricHydration },
    "useId › generates an ID if one isn't provided": { partial: fabricHydration },
    "useId › provides an ID on server in React 18": {
      partial:
        "Checks the unmocked useId branch under the React 19 server dispatcher. Execution on React 18 remains open.",
    },
  },
  "useId.react17.test.tsx": {
    "useId with the React 17 id fallback › matches the server markup on the first client render": {
      partial:
        "Checks absence of the server ID and the first native render, then observes the generated ID after mount. Same-tree Fabric hydration and execution on React 17 remain open.",
    },
    "useId with the React 17 id fallback › returns undefined on the server": {
      partial: legacyServer,
    },
  },
};

module.exports = { exceptions, open, replay };
