import type {
  FocusEvent,
  KeyEvent,
  MouseEvent,
  NativePointerEvent,
  NativeScrollEvent,
  NativeTouchEvent,
  TextInputChangeEvent,
  TextInputSubmitEditingEvent,
} from "react-native";

export type { KeyEvent, NativePointerEvent, NativeScrollEvent, NativeTouchEvent };
export type FallbackEvent = { readonly type: string };
export type NativeMouseEvent = MouseEvent["nativeEvent"];
export type NativeFocusEvent = FocusEvent["nativeEvent"];
export type NativeInputEvent =
  | TextInputChangeEvent["nativeEvent"]
  | TextInputSubmitEditingEvent["nativeEvent"];
export type NativeEvent =
  | FallbackEvent
  | KeyEvent
  | NativeFocusEvent
  | NativeInputEvent
  | NativeMouseEvent
  | NativePointerEvent
  | NativeScrollEvent
  | NativeTouchEvent;
