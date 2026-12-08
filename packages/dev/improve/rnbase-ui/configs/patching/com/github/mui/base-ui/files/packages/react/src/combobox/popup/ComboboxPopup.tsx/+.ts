import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, after, find, from, removeImports, method, kind } =
      createComboboxesEdits(root, file);
    removeImports("@base-ui/utils/shadowDom");
    after(
      from("react"),
      `
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { resolveRenderedId } from '../../internals/resolveRenderedId';
import { nativeComboboxContains } from '../utils/nativeCombobox.native';`,
    );
    after(
      from("react"),
      `
import { findNodeHandle, Platform, type TextInput } from 'react-native';
import { NativeComboboxTabContext, NativePopupViewFocusContext, nativeHardwareMenuTag } from '../../internals/NativeHardwareKeyScope.native';
import { NativeInitialFocusContext, firstNativeInitialFocus, type NativeFocusTarget } from '../../utils/popups/focus/NativeOverlayFocusContext.native';`,
    );
    after(
      find("const inputElement = store.useState('inputElement');"),
      `
  const blurFrame = useAnimationFrame();
  const focusPopupView = React.useContext(NativePopupViewFocusContext);
  // A blur still waiting to close the popup, and a press that turned out to be its cause.
  const pendingBlur = React.useRef(false);
  const pressTookFocus = React.useRef(false);
  const restorePressedFocus = () => {
    if (!pressTookFocus.current) return;
    pressTookFocus.current = false;
    blurFrame.request(() => {
      const popup = store.context.popupRef.current;
      if (popup && store.select('open')) focusPopupView?.(popup);
    });
  };
  useIsoLayoutEffect(() => () => {
    pendingBlur.current = false;
    blurFrame.cancel();
  }, [blurFrame, open]);`,
    );
    replace(
      "const popupId = elementProps.id ?? (inputInsidePopup ? getComboboxPopupId(rootId) : undefined);",
      "const popupId = resolveRenderedId(componentProps, inputInsidePopup ? getComboboxPopupId(rootId) : undefined);",
    );
    replace("store.context.popupRef.current?.id || popupId", "popupId || undefined");
    replace(
      "interactionType === 'touch' ? store.context.popupRef.current : inputElement",
      "interactionType === 'touch' ? store.context.popupRef.current : (inputElement ?? store.context.popupRef.current)",
    );
    after(
      find("const modal = store.useState('modal');"),
      `
  const popupElement = store.useState('popupElement');
  const registerTab = React.useContext(NativeComboboxTabContext);
  const [focusCandidates] = React.useState(() => new Set<NativeFocusTarget>());
  // An external editor keeps ordinary Tab unless the popup explicitly manages initial focus.
  store.useSyncedValue('nativePopupFocusManaged', initialFocus != null && initialFocus !== false);
  const tabTrigger = store.useState('triggerElement');
  useIsoLayoutEffect(() => {
    if (!registerTab || !open || modal || !inputElement) return;
    // A popup that holds its editor sits after its trigger in the Tab order.
    const inputTag = inputInsidePopup ? nativeHardwareMenuTag(tabTrigger)
      : findNodeHandle(inputElement as unknown as React.ComponentRef<typeof TextInput>);
    const popupTag = nativeHardwareMenuTag(popupElement);
    if (inputTag != null && popupTag != null) return registerTab({ inputTag, popupTag });
  }, [registerTab, open, modal, inputInsidePopup, inputElement, popupElement, tabTrigger]);`,
    );
    replace(
      "const resolvedInitialFocus = initialFocus === undefined ? computedDefaultInitialFocus : initialFocus;",
      `const resolvedInitialFocus = initialFocus === undefined ? computedDefaultInitialFocus
    : initialFocus === false || typeof initialFocus === 'object' ? initialFocus
    : (type: InteractionType) => {
        const target = typeof initialFocus === 'function' ? initialFocus(type) : initialFocus;
        if (target !== true) return target;
        const popup = store.context.popupRef.current;
        const first = firstNativeInitialFocus(focusCandidates, popup) as unknown as HTMLElement | null;
        return first ?? popup;
      };`,
    );
    edits.push(
      method("onFocus").replace(`...(open && inputInsidePopup && inputElement == null
          ? { tabIndex: undefined, focusable: true } : {}),
        onFocus(event) {
          pendingBlur.current = false;
          blurFrame.cancel();
          // A stock Android View focus request can land on an option inside the list.
          // Combobox navigation keeps keyboard focus on the editor in that case.
          if (Platform.OS === 'android' && openMethod !== 'touch' &&
            nativeComboboxContains(store.state.listElement, event.target as Element | null)) {
            store.context.inputRef.current?.focus();
          }
        },
        onTouchStart() {
          // Android's touch mode blurs the popup before delivering a press inside it.
          pressTookFocus.current = pendingBlur.current;
          pendingBlur.current = false;
          blurFrame.cancel();
        },
        // A browser leaves the popup focused after such a press. Android's View does not take it back.
        onTouchEnd: restorePressedFocus,
        onTouchCancel: restorePressedFocus,
        onBlur(event) {
          // A bubbling editor blur does not establish that the popup itself lost focus.
          if (event.target == null || event.target !== event.currentTarget ||
            !inputInsidePopup || !store.select('open')) {
            return;
          }
          const target = (event.relatedTarget ?? event.nativeEvent.relatedTarget) as Element | null;
          if (target && (target === store.state.triggerElement ||
            target === store.context.inputRef.current ||
            nativeComboboxContains(store.state.positionerElement, target))) {
            return;
          }
          const details = createChangeEventDetails(REASONS.focusOut, event.nativeEvent);
          const close = () => {
            pendingBlur.current = false;
            if (store.select('open')) store.setOpen(false, details);
          };
          if (target) {
            close();
          } else {
            // Fabric omits relatedTarget. A focus event inside the popup can cancel the exit.
            pendingBlur.current = true;
            blurFrame.request(close);
          }
        }`),
    );
    after(
      kind(
        "jsx_attribute",
        (node) => node.text() === "returnFocus={resolvedFinalFocus}",
        "popup return-focus prop",
      ),
      "\n      preserveFocusOnFocusOut={finalFocus == null}\n      hiddenFocusPopup={popupElement}\n      awaitNativeMount",
    );
    const manager = kind(
      "jsx_element",
      (node) => node.text().startsWith("<FloatingFocusManager"),
      "popup focus manager",
    );
    edits.push({
      startPos: manager.range().start.index,
      endPos: manager.range().start.index,
      insertedText: "<NativeInitialFocusContext.Provider value={focusCandidates}>\n",
    });
    edits.push({
      startPos: manager.range().end.index,
      endPos: manager.range().end.index,
      insertedText: "\n</NativeInitialFocusContext.Provider>",
    });
    return root.commitEdits(edits);
  },
});
