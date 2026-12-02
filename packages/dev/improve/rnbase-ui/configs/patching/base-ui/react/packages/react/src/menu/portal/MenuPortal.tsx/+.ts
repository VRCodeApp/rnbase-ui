import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, importFrom, after, variable } = createMenusEdits(
      root,
      file,
    );
    after(
      importFrom("./MenuPortalContext"),
      `
import type { NativePortalContainer, PortalContextBridge } from '../../utils/popups/portal/NativePortalHost.native';
import { useDirection } from '../../internals/direction-context/DirectionContext';
import { useNativeMenuPortalHardware } from '../utils/nativeMenuHardware.native';
import { useNativeMenuPortalBridge } from './useNativeMenuPortalBridge.native';`,
    );
    replace(
      "const { store, parent } = useMenuRootContext();",
      "const { store, orientation, virtualFocus } = useMenuRootContext();",
    );
    after(
      find("const mounted = store.useState('mounted');"),
      `
  const modal = store.useState('modal');
  const parent = store.useState('parent');
  const disabled = store.useState('disabled');
  const direction = useDirection();
  const hardwareMenu = useNativeMenuPortalHardware(store, !disabled && !virtualFocus && (parent.type === undefined || parent.type === 'menu'), orientation, direction === 'rtl');
  const reason = store.useState('lastOpenChangeReason');
  const isModal = modal && parent.type === 'context-menu' && reason !== 'trigger-hover';
  const bridge = useNativeMenuPortalBridge(keepMounted);`,
    );
    edits.push(variable("portalOwnerRole").replace(""));
    replace(
      "<FloatingPortal ref={forwardedRef} {...portalProps} portalOwnerRole={portalOwnerRole} />",
      "<FloatingPortal ref={forwardedRef} {...portalProps} store={store} hidden={!mounted} modal={isModal} bridge={bridge} hardwareMenu={hardwareMenu} />",
    );
    const container = kind(
      "property_signature",
      (node) => node.field("name").text() === "container",
      "portal container",
    );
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
