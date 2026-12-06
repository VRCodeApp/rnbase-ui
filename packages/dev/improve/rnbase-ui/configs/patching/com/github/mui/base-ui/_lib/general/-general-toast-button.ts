import { requireNode } from "#patch";
import { definePatch } from "#patch";

import { createCollectionsEdits } from "#collections";
export default definePatch({
  native: (root, file) => {
    const { edits, one, importFrom } = createCollectionsEdits(root, file);
    const anchor = importFrom("../../internals/useRenderElement");
    edits.push(
      anchor.replace(
        `${anchor.text()}\nimport { useNativeHostFocusRef } from '../../internals/NativeHardwareKeyScope.native';\nimport { markToastControlEvent } from '../utils/ToastNativeParts.native';`,
      ),
    );
    const ref = one("[forwardedRef, buttonRef]");
    const button = one(
      "const { getButtonProps, buttonRef } = useButton({ disabled, native: nativeButton });",
    );
    edits.push(
      ref.replace("[hostFocusRef, forwardedRef, buttonRef]"),
      button.replace(
        `const inactive = disabled || toast.limited || toast.transitionStatus === 'ending';
         const hostFocusRef = useNativeHostFocusRef(nativeButton && !render && !inactive && !componentProps.hidden);
         const { getButtonProps, buttonRef } = useButton({ disabled: inactive, native: nativeButton });`,
      ),
    );
    if (file.includes("/action/")) {
      const props = one(
        "[elementProps, toast.actionProps, getButtonProps, { children: computedChildren }]",
      );
      edits.push(
        props.replace(
          `[{ onTouchStart: markToastControlEvent, onPointerDown: markToastControlEvent }, ...${props.text()}]`,
        ),
      );
    } else {
      const hidden = one("!expanded && !hasFocus").parent();
      edits.push(
        requireNode(hidden, "hidden").replace(
          "onTouchStart: markToastControlEvent, onPointerDown: markToastControlEvent",
        ),
      );
    }
    return root.commitEdits(edits);
  },
});
