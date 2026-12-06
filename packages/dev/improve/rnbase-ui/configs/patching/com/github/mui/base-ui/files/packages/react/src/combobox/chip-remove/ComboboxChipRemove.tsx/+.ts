import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, highlightReason, pair, method, one, after, from, find, replace } =
      createComboboxesEdits(root, file);
    highlightReason();
    after(
      from("react"),
      `
import { NativeHardwareViewTarget } from '../../internals/NativeHardwareKeyScope.native';
import { propagatedChipReleases } from '../utils/nativeCombobox.native';`,
    );
    after(
      find("const disabled = comboboxDisabled || disabledProp;"),
      "\n  const removeRef = React.useRef<HTMLButtonElement>(null);",
    );
    replace("[forwardedRef, buttonRef]", "[forwardedRef, buttonRef, removeRef]");
    after(
      method("onKeyDown").field("body").children()[0],
      "\n          const key = event.key ?? event.nativeEvent.key;",
    );
    replace("event.key === 'Enter' || event.key === ' '", "key === 'Enter' || key === ' '");
    replace(
      "return element;",
      `const captureRemoval = !render && !disabled && !readOnly;
  return (
    <NativeHardwareViewTarget targetRef={removeRef} keys={captureRemoval ? ['Enter', ' '] : []} focusNonTabStop={captureRemoval}>
      {element}
    </NativeHardwareViewTarget>
  );`,
    );
    edits.push(
      pair("tabIndex", "-1").replace(
        "...(readOnly && !disabled ? { focusable: true, tabIndex: undefined } : { tabIndex: -1 })",
      ),
    );
    after(
      one(
        method("onClick").findAll({ rule: { pattern: "const eventDetails = removeChip(event);" } }),
        "chip removal in the click handler",
      ),
      `
          if (eventDetails.isPropagationAllowed && !event.isPropagationStopped() && 'changedTouches' in event.nativeEvent) {
            propagatedChipReleases.add(event.nativeEvent);
          }`,
    );
    const removeOnKeyDown = one(
      method("onKeyDown").findAll({ rule: { pattern: "const eventDetails = removeChip(event);" } }),
      "chip removal in the key handler",
    );
    // Keep the original key available to ancestors and suppress the button's extra activation.
    after(removeOnKeyDown, "\n            event.preventDefault();");
    return root.commitEdits(edits);
  },
});
