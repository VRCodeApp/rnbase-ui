import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, after, from, property } = createComboboxesEdits(root, file);
    after(
      from("react"),
      `
import { useNativeComboboxPortalBridge } from './useNativeComboboxPortalBridge.native';
import type { NativePortalContainer, PortalContextBridge } from '../../utils/popups/portal/NativePortalHost.native';`,
    );
    after(
      find("const mounted = store.useState('mounted');"),
      `
  const modal = store.useState('modal');
  const inputInsidePopup = store.useState('inputInsidePopup');
  const managePopupFocus = store.useState('nativePopupFocusManaged');
  const bridge = useNativeComboboxPortalBridge(keepMounted);`,
    );
    replace(
      "<FloatingPortal ref={forwardedRef} {...portalProps} />",
      `<FloatingPortal
        ref={forwardedRef}
        {...portalProps}
        store={store.interactions}
        hidden={!mounted}
        modal={modal && inputInsidePopup}
        dialogKeyboardMode={modal && (inputInsidePopup || managePopupFocus) ? 'trap' : undefined}
        bridge={bridge}
      />`,
    );
    const container = property("container");
    edits.push(
      container.replace(
        "container?: NativePortalContainer | undefined;\n  contextBridge?: PortalContextBridge | undefined",
      ),
    );
    const comment = container.prev();
    if (comment?.is("comment")) {
      edits.push(
        comment.replace("/** The mounted PortalHost destination. Defaults to the nearest host. */"),
      );
    }
    return root.commitEdits(edits);
  },
});
