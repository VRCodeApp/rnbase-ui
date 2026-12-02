import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, importFrom, after, prop } = createMenusEdits(root, file);
    after(
      importFrom("../../internals/resolvePopupLabel"),
      "\nimport { useNativeMenuListKeyDown } from '../utils/nativeMenuHardware.native';",
    );
    after(
      importFrom("../../internals/resolvePopupLabel"),
      "\nimport { resolveRenderedId } from '../../internals/resolveRenderedId';\nimport { useStableCallback } from '@base-ui/utils/useStableCallback';\nimport { nativeListHost, useNativeListViewport } from '../../utils/popups/viewport/nativeListViewport.native';",
    );
    after(
      find("const { store, orientation } = useMenuRootContext();"),
      "\n  const viewport = useNativeListViewport(store, true);",
    );
    const render = find("useRenderElement('div', componentProps, $OPTIONS)");
    const menuListReturn = render.parent()!;
    after(
      menuListReturn,
      "\n  useNativeMenuListKeyDown(store, (element.props as React.HTMLAttributes<HTMLElement>).onKeyDown);\n  return element;",
    );
    edits.push({
      startPos: menuListReturn.range().start.index,
      endPos: render.range().start.index,
      insertedText: "const element = ",
    });
    const tag = requireNode(render.field("arguments"), "arguments")
      .children()
      .find((node) => node.is("string"))!;
    edits.push(tag.replace("nativeListHost(style)"));
    replace("[forwardedRef, setListElement]", "[forwardedRef, setListElement, viewport.ref]");
    const props = prop("props", "[$$$ARGS]");
    after(props.field("value").children()[0], "viewport.props, ");
    replace("const activeTriggerElement = store.useState('activeTriggerElement');");
    replace(
      "const activeTriggerId = store.useState('activeTriggerId');",
      "const activeTriggerId = store.useState('activeTriggerLabelId');",
    );
    replace(
      "resolvePopupLabel(componentProps, activeTriggerElement, activeTriggerId)",
      "resolvePopupLabel(componentProps, null, activeTriggerId)",
    );
    replace("const setListElement = store.useStateSetter('listElement');");
    replace(
      "const id = useBaseUiId(idProp);",
      `const id = resolveRenderedId(componentProps, useBaseUiId(idProp));
  const setListElement = useStableCallback((node: HTMLElement | null) => {
    store.update({ listElement: node, listNativeId: node ? id : undefined });
  });`,
    );
    replace("store.notifyAll();", "store.set('listNativeId', id);");
    return root.commitEdits(edits);
  },
});
