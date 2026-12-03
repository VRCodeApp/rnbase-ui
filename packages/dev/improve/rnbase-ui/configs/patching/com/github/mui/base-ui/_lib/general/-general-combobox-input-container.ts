import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, after, find, from, removeImports, method, property, replace } =
      createComboboxesEdits(root, file);
    if (/ComboboxChipsContext(?:\.native)?\.ts$/.test(file)) {
      after(
        property("chipsRef"),
        ";\n  queueRemovalFocus: (request: { index: number | undefined; previousCount: number }) => void",
      );
      return root.commitEdits(edits);
    }
    const isInputGroup = file.startsWith("combobox/input-group/");
    if (isInputGroup) {
      removeImports("@base-ui/utils/shadowDom");
      after(
        find("const store = useComboboxRootContext();"),
        "\n  const touchScrollLockProps = useNativeComboboxTouchScrollLock(store, 'group');",
      );
    }
    after(
      from("react"),
      `\nimport { nativeComboboxBoundaryProps${isInputGroup ? ", useNativeComboboxTouchScrollLock" : ""} } from '../utils/nativeCombobox.native';`,
    );
    const target = method("onMouseDown");
    if (file.startsWith("combobox/chips/")) {
      after(
        from("react"),
        "\nimport { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';",
      );
      after(
        find("const hasSelectionChips = store.useState('hasSelectionChips');"),
        "\n  const openMethodProps = store.useState('triggerProps', true);",
      );
      after(
        find("const chipsRef = React.useRef<Array<HTMLButtonElement | null>>([]);"),
        `
  const selectedValue = store.useState('selectedValue');
  const [removalFocus, queueRemovalFocus] = React.useState<Parameters<ComboboxChipsContext['queueRemovalFocus']>[0] | null>(null);

  // The child CompositeList publishes its new hosts during the commit. An ancestor
  // layout effect can also synchronize a new selection before this observer runs.
  React.useEffect(() => {
    if (!removalFocus || selectedValue !== store.state.selectedValue) {
      return;
    }
    queueRemovalFocus(null);
    if (!Array.isArray(selectedValue) || selectedValue.length >= removalFocus.previousCount) {
      return;
    }
    if (removalFocus.index === undefined) {
      store.context.inputRef.current?.focus();
    } else {
      focusNativeOverlayTarget(chipsRef.current[removalFocus.index]);
    }
  }, [removalFocus, selectedValue, store]);`,
      );
      replace(
        "React.useMemo(() => ({ chipsRef }), [])",
        "React.useMemo(() => ({ chipsRef, queueRemovalFocus }), [])",
      );
      after(target.parent()!, ",\n      openMethodProps");
    }
    edits.push(
      target.replace(`...nativeComboboxBoundaryProps(store),
        ${isInputGroup ? "...touchScrollLockProps," : ""}
        onClick(event) {
          handleInputPress(event, store, store.state.disabled);
        }`),
    );
    return root.commitEdits(edits);
  },
});
