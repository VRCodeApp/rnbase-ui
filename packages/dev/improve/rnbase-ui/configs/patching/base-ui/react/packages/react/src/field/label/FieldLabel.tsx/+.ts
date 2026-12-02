import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/error",
        'import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";',
      );
      module.remove("import from @base-ui/utils/safeReact", "import from ../root/FieldRoot");
      module.before(
        "import from ../../internals/field-constants/constants",
        `import { useLabelableContext } from "../../internals/labelable-provider/LabelableContext";

import {
  getNativeLabelText,
  NativeLabelContext,
} from "../../internals/labelable-provider/NativeLabelContext.native";`,
      );
      module.remove("import from ../../internals/types");
      module.replace(
        "import from ../../internals/labelable-provider/useLabel",
        'import { useRegisteredLabelId } from "../../utils/useRegisteredLabelId";',
      );
      module.before(
        "export const FieldLabel",
        `import type { FieldLabelProps, FieldLabelState } from "./FieldLabel.tsx";

export type { FieldLabelProps, FieldLabelState } from "./FieldLabel.tsx";`,
      );
      module.signature(
        "export const FieldLabel",
        `export const FieldLabel = React.forwardRef(function FieldLabel(
  componentProps: FieldLabelProps,
  forwardedRef: React.ForwardedRef<HTMLLabelElement>,
) `,
      );
      {
        const body = module.body("export const FieldLabel");
        body.replace(
          "const fieldRootContext",
          `const field = useFieldRootContext(false);

const item = useFieldItemContext();

const { controlId, setLabelId } = useLabelableContext();

const context = React.useContext(NativeLabelContext);

const id = useRegisteredLabelId({ id: idProp, render }, setLabelId);

const setLabel = context?.setLabel;

const disabled = Boolean(field.disabled || item.disabled);

const renderedChildren = React.isValidElement<{ children?: React.ReactNode }>(render)
    ? render.props.children
    : undefined;

const label = getNativeLabelText(renderedChildren ?? elementProps.children);

React.useLayoutEffect(() => {
    if (setLabel && label) {
      setLabel(label);
      return () => setLabel((current) => (current === label ? undefined : current));
    }
    return undefined;
  }, [label, setLabel]);`,
        );
        body.remove(
          "const fieldItemContext",
          "const state",
          "const labelRef",
          "const labelProps",
          "if ( process .",
          "const element",
        );
        body.replace(
          "return",
          `return useRenderElement("label", componentProps, {
    ref: forwardedRef,
    state: { ...field.state, disabled },
    props: [
      {
        id,
        onClick(event) {
          if (!disabled && controlId && !isNativeEventPrevented(event)) {
            context?.actions.get(controlId)?.(event, nativeLabel);
          }
        },
      },
      elementProps,
    ],
    stateAttributesMapping: fieldValidityMapping,
  });`,
        );
      }
      module.remove("export interface FieldLabelState", "export interface FieldLabelProps");
    });
  },
});
