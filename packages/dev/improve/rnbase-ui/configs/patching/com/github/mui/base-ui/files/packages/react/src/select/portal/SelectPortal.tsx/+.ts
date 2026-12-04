import { requireNode, definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, from, after, property } = createSelectsEdits(root, file);
    after(
      from("react"),
      `
import { useNativeSelectPortalKeyboard } from '../utils/nativeSelect.native';
import { useNativeSelectPortalBridge } from './useNativeSelectPortalBridge.native';
import type { NativePortalContainer, PortalContextBridge } from '../../utils/popups/portal/NativePortalHost.native';`,
    );
    after(
      find("const forceMount = store.useState('forceMounted');"),
      `
  const modal = store.useState('modal');
  const bridge = useNativeSelectPortalBridge();
  const hardwareMenu = useNativeSelectPortalKeyboard(store);
  const { keepMounted, ...props } = portalProps;`,
    );
    replace(
      "const shouldRender = mounted || forceMount;",
      "const shouldRender = mounted || forceMount || keepMounted;",
    );
    replace(
      "<FloatingPortal ref={forwardedRef} {...portalProps} />",
      "<FloatingPortal ref={forwardedRef} {...props} store={store} hidden={!mounted} modal={modal && mounted} bridge={bridge} hardwareMenu={hardwareMenu} />",
    );
    edits.push(
      requireNode(property("container").field("type"), "type").replace(
        ": NativePortalContainer | undefined",
      ),
    );
    after(
      property("container"),
      ";\n  keepMounted?: boolean | undefined;\n  contextBridge?: PortalContextBridge | undefined",
    );
    return root.commitEdits(edits);
  },
});
