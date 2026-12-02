import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one, find, replace, importFrom, removeImports, after, method } =
      createMenusEdits(root, file);
    after(
      importFrom("@base-ui/utils/owner"),
      "\nimport { TextInput } from 'react-native';\nimport { getNativeFocusTarget } from '../../utils/popups/focus/NativeOverlayFocusContext.native';",
    );
    removeImports("@base-ui/utils/owner", "../../utils/popups/element");
    replace(
      "activeElement(ownerDocument(event.currentTarget))",
      "TextInput.State.currentlyFocusedInput() as unknown as HTMLElement | null",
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
