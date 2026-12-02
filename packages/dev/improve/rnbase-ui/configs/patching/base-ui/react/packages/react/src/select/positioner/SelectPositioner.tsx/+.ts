import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createSelectsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, from, removeImports, after, pair } = createSelectsEdits(root, file);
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
import { useNativeSelectCollection } from '../utils/nativeSelect.native';
import { useNativeSelectAlignment } from '../utils/useNativeSelectAlignment.native';`,
    );
    replace("const FIXED: React.CSSProperties = { position: 'fixed' };");
    replace("const selection = useSelectSelectionContext();");
    edits.push(
      from("../root/SelectRootContext").replace(
        "import { useSelectRootContext } from '../root/SelectRootContext';",
      ),
    );
    replace("useAnchoredPopupScrollLock($$$ARGS);");
    replace(
      "const alignItemWithTriggerActive = $EXPR;",
      "const alignItemWithTriggerActive = mounted && controlledAlignItemWithTrigger && openMethod === 'mouse';",
    );
    replace("disableAnchorTracking ?? alignItemWithTriggerActive", "disableAnchorTracking");
    replace(
      "const renderedSide = alignItemWithTriggerActive ? 'none' : positioning.side;",
      `const nativeAlignment = useNativeSelectAlignment(store, alignItemWithTriggerActive, positionerElement, triggerElement, positioning.positionerStyles);
  const renderedSide = nativeAlignment ? 'none' : positioning.side;`,
    );
    replace(
      "const positionerStyles = alignItemWithTriggerActive ? FIXED : positioning.positionerStyles;",
      "const positionerStyles = nativeAlignment ?? positioning.positionerStyles;",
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
    replace(
      "store.set('popupSide', positioning.side);",
      "store.set('popupSide', renderedSide === 'none' ? null : renderedSide);",
    );
    replace("[store, positioning.side]", "[store, renderedSide]");
    return root.commitEdits(edits);
  },
});
