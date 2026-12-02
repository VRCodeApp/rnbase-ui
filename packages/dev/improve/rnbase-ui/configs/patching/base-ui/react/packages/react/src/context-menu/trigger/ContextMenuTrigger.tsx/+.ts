import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, replace, importFrom, removeImports, after, effect, variable, prop } =
      createMenusEdits(root, file);
    removeImports(
      "@base-ui/utils/addEventListener",
      "@base-ui/utils/owner",
      "@base-ui/utils/useTimeout",
      "@base-ui/utils/shadowDom",
      "../../utils/popups/event",
      "../../internals/createBaseUIEventDetails",
      "../../internals/reasons",
      "../../menu/utils/findRootOwnerId",
    );
    after(
      importFrom("../../internals/useRenderElement"),
      "\nimport { useNativeContextMenuTrigger } from './useNativeContextMenuTrigger.native';\nimport type { PressableProps, View } from 'react-native';",
    );
    const triggerProps = kind(
      "generic_type",
      (node) => node.field("name").text() === "BaseUIComponentProps",
      "context menu trigger render props",
    );
    edits.push(
      triggerProps.replace(
        "BaseUIComponentProps<'div', ContextMenuTriggerState, React.ComponentPropsWithRef<typeof View> & Pick<PressableProps, 'onLongPress' | 'delayLongPress'>>",
      ),
    );
    replace("const LONG_PRESS_DELAY = 500;");
    const context = kind(
      "variable_declarator",
      (node) =>
        node.field("value")?.matches({ rule: { pattern: "useContextMenuRootContext(false)" } }) ??
        false,
      "context menu context",
    ).parent()!;
    edits.push(context.replace("const context = useContextMenuRootContext(false);"));
    const first = variable("triggerRef");
    const last = effect(
      "React.useEffect",
      "addEventListener(doc, 'contextmenu', handleDocumentContextMenu)",
    );
    edits.push({
      startPos: first.range().start.index,
      endPos: last.range().end.index,
      insertedText:
        "const { triggerRef, triggerProps } = useNativeContextMenuTrigger(store, context, disabled);",
    });
    const renderProps = prop(
      "props",
      "[{ onContextMenu: handleContextMenu, $$$HANDLERS }, $$$PROPS]",
    );
    edits.push(renderProps.replace("props: [triggerProps, elementProps]"));
    return root.commitEdits(edits);
  },
});
