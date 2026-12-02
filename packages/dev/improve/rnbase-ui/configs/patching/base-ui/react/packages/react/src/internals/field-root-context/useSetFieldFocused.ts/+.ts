import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace("import from react", 'import * as React from "react";');
      module.remove("import from @base-ui/utils/useIsoLayoutEffect");
      module.signature(
        "export function useSetFieldFocused",
        `export function useSetFieldFocused(
  disabled: boolean | undefined,
  focusTargetRef: React.RefObject<Element | null>,
  onFocusedChange?: (focused: boolean) => void,
) `,
      );
      {
        const body = module.body("export function useSetFieldFocused");
        body.replace(
          "useIsoLayoutEffect ( ( )",
          `React.useLayoutEffect(() => {
    const input = focusTargetRef.current as { isFocused?: () => boolean } | null;
    if (input?.isFocused?.()) {
      setFieldFocused(true);
    }
    return () => setFieldFocused(false);
  }, [disabled, focusTargetRef, setFieldFocused]);`,
        );
      }
    });
  },
});
