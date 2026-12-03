import { createMenusEdits } from "#menus";
import { definePatch } from "#patch";

export default definePatch({
  native(root, file) {
    const { edits, after, importFrom, replace } = createMenusEdits(root, file);
    after(
      importFrom("react"),
      `
import { focusNativeHardwareMenuTarget } from '../../internals/NativeHardwareKeyScope.native';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';`,
    );
    replace(
      "const { store } = useMenuRootContext();",
      "const { store, virtualFocus } = useMenuRootContext();",
    );
    replace(
      "[itemProps, elementProps, getItemProps]",
      `[itemProps, {
      onPointerDown(event: React.PointerEvent<HTMLElement>) {
        if (
          disabled ||
          virtualFocus ||
          !store.select('open') ||
          isNativeEventPrevented(event) ||
          event.nativeEvent.pointerType !== 'mouse' ||
          event.nativeEvent.button !== 0
        ) {
          return;
        }
        const target = event.currentTarget;
        if (!focusNativeHardwareMenuTarget(target)) {
          target.focus();
        }
      },
    }, elementProps, getItemProps]`,
    );
    return root.commitEdits(edits);
  },
});
