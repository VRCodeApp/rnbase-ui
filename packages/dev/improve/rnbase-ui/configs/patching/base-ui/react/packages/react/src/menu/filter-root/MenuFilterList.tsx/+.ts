import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, importFrom, removeImports, after, variable } =
      createMenusEdits(root, file);
    replace("useMenuFilterKeyDown(value !== '')", "useMenuFilterKeyDown(value)");
    removeImports("@base-ui/utils/owner", "@base-ui/utils/shadowDom", "@floating-ui/utils/dom");
    after(
      importFrom("react"),
      "\nimport { TextInput } from 'react-native';\nimport { useMergedRefs } from '@base-ui/utils/useMergedRefs';\nimport { normalizeMenuKeyEvent } from '../item/useNativeMenuItemProps.native';\nimport { useNativeListViewport } from '../../utils/popups/viewport/nativeListViewport.native';\nimport { NativeFilteredMenuOrderContext } from './nativeFilteredMenuOrder.native';",
    );
    after(
      find("const { store, orientation, loopFocus, allowEscape } = useMenuRootContext();"),
      `
  const viewport = useNativeListViewport(store, true);
  const mergedRef = useMergedRefs(forwardedRef, viewport.ref);
  const nativeOrder = React.useRef(0);`,
    );
    const merge = find("mergeProps<typeof FilterDropdownList>($$$ARGS)");
    after(requireNode(merge.field("arguments"), "arguments").children()[0], "viewport.props, ");
    replace(
      "<FilterDropdownList {...listProps} ref={forwardedRef} />",
      `(
    <NativeFilteredMenuOrderContext.Provider value={nativeOrder}>
      <FilterDropdownList {...listProps} ref={mergedRef} />
    </NativeFilteredMenuOrderContext.Provider>
  )`,
    );
    replace(
      "const target = getTarget(event.nativeEvent) as Element;",
      "const target = event.target as Element;",
    );
    after(variable("target"), "\n    event = normalizeMenuKeyEvent(event);");
    replace(
      "activeElement(ownerDocument(owner)) === owner",
      "TextInput.State.currentlyFocusedInput() as unknown === owner",
    );
    replace(
      "!contains(event.currentTarget, target)",
      "event.currentTarget.contains?.(target) === false",
    );
    const nested = kind(
      "function_declaration",
      (node) => node.field("name").text() === "getNestedPopupTrigger",
      "nested popup trigger lookup",
    );
    edits.push(
      nested.replace(`function getNestedPopupTrigger(target: Element) {
    const tree = store.select('popupTree');
    const child = tree.descendants(store.select('popupNodeId')).find(({ context }) => {
      const positioner = context?.elements.floating;
      return positioner && (positioner === target || positioner.contains?.(target));
    });
    return child?.context?.elements.domReference as HTMLElement | undefined;
  }`),
    );
    return root.commitEdits(edits);
  },
});
