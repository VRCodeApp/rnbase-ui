import { createModule } from "#patch";

export default createModule(
  "Return pointer-driven list focus to the filter editor that owned the press.",
  `import * as React from "react";
import { Platform, TextInput } from "react-native";
import { getPreviousNativeOverlayFocus } from "../../utils/popups/focus/NativeOverlayFocusContext.native";
import { refocusOwner } from "../utils/refocusOwner";
import type { useFilterDropdownRootContext } from "../root/FilterDropdownRootContext";

type FilterFocus = Pick<ReturnType<typeof useFilterDropdownRootContext>, "focusOwnerRef" | "setKeyboardModality">;
type ListPress = { owner: HTMLElement; touch: boolean; releasedAt?: number };

const TOUCH_FOCUS_DELAY = 150;

export function useNativeFilterListFocus({ focusOwnerRef, setKeyboardModality }: FilterFocus) {
  const press = React.useRef<ListPress | null>(null);
  const clearPress = () => { press.current = null; };
  return {
    tabIndex: -1,
    onPointerMove() { setKeyboardModality(false); },
    onPointerDown(event: React.PointerEvent<HTMLElement>) {
      setKeyboardModality(false);
      const owner = focusOwnerRef.current;
      const touch = Platform.OS === "android" &&
        (event.nativeEvent.pointerType || event.pointerType) === "touch";
      press.current = owner && (TextInput.State.currentlyFocusedInput() as unknown) === owner
        ? { owner, touch }
        : null;
    },
    onPointerUp() {
      if (press.current?.touch) {
        press.current.releasedAt ??= performance.now();
      }
    },
    onFocus(event: React.FocusEvent<HTMLElement>) {
      // Native focus lacks relatedTarget. A portal can identify an intervening focus change.
      const pending = press.current;
      clearPress();
      const previous = getPreviousNativeOverlayFocus(event);
      if (pending && pending.owner === focusOwnerRef.current && event.target === event.currentTarget &&
          (pending.releasedAt == null || performance.now() - pending.releasedAt < TOUCH_FOCUS_DELAY) &&
          (previous == null || (previous as unknown) === pending.owner)) {
        refocusOwner(pending.owner);
      }
    },
    onClick() {
      // Android can finish the Pressable click from touchend before pointerup reaches React.
      if (press.current?.touch) {
        press.current.releasedAt ??= performance.now();
      } else {
        clearPress();
      }
    },
    onPointerCancel: clearPress,
  };
}
`,
);
