import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove("import from ../../internals/labelable-provider/useLabelableId");
      module.replace(
        "import from @base-ui/utils/useMergedRefs",
        'import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";',
      );
      module.remove(
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/visuallyHidden",
        "import from @base-ui/utils/empty",
        "import from ../../internals/types",
        "import from ../../internals/createBaseUIEventDetails",
        "import from ../../internals/reasons",
        "import from ../../internals/noop",
        "import from ../utils/stateAttributesMapping",
        "import from ../../utils/dispatchClickWithModifiers",
        "import from ../../internals/useBaseUiId",
      );
      module.remove(
        "import from ../../internals/composite/constants",
        "import from ../../internals/composite/item/CompositeItem",
        "import from ../../field/root/FieldRoot",
      );
      module.before(
        "import from ../../internals/labelable-provider/LabelableContext",
        'import { useFieldsetRootContext } from "../../fieldset/root/FieldsetRootContext";',
      );
      module.remove(
        "import from ../../internals/labelable-provider/useAriaLabelledBy",
        "import from ../../internals/resolveRenderedAriaLabel",
      );
      module.replace(
        "import from ../../radio-group/RadioGroupContext",
        `import { NativeLabelContext, useNativeLabelAction, useNativeLabelableId } from "../../internals/labelable-provider/NativeLabelContext.native";

import { resolveNativeChoiceLabel } from "../../internals/labelable-provider/resolveNativeChoiceLabel.native";

import { RadioPortalContext, useRadioGroupContext } from "../../radio-group/RadioGroupContext.native";

import type { NativeRadioInput } from "../../radio-group/RadioGroupContext.native";

import { useCompositeItem } from "../../internals/composite/item/useCompositeItem";

import { CompositeListContext } from "../../internals/composite/list/CompositeListContext";
import { CompositeRootContext, useCompositeRootContext } from "../../internals/composite/root/CompositeRootContext";

import { hasNativeRadioGroup } from "../../rn-host";

import { NativeHardwareViewTarget, hasNativeRadioFieldFocus, useNativeChoiceKeyboard } from "../../internals/NativeHardwareKeyScope.native";

import { useStableCallback } from "@base-ui/utils/useStableCallback";

import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";

import { REASONS } from "../../internals/reasons";`,
      );
      module.remove(
        "import from ../../internals/serializeValue",
        "import from ../../internals/handleHiddenInputInvalid",
      );
      module.before(
        "export const RadioRoot",
        `import { stateAttributesMapping } from "../utils/stateAttributesMapping";

import type { RadioRootProps as SharedRadioRootProps, RadioRootState } from "./RadioRoot.tsx";

export type { RadioRootState } from "./RadioRoot.tsx";

const radioArrowKeys = [
  "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight",
  "Shift+ArrowDown", "Shift+ArrowUp", "Shift+ArrowLeft", "Shift+ArrowRight",
] as const;
const noKeys = [] as const;

export interface RadioRootProps<Value = any> extends Omit<SharedRadioRootProps<Value>, "inputRef"> {
  inputRef?: React.Ref<HTMLButtonElement>;
}`,
      );
      module.signature(
        "export const RadioRoot",
        `const RadioRootImpl = React.forwardRef(function RadioRootImpl<Value>(
  componentProps: RadioRootProps<Value>,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) `,
      );
      module.ending(
        "export const RadioRoot",
        `) as {
  <Value>(props: RadioRootProps<Value> & React.RefAttributes<HTMLElement>): React.JSX.Element;
};

export const RadioRoot = React.forwardRef(function RadioRoot<Value>(
  props: RadioRootProps<Value>, ref: React.ForwardedRef<HTMLElement>,
) {
  const portal = React.use(RadioPortalContext);
  const group = useRadioGroupContext();
  const radio = <RadioRootImpl {...props} ref={ref} />;
  if (!portal || portal.group !== group) return radio;
  // Menu items sharing this portal must retain their own keyboard navigation.
  return (
    <CompositeRootContext.Provider value={portal.root}>
      <CompositeListContext.Provider value={portal.list}>{radio}</CompositeListContext.Provider>
    </CompositeRootContext.Provider>
  );
}) as typeof RadioRootImpl;`,
      );
      {
        const body = module.body("export const RadioRoot");
        body.replace(
          "const { render",
          `const {
    render,
    className,
    style,
    disabled: disabledProp,
    readOnly: readOnlyProp,
    required: requiredProp,
    value,
    inputRef,
    nativeButton = false,
    id: idProp,
    "aria-label": ariaLabel,
    ...elementProps
  } = componentProps;`,
        );
        body.replace(
          "const groupContext",
          `const field = useFieldRootContext();

const fieldset = useFieldsetRootContext(true);

const item = useFieldItemContext();

const group = useRadioGroupContext();`,
        );
        body.remove("const { disabled", "const { setTouched", "const fieldItemContext");
        body.replace(
          "const { labelId",
          "const { labelId, getDescriptionProps, registerControlId } = useLabelableContext();",
        );
        body.replace(
          "const disabled",
          `const disabled = Boolean(
    field.disabled || fieldset?.disabled || item.disabled || group?.disabled || disabledProp,
  );`,
        );
        body.replace(
          "const readOnly",
          "const readOnly = Boolean(group?.readOnly || readOnlyProp);",
        );
        body.replace(
          "const required",
          "const required = Boolean(group?.required || requiredProp);",
        );
        body.remove("const form");
        body.replace(
          "const checked",
          'const checked = group ? group.value === value : value === "";',
        );
        body.replace(
          "const radioRef",
          `const controlRef = React.useRef<HTMLElement>(null);

const groupInput = React.useRef<NativeRadioInput | null>(null);

const registerInputRef = group?.registerInputRef;

const unregisterInputRef = group?.unregisterInputRef;

const hidden = Boolean(componentProps.hidden);

const getInputState = useStableCallback(() => ({ checked, disabled: disabled || hidden }));

const attachGroupInput = React.useCallback(
    (control: HTMLButtonElement | null) => {
      if (!control || !registerInputRef || !unregisterInputRef) {
        return undefined;
      }
      const input = { control, getState: getInputState };
      groupInput.current = input;
      registerInputRef(input);
      return () => {
        groupInput.current = null;
        unregisterInputRef(input, () => controlRef.current === control);
      };
    },
    [getInputState, registerInputRef, unregisterInputRef],
  );

React.useLayoutEffect(() => {
    if (groupInput.current) {
      registerInputRef?.(groupInput.current);
    }
  }, [checked, disabled, hidden, registerInputRef]);

const setFocused = useSetFieldFocused(disabled, controlRef);

const isFocusedControl = group?.isFocusedControl;

React.useLayoutEffect(() => {
    const control = controlRef.current;
    // A stock Fabric View does not expose isFocused(). Use the group's delivered events.
    if (!disabled && control && isFocusedControl?.(control)) {
      setFocused(true);
    }
  }, [disabled, isFocusedControl, setFocused]);

const focusableWhenActive = Boolean(checked && group && !group.disabled);

const { choiceScopeRef, activate } = useNativeChoiceKeyboard(controlRef, !disabled && !hidden);
const { getButtonProps, buttonRef } = useButton({
    disabled,
    native: nativeButton,
    composite: group !== undefined,
    focusableWhenDisabled: focusableWhenActive || undefined,
    androidChoiceKeys: choiceScopeRef ? "radio" : undefined,
    activateKeyboardClick: activate,
  });

const ownsControlId = group?.registerControlId !== registerControlId;`,
        );
        body.remove(
          "const setFieldFocused",
          "const inputRef",
          "const registerFieldInput",
          "const registerInput",
          "const mergedInputRef",
          "useIsoLayoutEffect ( ( ) => { if ( inputRef",
          "useIsoLayoutEffect ( ( ) => { if ( !",
        );
        body.replace(
          "const id",
          "const id = useNativeLabelableId({ id: idProp, enabled: ownsControlId });",
        );
        body.replace(
          "const inputId",
          `const select = useStableCallback((event: React.SyntheticEvent) => {
    if (group && !disabled && !readOnly && !checked) {
      group.select(value, createChangeEventDetails(REASONS.none, event.nativeEvent));
    }
  });

const metadata = React.useMemo(
    () => ({
      value,
      required,
      disabled,
      active: checked,
      focusableWhenActive,
      hidden: componentProps.hidden,
      onNavigate: select,
    }),
    [value, required, disabled, checked, focusableWhenActive, componentProps.hidden, select],
  );

const { compositeProps, compositeRef, index } = useCompositeItem({
    enabled: group !== undefined,
    metadata,
  });

const composite = useCompositeRootContext(true);

const onClick = useStableCallback((event: React.MouseEvent) => {
    if (!isNativeEventPrevented(event)) {
      select(event);
    }
  });

const label = useNativeLabelAction(id, !disabled && ownsControlId, onClick, controlRef);

const hint = React.useContext(NativeLabelContext)?.hint;

const explicitLabel = resolveNativeChoiceLabel(render, ariaLabel, ownsControlId ? label : undefined);`,
        );
        body.remove(
          "const hiddenInputId",
          "const ariaLabelledBy",
          "const rootProps",
          "const { getButtonProps",
          "const inputProps",
        );
        body.replace(
          "const state",
          "const state: RadioRootState = { ...field.state, checked, disabled, readOnly, required };",
        );
        body.remove("const contextValue", "const isRadioGroup", "const refs", "const props");
        body.replace(
          "const element",
          `const element = useRenderElement(
    "button",
    { ...componentProps, render: explicitLabel.render },
    {
      state,
      ref: [forwardedRef, controlRef, buttonRef, inputRef, compositeRef, attachGroupInput],
      props: [
        {
          id,
          role: "radio",
          ...(hasNativeRadioFieldFocus && group && !render && !nativeButton && { rnbaseRetainFocusOnDisable: true }),
          accessibilityLabel: explicitLabel.accessibilityLabel,
          ...(hint && { accessibilityHint: hint }),
          "aria-label": explicitLabel.label,
          "aria-labelledby": ownsControlId && !explicitLabel.label ? labelId : undefined,
          "aria-checked": checked,
          "aria-disabled": disabled || undefined,
          "aria-required": required || undefined,
          "aria-readonly": readOnly || undefined,
          onClick,
          onFocus() {
            const control = controlRef.current;
            if (control) group?.onFocusChange(control, true);
            if (!disabled) setFocused(true);
          },
          onBlur() {
            setFocused(false);
            const control = controlRef.current;
            if (control) group?.onFocusChange(control, false);
          },
        } as any,
        index >= 0 ? compositeProps : { ...compositeProps, onFocus: undefined },
        elementProps,
        getButtonProps,
        getDescriptionProps,
        (props) => field.validation.getValidationProps(disabled, props),
      ],
      stateAttributesMapping,
    },
  );`,
        );
        body.replace(
          "return",
          `return (
    <RadioRootContext.Provider value={state}>
      <NativeHardwareViewTarget
        keys={group && !disabled && !hidden ? radioArrowKeys : noKeys}
        choiceScopeRef={choiceScopeRef}
        targetRef={controlRef}
        imperativeFocus={!disabled && !hidden}
        focusDisabledTarget={disabled && !hidden && !nativeButton && !focusableWhenActive}
        excludeFromTab={hasNativeRadioGroup && group != null && index >= 0 &&
          (componentProps.tabIndex == null ? index !== composite?.highlightedIndex : componentProps.tabIndex < 0)}
        onKeyDown={(event) => {
          const keyDown = (element.props as React.HTMLAttributes<HTMLElement>).onKeyDown;
          keyDown?.(event);
          // The Android bridge starts at the focused host, outside the composite's bubbling path.
          if (!event.isPropagationStopped()) {
            composite?.relayKeyboardEvent?.(event);
          }
        }}
      >
        {element}
      </NativeHardwareViewTarget>
    </RadioRootContext.Provider>
  );`,
        );
      }
      module.remove("export interface RadioRootState", "export interface RadioRootProps");
    });
  },
});
