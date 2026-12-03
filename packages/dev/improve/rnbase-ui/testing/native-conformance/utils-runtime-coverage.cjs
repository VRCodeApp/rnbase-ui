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
];

const open = {
  "getDefaultFormSubmitter.test.ts":
    "Requires a document, native HTML form ownership and submit controls.",
  "hydration.test.tsx":
    "Requires a native hook fixture and separate accounting for DOM hydration assertions.",
  "shadowDom.test.ts":
    "Requires DOM ancestry, composed event paths, selector validation and ShadowRoot slotting.",
  "store/ReactStore.test.tsx":
    "Requires a native React fixture that preserves synchronous commits, cleanup and diagnostics.",
  "store/StoreInspector.test.tsx": "Requires a native fixture for rendering the store inspector.",
  "useAnimationFrame.test.ts": "Requires a controlled animation frame scheduler fixture.",
  "useControlled.test.tsx": "Requires a native React fixture and development console assertions.",
  "useId.react17.test.tsx":
    "Requires the React 17 fallback fixture and separate accounting for server-rendered HTML.",
  "useId.test.tsx":
    "Requires a native React fixture for generated identifiers and duplicate detection.",
  "useIdleCallback.fallback.test.ts":
    "Requires isolated import with the idle scheduler unavailable.",
  "useIdleCallback.test.tsx":
    "Requires an idle scheduler fixture and a native React mount and unmount.",
  "useMergedRefs.test.tsx": "Requires native host ref attachment, replacement and cleanup.",
  "usePreviousValue.test.tsx":
    "Requires a native React fixture that preserves batching and commit order.",
  "visuallyHidden.test.tsx":
    "Requires browser scroll geometry, CSS layout and hidden HTML input focus.",
};

module.exports = { open, replay };
