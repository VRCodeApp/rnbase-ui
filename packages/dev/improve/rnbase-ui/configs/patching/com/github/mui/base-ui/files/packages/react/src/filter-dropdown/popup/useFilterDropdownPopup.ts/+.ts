import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, one, find, replace, importFrom, removeImports, after, method, prop } =
      createMenusEdits(root, file);
    after(
      importFrom("@base-ui/utils/owner"),
      "\nimport { TextInput } from 'react-native';\nimport { getNativeFocusTarget, NativeOverlayFocusContext } from '../../utils/popups/focus/NativeOverlayFocusContext.native';",
    );
    removeImports("@base-ui/utils/owner", "../../utils/popups/element");
    after(
      find("const { focusOwnerRef } = context;"),
      "\n  const focusScope = React.useContext(NativeOverlayFocusContext);",
    );
    after(
      importFrom("../../utils/popups/interactions/useListNavigation"),
      "\nconst nativePointerPopups = new WeakMap<object, EventTarget>();",
    );
    replace(
      "event.pointerType || 'mouse'",
      "event.nativeEvent.pointerType || event.pointerType || 'mouse'",
    );
    after(
      find("function trackPointerType($$$ARGS) { $$$BODY }"),
      `
  function followNativePointer(event: React.PointerEvent<HTMLDivElement>, entering: boolean) {
    trackPointerType(event);
    if (pointerTypeRef.current !== "mouse" || event.nativeEvent.composedPath) return;
    // The innermost filter receives the bubbling Fabric event first, including across portals.
    if (nativePointerPopups.has(event.nativeEvent)) return;
    nativePointerPopups.set(event.nativeEvent, event.currentTarget);
    const target = getNativeFocusTarget(event.target);
    if (target && target !== event.currentTarget && event.currentTarget.contains?.(target as unknown as Node) === false) return;
    restoreInputFocus(event, entering);
  }`,
    );
    for (const [handler, entering] of [
      ["onPointerOver", true],
      ["onPointerMove", false],
    ] as const) {
      edits.push(
        prop(handler, "trackPointerType").replace(
          `${handler}(event) { followNativePointer(event, ${entering}); }`,
        ),
      );
    }
    replace(
      "activeElement(ownerDocument(event.currentTarget))",
      `(getNativeFocusTarget(focusScope?.current.focused) ??
      TextInput.State.currentlyFocusedInput()) as unknown as HTMLElement | null`,
    );
    for (const args of [
      "event.currentTarget, activeEl",
      "submenuTrigger, event.relatedTarget",
      "event.currentTarget, target",
    ]) {
      const [parent, child] = args.split(", ");
      replace(`contains(${args})`, `${parent}?.contains?.(${child})`);
    }
    const composedPath = find("event.nativeEvent.composedPath()");
    edits.push(composedPath.replace("event.nativeEvent.composedPath?.()"));
    replace(
      "nearestPopup !== event.currentTarget",
      "(nearestPopup ?? nativePointerPopups.get(event.nativeEvent)) !== event.currentTarget",
    );
    const focus = method("onFocus", "isHTMLElement(target)");
    edits.push(
      one(
        focus.findAll({ rule: { pattern: "getTarget(event.nativeEvent)" } }),
        "filter popup focus target",
      ).replace(
        "(getNativeFocusTarget(event.target) ?? getNativeFocusTarget(TextInput.State.currentlyFocusedInput())) as unknown as HTMLElement | null",
      ),
    );
    replace("isHTMLElement(target)", "target !== null");
    const keyDown = method("onKeyDown", "isTypeableElement(target)");
    const keyTarget = one(
      keyDown.findAll({ rule: { pattern: "getTarget(event.nativeEvent)" } }),
      "filter popup key target",
    );
    edits.push(keyTarget.replace("event.target ?? getTarget(event.nativeEvent)"));
    replace(
      "isTypeableElement(target)",
      "target != null && target === (TextInput.State.currentlyFocusedInput() as unknown)",
    );
    return root.commitEdits(edits);
  },
});
