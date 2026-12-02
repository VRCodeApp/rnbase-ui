import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from ../internals/types",
        `import { FieldControl } from "../field/control/FieldControl";

import type { FieldControlProps } from "../field/control/FieldControl";

import type {
  InputProps as SharedInputProps,
  InputState,
  InputChangeEventDetails,
  InputChangeEventReason,
} from "./Input.tsx";

export type { InputState, InputChangeEventDetails, InputChangeEventReason } from "./Input.tsx";

export interface InputProps extends Omit<SharedInputProps, "render"> {
  render?: FieldControlProps["render"];
}`,
      );
      module.remove(
        'import { Field } from "../field" ;',
        'import type { FieldControlState } from "../field" ;',
      );
      module.signature(
        "export const Input",
        `export const Input = React.forwardRef(function Input(
  props: InputProps,
  forwardedRef: React.ForwardedRef<HTMLInputElement>,
) `,
      );
      {
        const body = module.body("export const Input");
        body.replace("return", "return <FieldControl ref={forwardedRef} {...props} />;");
      }
      module.remove(
        "export interface InputProps",
        "export interface InputState",
        "export type InputChangeEventReason",
        "export type InputChangeEventDetails",
      );
      module.replace(
        "export namespace Input",
        `export namespace Input {
  export type State = InputState;
  export type Props = InputProps;
  export type ChangeEventReason = InputChangeEventReason;
  export type ChangeEventDetails = InputChangeEventDetails;
}`,
      );
    });
  },
});
