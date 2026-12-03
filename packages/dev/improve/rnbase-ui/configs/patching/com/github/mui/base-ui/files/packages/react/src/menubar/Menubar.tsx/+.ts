import { createMenusEdits } from "#menus";
import { definePatch } from "#patch";

export default definePatch({
  native(root, file) {
    const { edits, replace, importFrom, after } = createMenusEdits(root, file);
    after(
      importFrom("./MenubarContext"),
      `
import { MenuStore } from '../menu/store/MenuStore';
import type { PopupInteractionStore } from '../utils/popups/types';
import { useNativeCutoutTouchScrollLock } from '../utils/popups/portal/NativePortalHost.native';`,
    );
    replace(
      "const allowMouseUpTriggerRef = React.useRef(false);",
      `const allowMouseUpTriggerRef = React.useRef(false);
  // Any part of the bar can be touched through its open menu's backdrop cutout.
  const positionerFor = React.useCallback((active: PopupInteractionStore) => {
    if (!(active instanceof MenuStore) || active.select('openMethod') !== 'touch') return null;
    const parent = active.select('parent');
    if (parent.type !== 'menubar' || parent.context.contentElement !== contentElement) return null;
    return active.select('positionerElement');
  }, [contentElement]);
  const touchScrollLockProps = useNativeCutoutTouchScrollLock(modal && hasSubmenuOpen, contentElement, positionerFor);`,
    );
    replace(
      "[{ role: 'menubar', id, 'aria-orientation': orientation }, elementProps]",
      "[{ role: 'menubar', id, 'aria-orientation': orientation }, elementProps, touchScrollLockProps]",
    );
    return root.commitEdits(edits);
  },
});
