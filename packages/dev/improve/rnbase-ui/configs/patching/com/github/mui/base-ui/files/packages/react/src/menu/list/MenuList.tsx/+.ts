import { requireNode, definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, importFrom, after, prop } = createMenusEdits(root, file);
    after(
      importFrom("../../internals/resolvePopupLabel"),
      "\nimport { useNativeMenuListKeyDown } from '../utils/nativeMenuHardware.native';\nimport { NativeHardwareViewTarget } from '../../internals/NativeHardwareKeyScope.native';",
    );
    after(
      importFrom("../../internals/resolvePopupLabel"),
      "\nimport { resolveRenderedId } from '../../internals/resolveRenderedId';\nimport { useStableCallback } from '@base-ui/utils/useStableCallback';\nimport { nativeListHost, useNativeListViewport } from '../../utils/popups/viewport/nativeListViewport.native';",
    );
    after(
      find("const { store, orientation } = useMenuRootContext();"),
      "\n  const viewport = useNativeListViewport(store, true);\n  const listRef = React.useRef<HTMLElement | null>(null);\n  const listHost = nativeListHost(style);",
    );
    const render = find("useRenderElement('div', componentProps, $OPTIONS)");
    const menuListReturn = render.parent()!;
    after(
      menuListReturn,
      `
  useNativeMenuListKeyDown(store, (element.props as React.HTMLAttributes<HTMLElement>).onKeyDown);
  if (listHost === 'rn-scroll-view') return element;
  return <NativeHardwareViewTarget targetRef={listRef} keys={[]} focusNonTabStop menuFocus>{element}</NativeHardwareViewTarget>;`,
    );
    edits.push({
      startPos: menuListReturn.range().start.index,
      endPos: render.range().start.index,
      insertedText: "const element = ",
    });
    const tag = requireNode(render.field("arguments"), "arguments")
      .children()
      .find((node) => node.is("string"))!;
    edits.push(tag.replace("listHost"));
    replace(
      "[forwardedRef, setListElement]",
      "[forwardedRef, setListElement, viewport.ref, listRef]",
    );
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
