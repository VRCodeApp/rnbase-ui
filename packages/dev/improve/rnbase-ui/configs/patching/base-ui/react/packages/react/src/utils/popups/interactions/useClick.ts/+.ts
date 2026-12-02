import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/useAnimationFrame",
        'import { useStableCallback } from "@base-ui/utils/useStableCallback";',
      );
      module.replace(
        "import from @base-ui/utils/empty",
        `import { createChangeEventDetails } from "../../../internals/createBaseUIEventDetails";

import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";

import { REASONS } from "../../../internals/reasons";`,
      );
      module.remove("import from @base-ui/utils/shadowDom");
      module.replace(
        "import from ../element",
        `import type { UseClickProps } from "./useClick.ts";

export type { UseClickProps } from "./useClick.ts";`,
      );
      module.remove(
        "import from ../event",
        "import from ../../../internals/createBaseUIEventDetails",
        "import from ../../../internals/reasons",
        "export interface UseClickProps",
      );
      module.signature(
        "export function useClick",
        `export function useClick(
  store: PopupInteractionStore,
  props: UseClickProps & {
    triggerElementRef?: React.RefObject<Element | null>;
    singleAnchor?: boolean;
  } = {},
): ElementProps `,
      );
      {
        const body = module.body("export function useClick");
        body.replace(
          "const { enabled",
          `const {
    enabled = true,
    toggle = true,
    stickIfOpen = true,
    touchOpenDelay = 0,
    reason = REASONS.triggerPress,
    triggerElementRef,
    singleAnchor = false,
  } = props;`,
        );
        body.replace(
          "const storeContext",
          `const timeout = useTimeout();

const onClick = useStableCallback((event: React.MouseEvent) => {
    if (isNativeEventPrevented(event)) {
      return;
    }
    const trigger = triggerElementRef?.current ?? event.currentTarget;
    const open = store.select("open");
    const preserve = typeof stickIfOpen === "function" ? stickIfOpen() : stickIfOpen;
    // Single-anchor comboboxes can be positioned on the input even when a trigger is pressed.
    const inactiveTrigger =
      !singleAnchor && trigger != null && store.select("anchorElement") !== trigger;
    const nextOpen =
      !open ||
      !toggle ||
      inactiveTrigger ||
      (preserve && store.context.openEvent?.type === "pointerenter");
    const details = createChangeEventDetails(reason, event.nativeEvent, trigger ?? undefined);
    timeout.clear();
    if (nextOpen && touchOpenDelay > 0) {
      timeout.start(touchOpenDelay, () => store.setOpen(true, details));
    } else {
      store.setOpen(nextOpen, details);
    }
  });`,
        );
        body.remove(
          "const pointerTypeRef",
          "const frame",
          "const touchOpenTimeout",
          "const reference",
        );
        body.replace(
          "return",
          "return React.useMemo(() => (enabled ? { reference: { onClick } } : {}), [enabled, onClick]);",
        );
      }
    });
  },
});
