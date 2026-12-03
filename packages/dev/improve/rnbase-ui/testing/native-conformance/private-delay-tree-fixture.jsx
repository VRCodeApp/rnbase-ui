/* eslint-disable flatcap/no-workspace-import-bypass, flatcap/no-relative-imports -- Exercise built private popup modules without adding package exports. */
import * as React from "react";
import { View } from "react-native";
import { useStableCallback } from "@rnbase-ui/utils/useStableCallback";
import {
  FloatingDelayGroup,
  useDelayGroup,
} from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/delay-group/FloatingDelayGroup.js";
import { useFloatingRootStore } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/floating-root/useFloatingRootStore.js";
import { useHoverPopupInteraction } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useHoverPopupInteraction.native.js";
import { useHoverTriggerInteraction } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useHoverTriggerInteraction.native.js";
import { getDelay } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useHoverShared.js";
import { useBaseUIFloating } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/positioning/useFloating.native.js";

export { FloatingDelayGroup };
export { PopupTreeRegistry } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/tree/PopupTreeRegistry.js";

function measure(host, x, y, width, height) {
  if (host) {
    Object.defineProperty(host, "measureInWindow", {
      configurable: true,
      value: (callback) => callback(x, y, width, height),
    });
  }
}

export function GroupedTooltip({ label, children, onCommit }) {
  const [open, setOpen] = React.useState(false);
  const [anchor, setAnchor] = React.useState(null);
  const [floating, setFloating] = React.useState(null);
  const trigger = React.useRef(null);
  const store = useFloatingRootStore({
    open,
    onOpenChange: setOpen,
    elements: { anchor, positionerElement: floating },
  });
  const { floatingStyles } = useBaseUIFloating({
    rootStore: store,
    open,
    layout: { disableAnchorTracking: true },
  });
  const closeForSibling = useStableCallback(() => setOpen(false));
  const { delayRef, isInstantPhase } = useDelayGroup(Object.assign(store, { closeForSibling }), {
    open,
  });
  const referenceProps = useHoverTriggerInteraction(store, {
    delay: () => delayRef.current,
    triggerElementRef: trigger,
    tooltip: {},
  });
  const floatingProps = useHoverPopupInteraction(store, {
    closeDelay: () => getDelay(delayRef.current, "close") ?? 0,
  });
  const attachTrigger = React.useCallback((host) => {
    measure(host, 40, 90, 100, 25);
    trigger.current = host;
    setAnchor(host);
  }, []);
  const attachFloating = React.useCallback((host) => {
    measure(host, 40, 115, 65, 18);
    setFloating(host);
  }, []);
  React.useEffect(() => {
    onCommit?.(label);
  });

  return (
    <>
      {React.cloneElement(children, {
        ...referenceProps,
        ref: attachTrigger,
        "data-instant-phase": isInstantPhase ? "" : undefined,
      })}
      {open && (
        <View
          {...floatingProps}
          testID={"floating-" + label}
          ref={attachFloating}
          style={floatingStyles}
        />
      )}
    </>
  );
}
