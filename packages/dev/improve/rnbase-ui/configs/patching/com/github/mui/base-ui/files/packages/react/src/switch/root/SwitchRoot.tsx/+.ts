import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove("import from ../../internals/labelable-provider/useLabelableId");
      module.before(
        "import from @base-ui/utils/useControlled",
        `import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { NativeHardwareViewTarget, useNativeChoiceKeyboard } from "../../internals/NativeHardwareKeyScope.native";`,
      );
      module.replace(
        "import from @base-ui/utils/useMergedRefs",
        'import { useStableCallback } from "@base-ui/utils/useStableCallback";',
      );
      module.remove(
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/visuallyHidden",
        "import from @base-ui/utils/empty",
      );
      module.remove("import from ../../internals/types", "import from ../../internals/useBaseUiId");
      module.remove(
        "import from ./SwitchRootContext",
        "import from ../stateAttributesMapping",
        "import from ../../utils/dispatchClickWithModifiers",
        "import from ../../field/root/FieldRoot",
      );
      module.replace(
        "import from ../../internals/field-root-context/useSetFieldFocused",
        `import { useFieldItemContext } from "../../field/item/FieldItemContext";

import { useFieldsetRootContext } from "../../fieldset/root/FieldsetRootContext";

import { useNativeCheckField } from "../../internals/field-root-context/useNativeCheckField.native";`,
      );
      module.remove(
        "import from ../../internals/field-register-control/useRegisterFieldControl",
        "import from ../../internals/form-context/FormContext",
      );
      module.remove(
        "import from ../../internals/labelable-provider/useAriaLabelledBy",
        "import from ../../internals/resolveRenderedAriaLabel",
      );
      module.before(
        "import from ../../internals/createBaseUIEventDetails",
        `import { useNativeLabelAction, useNativeLabelableId } from "../../internals/labelable-provider/NativeLabelContext.native";

import { resolveNativeChoiceLabel } from "../../internals/labelable-provider/resolveNativeChoiceLabel.native";`,
      );
      module.replace(
        "import from ../../types",
        `import { stateAttributesMapping } from "../stateAttributesMapping";

import { SwitchRootContext } from "./SwitchRootContext";

import { NativeStandaloneField } from "../../field/root/NativeStandaloneField.native";

import type {
  SwitchRootProps as SharedSwitchRootProps,
  SwitchRootState,
  SwitchRootChangeEventDetails,
  SwitchRootChangeEventReason,
} from "./SwitchRoot.tsx";

export type {
  SwitchRootState,
  SwitchRootChangeEventDetails,
  SwitchRootChangeEventReason,
} from "./SwitchRoot.tsx";

export interface SwitchRootProps extends Omit<SharedSwitchRootProps, "inputRef"> {
  inputRef?: React.Ref<HTMLButtonElement>;
}`,
      );
      module.remove(
        "import from ../../internals/useValueChanged",
        "import from ../../internals/handleHiddenInputInvalid",
      );
      module.signature(
        "export const SwitchRoot",
        `export const SwitchRoot = React.forwardRef(function SwitchRoot(
  props: SwitchRootProps,
  ref: React.ForwardedRef<HTMLElement>,
) `,
      );
      {
        const body = module.body("export const SwitchRoot");
        body.remove(
          "const { checked",
          "const { clearErrors",
          "const { state",
          "const { labelId",
          "const disabled",
          "const name",
          "const inputRef",
          "const handleInputRef",
          "const switchRef",
          "const setFocused",
          "const id",
          "const controlId",
          "const hiddenInputId",
          "const [ checked",
          "useRegisterFieldControl ( switchRef ,",
          "useIsoLayoutEffect ( ( )",
          "useValueChanged ( checked ,",
          "const { getButtonProps",
          "const ariaLabelledBy",
          "const rootProps",
          "const inputProps",
          "const state",
          "const element",
        );
        body.replace(
          "return",
          `return (
    <NativeStandaloneField enabled>
      <SwitchRootInner {...props} ref={ref} />
    </NativeStandaloneField>
  );`,
        );
      }
      module.replace(
        "export interface SwitchRootState",
        `const SwitchRootInner = React.forwardRef(function SwitchRootInner(
  componentProps: SwitchRootProps,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) {
  const {
    render,
    className,
    style,
    checked: checkedProp,
    defaultChecked = false,
    form,
    id: idProp,
    name,
    value,
    uncheckedValue,
    inputRef,
    nativeButton = false,
    disabled: disabledProp = false,
    readOnly = false,
    required = false,
    onCheckedChange,
    "aria-label": ariaLabel,
    ...elementProps
  } = componentProps;

  const field = useFieldRootContext();
  const fieldset = useFieldsetRootContext(true);
  const item = useFieldItemContext();
  const disabled = Boolean(field.disabled || fieldset?.disabled || item.disabled || disabledProp);
  const [checked, setChecked] = useControlled({
    controlled: checkedProp,
    default: defaultChecked,
    name: "Switch",
    state: "checked",
  });
  const { labelId } = useLabelableContext();
  const id = useNativeLabelableId({ id: idProp });
  const controlRef = React.useRef<HTMLElement>(null);
  const fieldEvents = useNativeCheckField({
    checked,
    disabled,
    required,
    form,
    name,
    validation: field.validation,
    controlRef,
  });
  const { choiceScopeRef, activate } = useNativeChoiceKeyboard(controlRef, !disabled && !componentProps.hidden);
  const { getButtonProps, buttonRef } = useButton({
    disabled, native: nativeButton, androidChoiceKeys: choiceScopeRef ? "switch" : undefined, activateKeyboardClick: activate,
  });

  const onClick = useStableCallback((event: React.MouseEvent) => {
    if (disabled || readOnly || isNativeEventPrevented(event)) {
      return;
    }
    const details = createChangeEventDetails(REASONS.none, event.nativeEvent);
    onCheckedChange?.(!checked, details);
    if (!details.isCanceled) {
      setChecked(!checked);
    }
  });
  const label = useNativeLabelAction(id, !disabled, onClick, controlRef);
  const explicitLabel = resolveNativeChoiceLabel(render, ariaLabel, label);
  const state: SwitchRootState = { ...field.state, checked, disabled, readOnly, required };

  const element = useRenderElement(
    "button",
    { ...componentProps, render: explicitLabel.render },
    {
      state,
      ref: [forwardedRef, inputRef, controlRef, buttonRef],
      props: [
        {
          id,
          role: "switch",
          accessibilityLabel: explicitLabel.accessibilityLabel,
          "aria-label": explicitLabel.label,
          "aria-labelledby": explicitLabel.label ? undefined : labelId,
          "aria-checked": checked,
          "aria-readonly": readOnly || undefined,
          "aria-required": required || undefined,
          onClick,
          ...fieldEvents,
        } as any,
        elementProps,
        getButtonProps,
        (props) => field.validation.getValidationProps(disabled, props),
      ],
      stateAttributesMapping,
    },
  );

  return (
    <SwitchRootContext.Provider value={state}>
      <NativeHardwareViewTarget targetRef={controlRef} keys={[]} choiceScopeRef={choiceScopeRef}>
        {element}
      </NativeHardwareViewTarget>
    </SwitchRootContext.Provider>
  );
});`,
      );
      module.remove(
        "export interface SwitchRootProps",
        "export type SwitchRootChangeEventReason",
        "export type SwitchRootChangeEventDetails",
      );
    });
  },
});
