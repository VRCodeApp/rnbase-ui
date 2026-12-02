import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, importFrom, after, method } = createMenusEdits(root, file);
    after(
      importFrom("../root/MenuRootContext"),
      "\nimport { normalizeMenuKeyEvent } from '../item/useNativeMenuItemProps.native';",
    );
    after(
      importFrom("../root/MenuRootContext"),
      "\nimport { useNativeOverlayFocusOwner } from '../../utils/popups/focus/NativeOverlayFocusContext.native';",
    );
    after(
      find("const open = store.useState('open');"),
      "\n  useNativeOverlayFocusOwner(store, open);",
    );
    replace("const activeTriggerElement = store.useState('activeTriggerElement');");
    replace(
      "const activeTriggerId = store.useState('activeTriggerId');",
      "const activeTriggerId = store.useState('activeTriggerLabelId');",
    );
    replace("useFilterTriggerProps(value !== '')", "useFilterTriggerProps(value)");
    replace("useMenuFilterKeyDown(hasValue)", "useMenuFilterKeyDown(value)");
    const triggerProps = kind(
      "function_declaration",
      (node) => node.field("name").text() === "useFilterTriggerProps",
      "filter trigger handler",
    );
    edits.push(triggerProps.field("parameters").replace("(value: string)"));
    replace(
      "const triggerId = activeTriggerElement ? activeTriggerElement.id || null : activeTriggerId;",
      "const triggerId = activeTriggerId;",
    );
    const keyDown = method("onKeyDown", "const focusOwner = $VALUE;");
    after(
      keyDown
        .field("body")
        .children()
        .find((node) => node.is("{"))!,
      "\n        event = normalizeMenuKeyEvent(event);",
    );
    return root.commitEdits(edits);
  },
});
