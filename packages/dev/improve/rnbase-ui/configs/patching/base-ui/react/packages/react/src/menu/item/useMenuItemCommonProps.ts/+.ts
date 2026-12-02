import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one, kind, replace, removeImports, removeProperty, method } = createMenusEdits(
      root,
      file,
    );
    removeImports(
      "@base-ui/utils/platform",
      "../../utils/dispatchClickWithModifiers",
      "../../context-menu/root/ContextMenuRootContext",
    );
    replace("const contextMenuContext = useContextMenuRootContext(true);");
    replace("const isContextMenu = contextMenuContext !== undefined;");
    const move = method("onMouseMove", "menuEvents.emit('nodeItemHover', $ITEM)");
    edits.push(move.field("name").replace("onPointerMove"));
    removeProperty(method("onMouseUp", "store.context.allowMouseUpTriggerRef.current"));
    replace("const tabIndex = !virtualFocus && highlightedWhileOpen ? 0 : -1;");
    const property = kind(
      "shorthand_property_identifier",
      (node) => node.text() === "tabIndex",
      "item tabIndex",
    );
    edits.push(property.replace("focusable: !virtualFocus"));
    replace("const highlightedWhileOpen = store.useState('highlightedWhileOpen', highlighted);");
    for (const dependency of [
      "tabIndex",
      "contextMenuContext",
      "isContextMenu",
      "itemRef",
      "itemMetadata.type",
    ]) {
      const matches = root
        .findAll({ rule: { pattern: dependency } })
        .filter((node) => node.parent()?.is("array"));
      removeProperty(one(matches, dependency));
    }
    removeProperty(
      one(
        root
          .findAll({ rule: { pattern: "store.context.allowMouseUpTriggerRef" } })
          .filter((node) => node.parent()?.is("array")),
        "mouseup dependency",
      ),
    );
    return root.commitEdits(edits);
  },
});
