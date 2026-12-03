import { requireNode, definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, after, from, pair } = createComboboxesEdits(root, file);
    after(
      from("react"),
      `
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useDialogRootContext } from '../../dialog/root/DialogRootContext';
import { DialogPortalContext } from '../../dialog/portal/DialogPortalContext';
import { resolveRenderedId } from '../../internals/resolveRenderedId';
import { nativeComboboxDialog } from '../utils/nativeCombobox.native';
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
  const dialog = useDialogRootContext(true);
  const insideDialogPortal = React.useContext(DialogPortalContext) !== undefined;
  const viewport = useNativeListViewport(store, !virtualized);
  const onMapChange = React.useCallback(() => refreshNativeListViewport(store), [store]);
  useIsoLayoutEffect(() => {
    // Native Modal can remove the list hosts while the dialog is closing. Keep the dialog
    // association until the next List registers, so the root can clear its inline highlight.
    if (dialog && insideDialogPortal) nativeComboboxDialog.set(store, dialog);
    else nativeComboboxDialog.delete(store);
    store.set('listId', id || undefined);
    return () => { store.set('listId', undefined); };
  }, [store, id, dialog, insideDialogPortal]);`,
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
