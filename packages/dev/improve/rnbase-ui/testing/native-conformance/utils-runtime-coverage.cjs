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

const domServer =
  "Requires rendering HTML on the server. The native renderer mounts React Native hosts.";
const domHydration =
  "Requires hydrating server-rendered DOM markup. The identifier assertions run on a fresh native mount.";

const exceptions = {
  "hydration.test.tsx": {
    "hydration › useIsHydrated › does not report hydrated while rendering on the server": {
      open: domServer,
    },
    "hydration › useIsHydrating › reports hydrating while rendering on the server": {
      open: domServer,
    },
    "hydration › React 17 paths › never reports hydrated on the server": { open: domServer },
    "hydration › React 17 paths › reports hydrating while rendering on the server": {
      open: domServer,
    },
  },
  "useId.test.tsx": {
    "useId › returns the provided ID": { partial: domHydration },
    "useId › generates an ID if one isn't provided": { partial: domHydration },
    "useId › provides an ID on server in React 18": { open: domServer },
  },
  "useId.react17.test.tsx": {
    "useId with the React 17 id fallback › matches the server markup on the first client render": {
      partial:
        "Asserts the first native render has no fallback ID and the mounted host receives the fallback ID. Comparison with server HTML remains open.",
    },
    "useId with the React 17 id fallback › returns undefined on the server": { open: domServer },
  },
};

module.exports = { exceptions, open, replay };
