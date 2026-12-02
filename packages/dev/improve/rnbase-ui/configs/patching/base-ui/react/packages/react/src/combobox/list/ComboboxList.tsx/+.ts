import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createComboboxesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, after, from, pair } = createComboboxesEdits(root, file);
    after(
      from("react"),
      `
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { resolveRenderedId } from '../../internals/resolveRenderedId';
import { nativeListHost, refreshNativeListViewport, useNativeListViewport } from '../../utils/popups/viewport/nativeListViewport.native';`,
    );
    replace(
      "clickHighlightedItem(store, activeIndex, event.nativeEvent);",
      "clickHighlightedItem(store, activeIndex, event);",
    );
    after(
      find("const defaultPopupId = store.useState('defaultPopupId');"),
      `
  const id = resolveRenderedId(componentProps, defaultPopupId);
  const viewport = useNativeListViewport(store, !virtualized);
  const onMapChange = React.useCallback(() => refreshNativeListViewport(store), [store]);
  useIsoLayoutEffect(() => {
    store.set('listId', id || undefined);
    return () => { store.set('listId', undefined); };
  }, [store, id]);`,
    );
    edits.push(pair("id", "defaultPopupId").replace("id"));
    const render = find("useRenderElement('div', componentProps, $OPTIONS)");
    const tag = requireNode(render.field("arguments"), "arguments")
      .children()
      .find((node) => node.is("string"))!;
    edits.push(tag.replace("virtualized ? 'div' : nativeListHost(style)"));
    replace(
      "[forwardedRef, setListElement, hasPositionerContext ? null : setPositionerElement]",
      "[forwardedRef, viewport.ref, setListElement, hasPositionerContext ? null : setPositionerElement]",
    );
    const props = pair("props", "[listProps, $$$REST]");
    after(props.field("value").children()[0], "viewport.props, ");
    const composite = kind(
      "jsx_opening_element",
      (node) => node.field("name")?.text() === "CompositeList",
      "combobox composite list",
    );
    after(requireNode(composite.field("name"), "name"), " onMapChange={onMapChange}");
    return root.commitEdits(edits);
  },
});
