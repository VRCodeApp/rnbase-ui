import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Register nested native ScrollViews as destinations for keyboard alignment.",
  `import * as React from "react";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { useMergedRefs } from "@base-ui/utils/useMergedRefs";
import { useDialogRootContext } from "../../dialog/root/DialogRootContext";
import { host } from "../../rn-host";
import { useDrawerKeyboardEnabled } from "../virtual-keyboard-provider/nativeDrawerKeyboardScope.native";
import { useNativeDrawerKeyboardScroll } from "./useNativeDrawerKeyboardScroll.native";
import { useNativeDrawerScrollGesture } from "./useNativeDrawerScrollGesture.native";

type ScrollElement = React.ReactElement<React.ComponentPropsWithRef<typeof ScrollView>>;
const adaptedScrollView = host("rn-scroll-view");

function NativeDrawerKeyboardScrollView({ element }: { element: ScrollElement }) {
  const dialog = useDialogRootContext();
  const provider = useDrawerKeyboardEnabled(dialog);
  const open = dialog.useState("open");
  const nestedOpen = dialog.useState("nestedOpenDialogCount") > 0;
  const props = element.props;
  const enabled = provider && open && !nestedOpen && !props.horizontal && !props.inverted;
  const gesture = useNativeDrawerScrollGesture(props);
  const style = StyleSheet.flatten(props.contentContainerStyle);
  const padding = style?.paddingBottom ?? style?.paddingVertical ?? style?.padding;
  const keyboard = useNativeDrawerKeyboardScroll(
    enabled,
    Platform.OS === "ios" && props.automaticallyAdjustKeyboardInsets === true,
    typeof padding === "number" ? padding : 0,
  );
  const ref = useMergedRefs(props.ref, keyboard.ref);
  const children = adaptDrawerKeyboardScrollViews(props.children);

  return React.cloneElement(
    element,
    {
      ref,
      scrollEnabled: gesture.reserved ? false : props.scrollEnabled,
      onFocus: enabled
        ? (event) => {
            props.onFocus?.(event);
            keyboard.onFocusChange();
          }
        : props.onFocus,
      onBlur: enabled
        ? (event) => {
            props.onBlur?.(event);
            keyboard.onFocusChange();
          }
        : props.onBlur,
      onScrollBeginDrag: enabled
        ? (event) => {
            keyboard.onScrollBeginDrag();
            props.onScrollBeginDrag?.(event);
          }
        : props.onScrollBeginDrag,
      onScrollEndDrag: enabled
        ? (event) => {
            keyboard.onScrollEndDrag();
            props.onScrollEndDrag?.(event);
          }
        : props.onScrollEndDrag,
      onTouchStart(event) {
        props.onTouchStart?.(event);
        gesture.onTouchStart?.(event);
      },
      onTouchMove(event) {
        props.onTouchMove?.(event);
        gesture.onTouchMove?.(event);
      },
      onTouchEnd(event) {
        props.onTouchEnd?.(event);
        gesture.onTouchEnd?.();
      },
      onTouchCancel(event) {
        props.onTouchCancel?.(event);
        gesture.onTouchEnd?.();
      },
      onScroll(event) {
        keyboard.offset.current = event.nativeEvent.contentOffset.y;
        gesture.onScroll?.(event);
        props.onScroll?.(event);
      },
      onContentSizeChange(width, height) {
        gesture.onContentSizeChange?.(width, height);
        props.onContentSizeChange?.(width, height);
        if (enabled) keyboard.schedule();
      },
      onLayout(event) {
        gesture.onLayout?.(event);
        props.onLayout?.(event);
        if (enabled) keyboard.schedule();
      },
      keyboardShouldPersistTaps:
        props.keyboardShouldPersistTaps ??
        (enabled || element.type === adaptedScrollView ? "handled" : undefined),
      scrollEventThrottle:
        props.scrollEventThrottle ?? (enabled || gesture.onScroll ? 16 : undefined),
    },
    <>
      {children}
      {keyboard.slack > 0 && (
        <View
          accessible={false}
          importantForAccessibility="no"
          pointerEvents="none"
          style={{ height: keyboard.slack, flexShrink: 0 }}
        />
      )}
    </>,
  );
}

export function adaptDrawerKeyboardScrollViews(children: React.ReactNode): React.ReactNode {
  let changed = false;
  const result = React.Children.map(children, (child) => {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return child;
    if (
      React.isValidElement<ScrollElement["props"]>(child) &&
      (child.type === ScrollView || child.type === adaptedScrollView)
    ) {
      changed = true;
      return <NativeDrawerKeyboardScrollView element={child} />;
    }
    const nested = adaptDrawerKeyboardScrollViews(child.props.children);
    if (nested !== child.props.children) {
      changed = true;
      return React.cloneElement(child, { children: nested });
    }
    return child;
  });
  return changed ? result : children;
}
`,
);
