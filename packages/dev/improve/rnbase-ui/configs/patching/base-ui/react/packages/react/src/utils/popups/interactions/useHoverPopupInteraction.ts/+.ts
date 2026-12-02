import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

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

const onPointerEnter = useStableCallback(() => nativeHoverClose.get(store)?.());

const onPointerLeave = useStableCallback((event: PointerEvent) => {
    const openEvent = store.context.openEvent;
    if (
      event.nativeEvent.pointerType === "touch" ||
      !store.select("open") ||
      !openEvent ||
      !nativeHoverOpenEvents.has(openEvent)
    ) {
      return;
    }
    const details = createChangeEventDetails(
      REASONS.triggerHover,
      event.nativeEvent as unknown as MouseEvent,
    );
    nativeHoverClose.set(store, () => timeout.clear());
    timeout.start(typeof closeDelay === "function" ? closeDelay() : closeDelay, () => {
      store.setOpen(false, details);
    });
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
