import { requireNode } from "#patch";
import { definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, findOne, one, findKind, importFrom, addAfter } = createOverlaysEdits(root, file);
    const portal: { hook?: string; modal?: string; accessibility?: string } = file.startsWith(
      "dialog/",
    )
      ? { modal: "modal === true" }
      : file.startsWith("popover/")
        ? {
            modal: "modal === true && openReason !== 'trigger-hover'",
            hook: "const modal = store.useState('modal'); const openReason = store.useState('openChangeReason'); const focusManagerModal = useStore(store, (state) => state.focusManagerModal);",
            accessibility: "focusManagerModal && openReason !== 'trigger-hover'",
          }
        : {};
    if (portal.hook) {
      addAfter(one("const mounted = store.useState('mounted');"), "\n  " + portal.hook);
    }
    const opening = findOne(
      root
        .findAll({
          rule: { any: [{ kind: "jsx_opening_element" }, { kind: "jsx_self_closing_element" }] },
        })
        .filter((node) =>
          ["FloatingPortal", "FloatingPortalLite"].includes(node.field("name")?.text() ?? ""),
        ),
      "floating portal element",
    );
    addAfter(
      requireNode(opening.field("name"), "name"),
      " store={store} hidden={!mounted}" +
        (portal.modal ? " modal={" + portal.modal + "} trapFocus={modal === 'trap-focus'}" : "") +
        (file.startsWith("dialog/")
          ? " dialogKeyboardMode={modal === 'trap-focus' ? 'trap' : modal === true ? 'modal' : undefined}" +
            " accessibilityViewIsModal={open && modal !== false}"
          : "") +
        (portal.accessibility
          ? " hideUnderlayForAccessibility={" + portal.accessibility + "}"
          : ""),
    );

    addAfter(
      importFrom("react"),
      "\nimport type { NativePortalContainer, PortalContextBridge } from '../../utils/popups/portal/NativePortalHost.native';" +
        (portal.accessibility ? "\nimport { useStore } from '@base-ui/utils/store';" : ""),
    );
    const container = findKind(
      "property_signature",
      (node) => node.field("name")?.text() === "container",
      "portal container type",
    );
    edits.push(
      container.replace(
        "container?: NativePortalContainer | undefined;\n  contextBridge?: PortalContextBridge | undefined",
      ),
    );
    const docs = container.prev();
    if (docs?.is("comment")) {
      edits.push(
        docs.replace("/** The mounted PortalHost destination. Defaults to the nearest host. */"),
      );
    }
    return root.commitEdits(edits);
  },
});
