import React, { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  AppState,
  NativeModules,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost } from "@rnbase-ui/react/host";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Toast } from "@rnbase-ui/react/toast";
import { Tooltip } from "@rnbase-ui/react/tooltip";

const origin =
  NativeModules.SourceCode?.getConstants?.().scriptURL?.match(/^https?:\/\/[^/]+/)?.[0];
const toastManager = Toast.createToastManager();
let sequence = 0;

function record(event, details) {
  const body = JSON.stringify({ sequence: ++sequence, event, ...details });
  console.log("[toast-hover-device]", body);
  if (origin) {
    fetch(`${origin}/_rnbase/toast-hover`, { method: "POST", body }).catch(() => {});
  }
}

function AddToast({ priority, children }) {
  return (
    <Button
      style={styles.control}
      onPress={() => {
        const id = toastManager.add({
          title: priority === "high" ? "Urgent toast" : "Ordinary toast",
          description: priority === "high" ? "Build failed" : "Build is running",
          priority,
          onClose: () => record("close", { id }),
        });
        record("add", { id, priority });
      }}
    >
      {children}
    </Button>
  );
}

function ToastStack() {
  const { toasts } = Toast.useToastManager();
  return (
    <Toast.Viewport>
      {toasts.map((toast) => (
        <Toast.Root
          key={toast.id}
          toast={toast}
          testID={`toast-${toast.id}`}
          accessibilityLabel={toast.title}
          swipeDirection="up"
          style={(state) => [styles.toast, state.swiping && styles.swiping]}
          onFocus={() => record("toast-focus", { id: toast.id })}
          onBlur={() => record("toast-blur", { id: toast.id })}
          onKeyDown={(event) =>
            record("toast-key", {
              id: toast.id,
              key: event.key,
              focusedTag: event.nativeEvent.focusedTag,
            })
          }
        >
          <Toast.Title />
          <Toast.Description />
        </Toast.Root>
      ))}
    </Toast.Viewport>
  );
}

function HoverOverlay({ parts, name, href }) {
  const { Root, Trigger, Portal, Positioner, Popup } = parts;
  return (
    <Root
      onOpenChange={(open, details) => record("overlay", { name, open, reason: details.reason })}
    >
      <Trigger
        href={href}
        delay={0}
        style={styles.control}
        onFocus={() => record("trigger-focus", { name })}
        onBlur={() => record("trigger-blur", { name })}
      >
        {name} trigger
      </Trigger>
      <Portal>
        <Positioner>
          <Popup style={styles.popup}>{name} content</Popup>
        </Positioner>
      </Portal>
    </Root>
  );
}

export default function App() {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    record("app-state", { state: AppState.currentState });
    const change = AppState.addEventListener("change", (state) => record("app-state", { state }));
    const focus =
      Platform.OS === "android"
        ? AppState.addEventListener("focus", () => record("window-focus"))
        : null;
    const blur =
      Platform.OS === "android"
        ? AppState.addEventListener("blur", () => record("window-blur"))
        : null;
    const announcement =
      Platform.OS === "ios"
        ? AccessibilityInfo.addEventListener("announcementFinished", (event) =>
            record("announcement-finished", event),
          )
        : null;
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) =>
      record("screen-reader", { enabled }),
    );
    return () => {
      change.remove();
      focus?.remove();
      blur?.remove();
      announcement?.remove();
    };
  }, []);

  return (
    <PortalHost>
      <View style={styles.scene}>
        <Toast.Provider toastManager={toastManager} timeout={0}>
          <AddToast>Add ordinary toast</AddToast>
          <Dialog.Root>
            <Dialog.Trigger style={styles.control}>Open announcement dialog</Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Popup style={styles.popup}>
                <Dialog.Title>Announcement dialog</Dialog.Title>
                <AddToast priority="high">Add urgent toast</AddToast>
                <Dialog.Close style={styles.control}>Close dialog</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
          <TextInput
            accessibilityLabel="Keyboard origin"
            testID="keyboard-origin"
            showSoftInputOnFocus={false}
            style={styles.control}
            onFocus={() => record("origin-focus")}
            onBlur={() => record("origin-blur")}
            onKeyPress={(event) => record("origin-key", { key: event.nativeEvent.key })}
          />
          <Text testID="scroll-offset">Horizontal scroll offset {offset}</Text>
          <ScrollView
            horizontal
            style={styles.scroller}
            scrollEventThrottle={32}
            onScroll={(event) => setOffset(Math.round(event.nativeEvent.contentOffset.x))}
          >
            <View style={styles.scrollContent}>
              <ToastStack />
            </View>
          </ScrollView>
        </Toast.Provider>
        <HoverOverlay parts={Tooltip} name="Tooltip" />
        <HoverOverlay parts={PreviewCard} name="Preview card" href="#" />
      </View>
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  scene: { flex: 1, gap: 12, padding: 28, paddingTop: 76 },
  control: { minHeight: 36, padding: 8, backgroundColor: "#e6eaf3" },
  scroller: { flexGrow: 0, minHeight: 154, backgroundColor: "#ebedf1" },
  scrollContent: { width: 720, minHeight: 150 },
  toast: { width: 260, minHeight: 74, padding: 10, backgroundColor: "#bfe3d5" },
  swiping: { backgroundColor: "#f1ce8d" },
  popup: { backgroundColor: "#fff", padding: 12, gap: 8 },
});
