import { definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const { edits, after, find, from, pair, replace } = createSelectsEdits(root, file);
    after(from("react"), `\nimport { Platform } from 'react-native';`);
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
