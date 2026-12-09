import { definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const { kind, edits, replace, from, removeImports, after, pair } = createSelectsEdits(
      root,
      file,
    );
    removeImports(
      "@base-ui/utils/inertValue",
      "../popup/utils",
      "../../internals/createBaseUIEventDetails",
      "../../internals/reasons",
      "../../internals/itemEquality",
      "../../utils/popups/useAnchoredPopupScrollLock",
    );
    after(
      from("react"),
      `
import { mergeProps } from '../../merge-props';
import { NativePopupAvailableSizeContext } from '../../utils/popups/positioning/NativePopupAvailableSize.native';
import { useNativeSelectCollection } from '../utils/nativeSelect.native';
import { NativeSelectPopupOriginContext, useNativeSelectAlignment } from '../utils/useNativeSelectAlignment.native';`,
    );
    replace("const FIXED: React.CSSProperties = { position: 'fixed' };");
    replace("const selection = useSelectSelectionContext();");
    edits.push(
      from("../root/SelectRootContext").replace(
        "import { useSelectRootContext } from '../root/SelectRootContext';",
      ),
    );
    replace("useAnchoredPopupScrollLock($$$ARGS);");
    replace("React.useImperativeHandle(store.context.alignItemWithTriggerActiveRef, $CREATE);");
    replace("disableAnchorTracking ?? alignItemWithTriggerActive", "disableAnchorTracking");
    replace(
      "const renderedSide = alignItemWithTriggerActive ? 'none' : positioning.side;",
      `const nativeAlignment = useNativeSelectAlignment(store, alignItemWithTriggerActive, positionerElement, triggerElement, positioning.positionerStyles, setControlledAlignItemWithTrigger);
  React.useImperativeHandle(store.context.alignItemWithTriggerActiveRef, () => nativeAlignment !== null);
  const renderedSide = nativeAlignment ? 'none' : positioning.side;`,
    );
    replace(
      "const positionerStyles = alignItemWithTriggerActive ? FIXED : positioning.positionerStyles;",
      "const positionerStyles = nativeAlignment?.positionerStyles ?? positioning.positionerStyles;",
    );
    edits.push(
      pair("props", "elementProps").replace(
        "props: mergeProps({ onLayout: positioning.onLayout, collapsable: false, pointerEvents: open ? 'box-none' : 'none' }, elementProps)",
      ),
    );
    replace("const prevMapSizeRef = React.useRef(0);");
    replace(
      "const onMapChange = useStableCallback($CB);",
      "const onMapChange = useNativeSelectCollection();",
    );
    removeImports("@base-ui/utils/useStableCallback");
    replace(
      "<InternalBackdrop inert={inertValue(!open)} cutout={triggerElement} />",
      "<InternalBackdrop inert={!open} cutout={triggerElement} />",
    );
    const content = kind(
      "jsx_expression",
      (node) => node.text() === "{element}",
      "positioned element",
    );
    edits.push(
      content.replace(
        "<NativeSelectPopupOriginContext.Provider value={nativeAlignment?.popupOrigin}><NativePopupAvailableSizeContext.Provider value={nativeAlignment ? undefined : positioning.availableSize}>{element}</NativePopupAvailableSizeContext.Provider></NativeSelectPopupOriginContext.Provider>",
      ),
    );
    return root.commitEdits(edits);
  },
});
