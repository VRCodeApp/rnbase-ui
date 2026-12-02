import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/addEventListener",
        'import { useStableCallback } from "@base-ui/utils/useStableCallback";',
      );
      module.remove(
        "import from @base-ui/utils/platform",
        "import from @base-ui/utils/mergeCleanups",
        "import from @base-ui/utils/owner",
      );
      module.replace(
        "import from @base-ui/utils/shadowDom",
        `import { createChangeEventDetails } from "../../../internals/createBaseUIEventDetails";

import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";

import { REASONS } from "../../../internals/reasons";`,
      );
      module.remove("import from @floating-ui/utils/dom");
      module.replace(
        "import from ../createAttribute",
        `import type { UseFocusProps } from "./useFocus.ts";

export type { UseFocusProps } from "./useFocus.ts";`,
      );
      module.remove(
        "import from ../element",
        "import from ../../../internals/createBaseUIEventDetails",
        "import from ../../../internals/reasons",
        "import from ../../../internals/types",
        "const isMacSafari",
        "export interface UseFocusProps",
      );
      module.signature(
        "export function useFocus",
        `export function useFocus(
  store: PopupInteractionStore,
  props: UseFocusProps & { triggerElementRef?: React.RefObject<Element | null> } = {},
): ElementProps `,
      );
      {
        const body = module.body("export function useFocus");
        body.replace(
          "const { enabled",
          "const { enabled = true, delay, triggerElementRef } = props;",
        );
        body.remove(
          "const storeContext",
          "const { events",
          "const blockFocusRef",
          "const blockedReferenceRef",
          "const keyboardModalityRef",
        );
        body.replace(
          "React . useEffect ( ( ) => { const",
          `const onFocus = useStableCallback((event: React.FocusEvent) => {
    if (isNativeEventPrevented(event)) {
      return;
    }
    const trigger = triggerElementRef?.current ?? event.currentTarget;
    const details = createChangeEventDetails(REASONS.triggerFocus, event.nativeEvent, trigger);
    if (store.select("open") || !delay) {
      store.setOpen(true, details);
    } else {
      timeout.start(delay, () => store.setOpen(true, details));
    }
  });

const onBlur = useStableCallback((event: React.FocusEvent) => {
    timeout.clear();
    const target = event.relatedTarget as HTMLElement | null;
    const positioner = store.select("positionerElement");
    if (
      target &&
      (positioner?.contains?.(target) || store.context.triggerElements.hasElement(target))
    ) {
      return;
    }
    if (store.select("open")) {
      store.setOpen(false, createChangeEventDetails(REASONS.triggerFocus, event.nativeEvent));
    }
  });`,
        );
        body.remove("React . useEffect ( ( ) => { if", "const reference");
        body.replace(
          "return",
          `return React.useMemo(() => {
    const reference = { onFocus, onBlur };
    return enabled ? { reference, trigger: reference } : {};
  }, [enabled, onBlur, onFocus]);`,
        );
      }
    });
  },
});
