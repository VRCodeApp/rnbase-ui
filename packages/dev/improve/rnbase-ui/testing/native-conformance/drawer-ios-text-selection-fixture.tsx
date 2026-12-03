import * as React from "react";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  NativeModules,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
} from "react-native";

type Mode = "drawer" | "plain";

const paragraph = "alpha bravo charlie delta\necho foxtrot golf hotel\nindia juliet kilo lima";

function trace(kind: string, data: Record<string, unknown>) {
  console.log("DRAWER_IOS_TEXT", JSON.stringify({ kind, ...data }));
}

function observeTouch(scope: string) {
  function observe(phase: string) {
    return ({ nativeEvent }: GestureResponderEvent) => {
      const { pageX: x, pageY: y, timestamp } = nativeEvent;
      trace("touch", { scope, phase, x, y, timestamp });
    };
  }
  return {
    onTouchStart: observe("start"),
    onTouchEnd: observe("end"),
    onTouchCancel: observe("cancel"),
  };
}

function Panel({ mode, setMode }: { mode: Mode; setMode: (mode: Mode) => void }) {
  return (
    <>
      <View pointerEvents="none" style={styles.marker} />
      <View style={styles.controls}>
        <Pressable accessibilityRole="button" onPress={() => setMode("drawer")}>
          <Text>Drawer</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setMode("plain")}>
          <Text>Plain</Text>
        </Pressable>
        <Text>{mode === "drawer" ? "Drawer panel" : "Plain panel"}</Text>
      </View>
      <Text
        selectable
        selectionColor="#ffa000"
        testID="stock-paragraph"
        style={styles.paragraph}
        onTextLayout={({ nativeEvent }) =>
          trace("paragraph-layout", { mode, lines: nativeEvent.lines.map(({ text }) => text) })
        }
      >
        {paragraph}
      </Text>
      <View style={styles.surface} testID="ordinary-surface" {...observeTouch(`${mode}-surface`)}>
        <Text pointerEvents="none">Ordinary surface</Text>
      </View>
      <TextInput
        accessibilityLabel="Editable calibration"
        defaultValue="alpha bravo charlie delta"
        showSoftInputOnFocus={false}
        selectionColor="#ffa000"
        style={styles.editor}
        onSelectionChange={({ nativeEvent }) => trace("editable-range", nativeEvent.selection)}
      />
    </>
  );
}

export default function App() {
  const [mode, setMode] = React.useState<Mode>("drawer");
  const [open, setOpen] = React.useState(true);
  React.useEffect(() => {
    trace("runtime", {
      scriptURL: NativeModules.SourceCode.getConstants().scriptURL,
      reactNative: Platform.constants.reactNativeVersion,
      fabric: Boolean(Reflect.get(globalThis, "nativeFabricUIManager")),
    });
  }, []);
  const panel = <Panel mode={mode} setMode={setMode} />;
  return (
    <PortalHost style={styles.host}>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={styles.reopen}>
        <Text>Reopen drawer</Text>
      </Pressable>
      {mode === "plain" ? (
        <View style={styles.panel}>{panel}</View>
      ) : (
        <Drawer.Root
          open={open}
          swipeDirection="down"
          onOpenChange={(next, details) => {
            trace("open-change", { open: next, reason: details.reason });
            setOpen(next);
          }}
        >
          <Drawer.Portal>
            <Drawer.Backdrop
              render={(props, state) => {
                trace("backdrop", {
                  swiping: (props as Record<string, unknown>)["data-swiping"] !== undefined,
                  progress: state.swipeProgress,
                });
                return <View {...props} />;
              }}
            />
            <Drawer.Viewport {...observeTouch("viewport")}>
              <Drawer.Popup
                initialFocus={false}
                style={styles.panel}
                {...observeTouch("popup")}
                render={(props, state) => {
                  const transform = StyleSheet.flatten(props.style)?.transform;
                  const y = Array.isArray(transform)
                    ? (transform.find((entry) => "translateY" in entry)?.translateY ?? 0)
                    : 0;
                  trace("popup", { y, swiping: state.swiping, open: state.open });
                  return <View {...props} />;
                }}
              >
                <Drawer.Content>{panel}</Drawer.Content>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1, backgroundColor: "#e7eaeb" },
  reopen: { position: "absolute", top: 120, left: 24 },
  panel: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 440,
    paddingHorizontal: 18,
    backgroundColor: "#fff",
  },
  marker: { height: 5, backgroundColor: "#147c63" },
  controls: { flexDirection: "row", alignItems: "center", gap: 23, height: 48 },
  paragraph: { fontFamily: "Menlo", fontSize: 21, lineHeight: 33, color: "#172024" },
  surface: {
    height: 68,
    marginTop: 22,
    paddingHorizontal: 12,
    justifyContent: "center",
    backgroundColor: "#d5e5ea",
  },
  editor: {
    marginTop: 21,
    borderWidth: 1,
    borderColor: "#7f979c",
    padding: 9,
    fontFamily: "Menlo",
    fontSize: 21,
  },
});
