import { definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const { edits, after, find, from, pair, replace } = createSelectsEdits(root, file);
    after(
      from("react"),
      `\nimport { Platform } from 'react-native';\nimport { useMergedRefs } from '@base-ui/utils/useMergedRefs';\nimport { useNativeHostFocusRef } from '../../internals/NativeHardwareKeyScope.native';`,
    );
    // Upstream's popup has tabIndex -1: a ref can focus it, and Tab skips it.
    after(
      find("const openMethod = store.useState('openMethod');"),
      "\n  const popupRef = useMergedRefs(forwardedRef, useNativeHostFocusRef(true, true));",
    );
    replace(
      "<SelectPopupPlain $$$PROPS />",
      '<SelectPopupPlain {...popupProps} role="dialog" initialFocus={initialFocus} ref={popupRef} />',
    );
    replace(
      "const triggerElement = store.useState('triggerElement');",
      "const triggerId = store.useState('triggerId');",
    );
    after(
      find("const openMethod = store.useState('openMethod');"),
      `
  const nativeLabel = store.useState('nativeLabel');
  const labelledBy = resolvePopupLabel(props, null, resolveAriaLabelledBy(fieldLabelId, labelId) ?? triggerId ?? null);`,
    );
    edits.push(
      pair("aria-labelledby", "resolvePopupLabel($$$ARGS)").replace(`
      'aria-labelledby': labelledBy,
      // Android ScrollView exposes its direct label but does not resolve labelledBy.
      accessibilityLabel: Platform.OS === 'android' && labelId && labelledBy === labelId ? nativeLabel : undefined`),
    );
    return root.commitEdits(edits);
  },
});
