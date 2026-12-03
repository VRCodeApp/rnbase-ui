const replay = [
  "addEventListener.test.ts",
  "areArraysEqual.test.ts",
  "clamp.test.ts",
  "createLogOnce.test.ts",
  "empty.test.ts",
  "formatErrorMessage.test.ts",
  "formatNumber.test.ts",
  "getReactElementRef.test.tsx",
  "mergeCleanups.test.ts",
  "store/Store.test.ts",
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
  "getDefaultFormSubmitter.test.ts":
    "Requires DOM form ownership, form.elements ordering and HTML submit controls.",
  "shadowDom.test.ts":
    "Requires DOM ancestry, composed event paths, selector validation and ShadowRoot slotting.",
  "store/StoreInspector.test.tsx":
    "The installed native StoreInspector is a null component. The circular-reference label is rendered by the web inspector.",
  "visuallyHidden.test.tsx":
    "Requires CSS scrollWidth/clientWidth, page scrollY after HTML input focus, or getBoundingClientRect at the viewport edge.",
};

const fabricHydration =
  "Checks the server ID and a fresh native mount. Same-tree Fabric hydration remains open.";
const legacyServer =
  "Runs the original fallback branch with React 17 capabilities simulated on React 19. Execution on React 17 remains open.";

const exceptions = {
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
