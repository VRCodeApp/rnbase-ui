import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Describe native payloads for public handler types in consumers without DOM libraries.",
  `import type {
  FocusEvent,
  KeyEvent,
  MouseEvent,
  NativePointerEvent,
  NativeScrollEvent,
  NativeTouchEvent,
  TextInputChangeEvent,
  TextInputFocusEvent,
  TextInputSubmitEditingEvent,
} from "react-native";

// Programmatic changes can use the fallback Event created by Base UI.
export interface FallbackEventData {
  readonly type: string;
}

export type NativeMouseEventData = MouseEvent["nativeEvent"];
export type NativeFocusEventData = FocusEvent["nativeEvent"] | TextInputFocusEvent["nativeEvent"];
export type NativeInputEventData =
  | TextInputChangeEvent["nativeEvent"]
  | TextInputSubmitEditingEvent["nativeEvent"];

export type NativeEventData =
  | FallbackEventData
  | NativeFocusEventData
  | NativeInputEventData
  | NativeMouseEventData
  | NativePointerEvent
  | NativeScrollEvent
  | NativeTouchEvent
  | KeyEvent;
`,
);
