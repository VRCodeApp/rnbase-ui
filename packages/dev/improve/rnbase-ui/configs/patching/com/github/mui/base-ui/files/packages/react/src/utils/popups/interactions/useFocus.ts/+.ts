import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/addEventListener",
        `import { AppState, Platform, type AppStateStatus } from "react-native";

import { useStableCallback } from "@base-ui/utils/useStableCallback";

import { useAnimationFrame } from "@base-ui/utils/useAnimationFrame";`,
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

import { getClosedNativeOverlayTrigger, getLastNativePopupFocusEvent, getNativeFocusTarget, getPreviousNativeOverlayFocus, NativeOverlayFocusContext, type NativeFocusTarget } from "../focus/NativeOverlayFocusContext.native";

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
  props: UseFocusProps & {
    triggerElementRef?: React.RefObject<Element | null>;
    preserveWindowDismissal?: boolean;
    deferBlur?: boolean;
  } = {},
): ElementProps `,
      );
      module.after(
        "import from ../types",
        `
import type { FloatingUIOpenChangeDetails } from "../../../internals/types";

interface TriggerFocusVisit {
  element: Element;
  blurred: boolean;
  closedOnBlur: boolean;
  restoring: boolean;
}

function useTriggerWindowFocus(
  store: PopupInteractionStore,
  elementRef: React.RefObject<Element | null> | undefined,
  enabled: boolean,
  cancelPendingFocus: () => void,
) {
  const visit = React.useRef<TriggerFocusVisit | null>(null);
  const frame = React.useRef<number | null>(null);
  const clearFrame = React.useCallback(() => {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
  }, []);

  const expireAfterFrame = React.useCallback((current: TriggerFocusVisit) => {
    clearFrame();
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      if (visit.current === current) {
        visit.current = current.blurred ? null : current;
        current.restoring = false;
      }
    });
  }, [clearFrame]);

  React.useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    let appInactive = AppState.currentState != null && AppState.currentState !== "active";
    let windowBlurred = false;
    let inactive = appInactive;

    function updateWindow() {
      const next = appInactive || windowBlurred;
      if (next === inactive) return;
      inactive = next;

      const current = visit.current;
      if (!current || current.element !== elementRef?.current) return;
      if (inactive) {
        if (!store.select("open") && (!current.blurred || current.closedOnBlur)) {
          // AppState can arrive without a host blur, leaving an earlier focus delay pending.
          cancelPendingFocus();
          clearFrame();
          current.restoring = true;
        }
      } else if (current.restoring) {
        expireAfterFrame(current);
      }
    }

    const change = AppState.addEventListener("change", (state: AppStateStatus) => {
      appInactive = state !== "active";
      updateWindow();
    });
    // Android can lose window focus while the activity is still active.
    const blur = Platform.OS === "android"
      ? AppState.addEventListener("blur", () => {
          windowBlurred = true;
          updateWindow();
        })
      : null;
    const focus = Platform.OS === "android"
      ? AppState.addEventListener("focus", () => {
          windowBlurred = false;
          updateWindow();
        })
      : null;
    return () => {
      change.remove();
      blur?.remove();
      focus?.remove();
      clearFrame();
      visit.current = null;
    };
  }, [cancelPendingFocus, clearFrame, elementRef, enabled, expireAfterFrame, store]);

  return {
    onFocus(event: React.FocusEvent) {
      const element = elementRef?.current;
      if (!enabled || !element || event.target !== event.currentTarget) return false;
      const restoring =
        visit.current?.element === element && visit.current.restoring && event.relatedTarget == null;
      clearFrame();
      visit.current = { element, blurred: false, closedOnBlur: false, restoring: false };
      return restoring;
    },
    onBlur(event: React.FocusEvent) {
      const current = visit.current;
      if (!current || current.element !== elementRef?.current ||
          event.target !== event.currentTarget) return;
      if (event.relatedTarget != null) {
        clearFrame();
        visit.current = null;
        return;
      }
      current.blurred = true;
      current.closedOnBlur = !store.select("open");
      // The host blur and AppState notification may arrive in either order.
      if (!current.restoring) {
        expireAfterFrame(current);
      }
    },
  };
}
`,
      );
      {
        const body = module.body("export function useFocus");
        body.replace(
          "const { enabled",
          "const { enabled = true, delay, triggerElementRef, preserveWindowDismissal = false, deferBlur = false } = props;",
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
          `const focusScope = React.useContext(NativeOverlayFocusContext);
  const blurFrame = useAnimationFrame();
  const windowFocus = useTriggerWindowFocus(
    store, triggerElementRef, enabled && preserveWindowDismissal, timeout.clear,
  );
  const dismissedPopupFocus = React.useRef<NativeFocusTarget | null>(null);
  React.useLayoutEffect(() => {
    if (Platform.OS !== "android" || !enabled || !preserveWindowDismissal || !focusScope) {
      return undefined;
    }
    const { events } = store.context;
    function trackDismissal(details: FloatingUIOpenChangeDetails) {
      dismissedPopupFocus.current =
        !details.open && details.reason === REASONS.escapeKey &&
        details.triggerElement === triggerElementRef?.current
          ? focusScope.current.focused
          : null;
    }
    events.on("openChange", trackDismissal);
    return () => {
      events.off("openChange", trackDismissal);
      dismissedPopupFocus.current = null;
    };
  }, [enabled, focusScope, preserveWindowDismissal, store, triggerElementRef]);
  const onFocus = useStableCallback((event: React.FocusEvent) => {
    blurFrame.cancel();
    if (windowFocus.onFocus(event) || isNativeEventPrevented(event)) {
      return;
    }
    const trigger = triggerElementRef?.current ?? event.currentTarget;
    if (event.target === event.currentTarget) {
      const dismissed = dismissedPopupFocus.current;
      dismissedPopupFocus.current = null;
      // Android can focus the opener when it removes the focused descendant of a dismissed popup.
      const opener = getNativeFocusTarget(trigger);
      if (dismissed && dismissed === getPreviousNativeOverlayFocus(event) &&
          opener && getClosedNativeOverlayTrigger(dismissed, store) === opener) {
        return;
      }
    }
    const details = createChangeEventDetails(REASONS.triggerFocus, event.nativeEvent, trigger);
    if (store.select("open") || !delay) {
      store.setOpen(true, details);
    } else {
      timeout.start(delay, () => store.setOpen(true, details));
    }
  });

const onBlur = useStableCallback((event: React.FocusEvent) => {
    windowFocus.onBlur(event);
    timeout.clear();
    const nativeEvent = event.nativeEvent;
    const target = event.relatedTarget;
    function closeIfOutside(next: Element | null) {
      const positioner = store.select("positionerElement");
      if (
        next &&
        (positioner?.contains?.(next) || store.context.triggerElements.hasElement(next))
      ) {
        return;
      }
      if (store.select("open")) {
        store.setOpen(false, createChangeEventDetails(REASONS.triggerFocus, nativeEvent));
      }
    }
    if (target || !deferBlur || Platform.OS !== "android") {
      closeIfOutside(target);
      return;
    }
    // Android reports the trigger blur before the destination focus, with no related target.
    const anchor = store.select("anchorElement");
    const openingEvent = store.context.openEvent;
    const popupFocus = getLastNativePopupFocusEvent(store);
    blurFrame.request(() => {
      if (store.select("anchorElement") === anchor && store.context.openEvent === openingEvent &&
          getLastNativePopupFocusEvent(store) === popupFocus) {
        closeIfOutside(focusScope?.current.focused as unknown as Element | null ?? null);
      }
    });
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
