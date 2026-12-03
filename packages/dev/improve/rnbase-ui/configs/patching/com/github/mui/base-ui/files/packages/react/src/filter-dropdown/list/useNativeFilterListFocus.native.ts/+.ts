import { createModule } from "#patch";

export default createModule(
  "Return pointer-driven list focus to the filter editor that owned the press.",
  `import * as React from "react";
import { TextInput } from "react-native";
import { getPreviousNativeOverlayFocus } from "../../utils/popups/focus/NativeOverlayFocusContext.native";
import { refocusOwner } from "../utils/refocusOwner";
import type { useFilterDropdownRootContext } from "../root/FilterDropdownRootContext";

type FilterFocus = Pick<ReturnType<typeof useFilterDropdownRootContext>, "focusOwnerRef" | "setKeyboardModality">;

export function useNativeFilterListFocus({ focusOwnerRef, setKeyboardModality }: FilterFocus) {
  const pressedOwner = React.useRef<HTMLElement | null>(null);
  const clearPress = () => { pressedOwner.current = null; };
  return {
    tabIndex: -1,
    onPointerMove() { setKeyboardModality(false); },
    onPointerDown() {
      setKeyboardModality(false);
      const owner = focusOwnerRef.current;
      pressedOwner.current = owner && (TextInput.State.currentlyFocusedInput() as unknown) === owner ? owner : null;
    },
    onFocus(event: React.FocusEvent<HTMLElement>) {
      // Native focus lacks relatedTarget. A portal can identify an intervening focus change.
      const owner = pressedOwner.current;
      clearPress();
      const previous = getPreviousNativeOverlayFocus(event);
      if (owner && owner === focusOwnerRef.current && event.target === event.currentTarget &&
          (previous == null || (previous as unknown) === owner)) {
        refocusOwner(owner);
      }
    },
    onClick: clearPress,
    onPointerCancel: clearPress,
  };
}
`,
);
