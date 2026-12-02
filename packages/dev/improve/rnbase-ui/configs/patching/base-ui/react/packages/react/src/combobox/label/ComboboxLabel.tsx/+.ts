import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createComboboxesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, find, after, from, pair } = createComboboxesEdits(root, file);
    after(
      from("react"),
      `
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { getNativeLabelText } from '../../internals/labelable-provider/NativeLabelContext.native';
import { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';`,
    );
    after(
      find("const defaultLabelId = getDefaultLabelId(rootId);"),
      `
  const label = getNativeLabelText(
    React.isValidElement<{ children?: React.ReactNode }>(render)
      ? render.props.children ?? elementProps.children
      : elementProps.children,
  );
  useIsoLayoutEffect(() => {
    store.set('nativeLabel', label);
    return () => {
      if (store.state.nativeLabel === label) {
        store.set('nativeLabel', undefined);
      }
    };
  }, [label, store]);`,
    );
    after(
      pair("fallbackControlId", "localControlId"),
      ",\n    focusControl: () => focusNativeOverlayTarget(triggerElement)",
    );
    return root.commitEdits(edits);
  },
});
