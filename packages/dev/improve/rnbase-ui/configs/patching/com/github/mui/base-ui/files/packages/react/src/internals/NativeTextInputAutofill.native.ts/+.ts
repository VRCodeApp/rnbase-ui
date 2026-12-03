import { createModule } from "#patch";

export default createModule(
  "Receive Android autofill attempts from an existing TextInput.",
  `import * as React from "react";
import {
  findNodeHandle,
  Platform,
  requireNativeComponent,
  StyleSheet,
  UIManager,
  type NativeSyntheticEvent,
  type ViewProps,
} from "react-native";

export interface NativeTextInputAutofillEvent {
  inputTag: number;
  text: string;
}

interface AutofillRegistrationProps extends ViewProps {
  inputTag: number;
  onNumberFieldAutofill: (event: NativeSyntheticEvent<NativeTextInputAutofillEvent>) => void;
}

// Retain the native view and event names so the same receiver works with existing binaries.
const manager = "RnbaseNumberFieldAutofill";
const AutofillRegistration =
  Platform.OS === "android" &&
  Platform.Version >= 31 &&
  UIManager.hasViewManagerConfig?.(manager)
    ? requireNativeComponent<AutofillRegistrationProps>(manager)
    : null;

const styles = StyleSheet.create({
  registration: { position: "absolute", width: 0, height: 0 },
});

export function NativeTextInputAutofill({
  targetRef,
  onAutofill,
}: {
  targetRef: React.RefObject<HTMLInputElement | null>;
  onAutofill: (event: NativeTextInputAutofillEvent) => void;
}) {
  const [tag, setTag] = React.useState<number | null>(null);
  const getInputTag = () => findNodeHandle(targetRef.current as unknown as React.Component | null);

  React.useLayoutEffect(() => {
    setTag(AutofillRegistration ? getInputTag() : null);
  });

  if (!AutofillRegistration || tag === null) return null;
  return React.createElement(AutofillRegistration, {
    inputTag: tag,
    style: styles.registration,
    pointerEvents: "none",
    accessible: false,
    focusable: false,
    importantForAccessibility: "no-hide-descendants",
    onNumberFieldAutofill(event) {
      const { inputTag } = event.nativeEvent;
      if (inputTag === tag && inputTag === getInputTag()) {
        onAutofill(event.nativeEvent);
      }
    },
  });
}
`,
);
