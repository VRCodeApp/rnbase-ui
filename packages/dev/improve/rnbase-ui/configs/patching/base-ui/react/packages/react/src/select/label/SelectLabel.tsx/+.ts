import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createSelectsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, from, removeImports, after } = createSelectsEdits(root, file);
    removeImports("../../internals/labelable-provider/useLabel");
    after(
      from("react"),
      `
import { getNativeLabelText } from '../../internals/labelable-provider/NativeLabelContext.native';
import { useRegisteredLabelId } from '../../utils/useRegisteredLabelId';`,
    );
    replace(
      "const labelProps = useLabel($PROPS);",
      `
  const id = useRegisteredLabelId({ id: defaultLabelId, render }, setLabelId);
  const rendered = React.isValidElement<{ children?: React.ReactNode }>(render) ? render.props.children : undefined;
  const label = getNativeLabelText(rendered ?? elementProps.children);
  React.useLayoutEffect(() => {
    store.set('nativeLabel', label);
    return () => { if (store.state.nativeLabel === label) store.set('nativeLabel', undefined); };
  }, [store, label]);
  const labelProps = {
    id,
    onClick() { focusNativeOverlayTarget(triggerElement); },
  };`,
    );
    after(
      from("react"),
      "\nimport { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';",
    );
    return root.commitEdits(edits);
  },
});
