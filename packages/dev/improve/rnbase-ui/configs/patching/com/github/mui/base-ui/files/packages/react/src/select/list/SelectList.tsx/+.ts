import { definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, from, removeImports, after } = createSelectsEdits(root, file);
    removeImports("../../utils/styles", "../popup/utils", "../positioner/SelectPositionerContext");
    after(
      from("react"),
      `
import { useNativeSelectScroll } from '../utils/useNativeSelectScroll.native';
import { resolveRenderedId } from '../../internals/resolveRenderedId';
import { useNativeSelectListKeyDown } from '../utils/nativeSelect.native';`,
    );
    replace("const { alignItemWithTriggerActive } = useSelectPositionerContext();");
    replace("const hasScrollArrows = store.useState('hasScrollArrows');");
    replace("const openMethod = store.useState('openMethod');");
    replace(
      "const defaultProps: HTMLProps = $OBJ;",
      `
  const listId = resolveRenderedId(componentProps, id ? \`\${id}-list\` : undefined);
  const setListId = store.useStateSetter('listId');
  const scroll = useNativeSelectScroll(store, "list", true);
  useNativeSelectListKeyDown(store, elementProps.onKeyDown);
  const listRef = React.useCallback((node: HTMLDivElement | null) => {
    scroll.ref(node);
    setListId(node ? listId : undefined);
  }, [scroll.ref, listId, setListId]);
  const defaultProps: HTMLProps = {
    id: listId, role: 'listbox',
    'aria-multiselectable': multiple || undefined, 'aria-readonly': readOnly || undefined,
  };`,
    );
    replace(
      "useRenderElement('div', componentProps, $OPTS)",
      `useRenderElement('rn-scroll-view' as 'div', componentProps, {
    ref: [forwardedRef, setListElement, listRef],
    props: [defaultProps, scroll.props, elementProps],
  })`,
    );
    return root.commitEdits(edits);
  },
});
