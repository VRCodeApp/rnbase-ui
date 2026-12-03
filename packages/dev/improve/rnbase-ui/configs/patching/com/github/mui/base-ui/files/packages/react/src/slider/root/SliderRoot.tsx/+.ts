import { definePatch } from "#patch";

import { createRangesEdits } from "#ranges";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, importAfter } = createRangesEdits(root, file);
    importAfter(
      "./SliderRootContext",
      `import { NativeSliderProvider } from './NativeSliderContext.native';
import { useNativeSliderFocus } from './useNativeSliderFocus.native';
import { useNativeValueForm } from './useNativeValueForm.native';`,
    );
    replace(
      "areValuesEqual(newValue, valueUnwrapped)",
      "areValuesEqual(newValue, details.reason === REASONS.trackPress ? valueUnwrapped : fieldValue)",
    );
    replace(`const EventConstructor = nativeEvent.constructor as typeof Event;`);
    replace(
      "const clonedEvent = new EventConstructor(nativeEvent.type, nativeEvent);",
      "const clonedEvent = { ...nativeEvent } as typeof nativeEvent;",
    );
    replace("const activeEl = activeElement(ownerDocument(sliderRef.current));");
    replace("if (contains(sliderRef.current, activeEl)) { $$$BODY }");
    replace(
      "const { state: fieldState, disabled: fieldDisabled, name: fieldName, setTouched, setDirty, validityData, validation } = useFieldRootContext();",
      "const { state: fieldState, disabled: fieldDisabled, name: fieldName, setTouched, setDirty, validityData, validation, validationMode } = useFieldRootContext();",
    );
    replace(
      "useRegisterFieldControl(validation.inputRef, id, fieldValue, undefined, !disabled, nameProp);",
      `const focus = useNativeSliderFocus(disabled, (reason) => {
    setActive(-1);
    if (reason === 'blur' && !disabled) {
      setTouched(true);
      if (validationMode === 'onBlur') void validation.commit(fieldValue);
    }
  });
  useRegisterFieldControl(focus.fieldRef, id, fieldValue, undefined, !disabled, nameProp);
  useNativeValueForm({ controlRef: focus.fieldRef, id, form, name, value: fieldValue, disabled });`,
    );
    replace(
      "<CompositeList elementsRef={thumbRefs} onMapChange={setThumbMap}>{element}</CompositeList>",
      "<NativeSliderProvider focus={focus}><CompositeList elementsRef={thumbRefs} onMapChange={setThumbMap}>{element}</CompositeList></NativeSliderProvider>",
    );
    return root.commitEdits(edits);
  },
});
