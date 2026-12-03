import { definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const { after, edits, find, replace } = createSelectsEdits(root, file);
    replace("const triggerElement = store.useState('triggerElement');");
    after(
      find("const toggledItemRef = React.useRef<{ value: unknown } | null>(null);"),
      "\n  const restoreSelectionOnReopen = React.useRef(false);",
    );
    after(
      find("setValue(nextValue);"),
      `
      if (eventDetails.reason === REASONS.popupClose) {
        restoreSelectionOnReopen.current = store.state.open;
      }`,
    );
    replace(
      "store.useSyncedValue('navigateFromSelected', value === '' && !queryChanged);",
      `store.useSyncedValue('navigateFromSelected', value === '' && (!mounted || !queryChanged));

  useIsoLayoutEffect(() => {
    if (!open || query !== '' || !restoreSelectionOnReopen.current) return;
    restoreSelectionOnReopen.current = false;
    // An interrupted close can reopen before the selected row is registered again.
    queueMicrotask(() => {
      if (!store.state.open || !store.state.navigateFromSelected || store.state.activeIndex !== null) return;
      const index = store.state.selectedIndex;
      if (index !== null) store.set('activeIndex', index);
    });
  }, [open, query, store]);`,
    );
    replace(
      "const triggerId = triggerElement ? triggerElement.id || null : id;",
      "const triggerId = store.useState('triggerId') ?? id;",
    );
    return root.commitEdits(edits);
  },
});
