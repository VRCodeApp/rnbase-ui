import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/useAnimationFrame",
        `import type { PointerEvent } from "react-native";

import { useStableCallback } from "@base-ui/utils/useStableCallback";`,
      );
      module.replace(
        "import from @base-ui/utils/empty",
        `import { createChangeEventDetails } from "../../../internals/createBaseUIEventDetails";

import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";

import { isNativeKeyboardActivation } from "../../../internals/nativeKeyboardEvent.native";

import { isMouseLikePointerType, isVirtualPointerEvent } from "../event";

import { nativePopupItemPressType } from "./nativePopupItemMetadata.native";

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
    ignoreMouse = false,
    reason = REASONS.triggerPress,
    triggerElementRef,
    singleAnchor = false,
  } = props;`,
        );
        body.replace(
          "const storeContext",
          `const timeout = useTimeout();
const pointerType = React.useRef<string | undefined>(undefined);

const onPointerDown = useStableCallback((event: PointerEvent) => {
    const native = event.nativeEvent;
    pointerType.current =
      isMouseLikePointerType(native.pointerType, true) &&
      isVirtualPointerEvent(native as unknown as PointerEvent["nativeEvent"] & MouseEvent)
        ? "virtual"
        : native.pointerType;
  });

const onPointerCancel = useStableCallback(() => {
    pointerType.current = undefined;
  });

const onClick = useStableCallback((event: React.MouseEvent) => {
    const native = event.nativeEvent as MouseEvent & { pointerType?: string };
    const pendingPointer = pointerType.current;
    pointerType.current = undefined;
    const activation = pendingPointer === "virtual" || isNativeKeyboardActivation(native)
      ? "virtual"
      : (nativePopupItemPressType.get(native) ?? native.pointerType ?? pendingPointer);
    if (isNativeEventPrevented(event) || (ignoreMouse && isMouseLikePointerType(activation, true))) {
      return;
    }
    const trigger = triggerElementRef?.current ?? event.currentTarget;
    const open = store.select("open");
    const preserve = typeof stickIfOpen === "function" ? stickIfOpen() : stickIfOpen;
    const openType = store.context.openEvent?.type;
    // Single-anchor comboboxes can be positioned on the input even when a trigger is pressed.
    const inactiveTrigger =
      !singleAnchor && trigger != null && store.select("anchorElement") !== trigger;
    const nextOpen =
      !open ||
      !toggle ||
      inactiveTrigger ||
      (preserve && (openType === "pointerenter" || openType === "pointermove"));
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
          `return React.useMemo(
    () => (enabled ? { reference: ignoreMouse ? { onPointerDown, onPointerCancel, onClick } : { onClick } } : {}),
    [enabled, ignoreMouse, onClick, onPointerCancel, onPointerDown],
  );`,
        );
      }
    });
  },
});
