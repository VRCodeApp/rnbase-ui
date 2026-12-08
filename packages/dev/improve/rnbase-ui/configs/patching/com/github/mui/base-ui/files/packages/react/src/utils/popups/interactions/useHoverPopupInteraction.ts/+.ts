import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/addEventListener",
        `import type { PointerEvent } from "react-native";

import { useStableCallback } from "@base-ui/utils/useStableCallback";`,
      );
      module.remove(
        "import from @base-ui/utils/mergeCleanups",
        "import from @base-ui/utils/useIsoLayoutEffect",
      );
      module.remove("import from @floating-ui/utils/dom");
      module.replace(
        "import from ./hoverIntent",
        `import { nativeHoverClose, nativeHoverOpenEvents } from "./useHoverTriggerInteraction.native";
import { isNativeReleaseLeave } from "../portal/nativeReleaseLeave.native";

import type { UseHoverPopupInteractionProps } from "./useHoverPopupInteraction.ts";

export type { UseHoverPopupInteractionProps } from "./useHoverPopupInteraction.ts";`,
      );
      module.remove("export type UseHoverPopupInteractionProps");
      module.signature(
        "export function useHoverPopupInteraction",
        `export function useHoverPopupInteraction(
  store: PopupInteractionStore,
  { enabled = true, closeDelay = 0 }: UseHoverPopupInteractionProps = {},
) `,
      );
      {
        const body = module.body("export function useHoverPopupInteraction");
        body.replace(
          "const { enabled",
          `const timeout = useTimeout();
const open = store.useState('open');
const unsubscribeChildClose = React.useRef<(() => void) | undefined>(undefined);

const stopWaitingForChild = useStableCallback(() => {
    unsubscribeChildClose.current?.();
    unsubscribeChildClose.current = undefined;
  });

React.useEffect(() => () => {
    stopWaitingForChild();
    timeout.clear();
  }, [enabled, open, stopWaitingForChild, timeout]);

const onPointerEnter = useStableCallback(() => {
    stopWaitingForChild();
    timeout.clear();
    nativeHoverClose.get(store)?.();
  });

const scheduleClose = useStableCallback((event: MouseEvent, openEvent: Event) => {
    nativeHoverClose.set(store, timeout.clear);
    timeout.start(typeof closeDelay === "function" ? closeDelay() : closeDelay, () => {
      if (!store.select("open") || store.context.openEvent !== openEvent) return;
      const details = createChangeEventDetails(REASONS.triggerHover, event);
      store.setOpen(false, details);
      if (!details.isCanceled) store.select("popupTree")?.events.emit("nodeHoverClose", event);
    });
  });

const onPointerLeave = useStableCallback((event: PointerEvent) => {
    if (isNativeReleaseLeave(event)) return;
    const openEvent = store.context.openEvent;
    if (
      event.nativeEvent.pointerType === "touch" ||
      !store.select("open") ||
      !openEvent ||
      !nativeHoverOpenEvents.has(openEvent)
    ) {
      return;
    }
    stopWaitingForChild();
    const tree = store.select("popupTree");
    const owner = store.select("popupNodeId") ?? store.select("popupParentNodeId");
    if (tree && owner != null && tree.descendants(owner).length) {
      const onChildClose = (childEvent: MouseEvent) => {
        // The closing node publishes its closed snapshot in the next layout pass.
        timeout.start(0, () => {
          if (!tree.descendants(owner).length) {
            stopWaitingForChild();
            scheduleClose(childEvent, openEvent);
          }
        });
      };
      tree.events.on("nodeHoverClose", onChildClose);
      unsubscribeChildClose.current = () => tree.events.off("nodeHoverClose", onChildClose);
      return;
    }
    const related = event.nativeEvent.relatedTarget;
    if (tree && owner != null && related && typeof related === "object" &&
      tree.descendants(owner, false).some(({ context }) => {
        const child = context?.elements.floating;
        return child === related || child?.contains?.(related as unknown as Node);
      })) {
      return;
    }
    scheduleClose(event.nativeEvent as unknown as MouseEvent, openEvent);
  });

return React.useMemo(
    () => (enabled ? { onPointerEnter, onPointerLeave } : undefined),
    [enabled, onPointerEnter, onPointerLeave],
  );`,
        );
        body.remove(
          "const open",
          "const positionerElement",
          "const anchorElement",
          "const tree",
          "const nodeId",
          "const parentNodeId",
          "const ownerNodeId",
          "const intent",
          "const childClosedTimeout",
          "useIsoLayoutEffect ( ( ) => { if ( ! open",
          "React . useEffect ( ( ) => (",
          "useIsoLayoutEffect ( ( ) => { if ( ! enabled",
          "React . useEffect ( ( ) => {",
        );
      }
    });
  },
});
