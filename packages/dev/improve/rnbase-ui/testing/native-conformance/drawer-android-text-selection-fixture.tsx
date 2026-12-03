import * as React from "react";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  findNodeHandle,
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
  console.log(
    "DRAWER_TEXT_SELECTION",
    JSON.stringify({ kind, jsTime: performance.now(), ...data }),
  );
}

function targetTag(target: unknown) {
  if (typeof target === "number") return target;
  if (target && typeof target === "object") {
    try {
      return findNodeHandle(target as View);
    } catch {
      return null;
    }
  }
  return null;
}

function observeContact(mode: Mode, scope: string) {
  function observe(phase: string) {
    return (event: GestureResponderEvent) => {
      const { pageX: x, pageY: y, timestamp, target } = event.nativeEvent;
      trace("touch", {
        mode,
        scope,
        phase,
        x,
        y,
        timestamp,
        nativeTarget: target,
        target: targetTag(event.target),
        currentTarget: targetTag(event.currentTarget),
        prevented: Boolean(event.defaultPrevented || event.isDefaultPrevented?.()),
      });
    };
  }
  return {
    onTouchStart: observe("start"),
    onTouchMove: observe("move"),
    onTouchEnd: observe("end"),
    onTouchCancel: observe("cancel"),
  };
}

function Panel({ mode, select }: { mode: Mode; select: (next: Mode) => void }) {
  return (
    <View testID="panel-content" {...observeContact(mode, "panel-content")}>
      <View style={styles.controls}>
        <Pressable
          testID="show-drawer"
          accessibilityRole="button"
          onPress={() => select("drawer")}
          style={styles.control}
        >
          <Text>Drawer</Text>
        </Pressable>
        <Pressable
          testID="show-plain"
          accessibilityRole="button"
          onPress={() => select("plain")}
          style={styles.control}
        >
          <Text>Plain</Text>
        </Pressable>
        <Text testID="mode">{mode}</Text>
      </View>
      <Text
        testID="paragraph"
        selectable
        selectionColor="#ffa000"
        style={styles.paragraph}
        {...observeContact(mode, "paragraph")}
        onTextLayout={({ nativeEvent }) => {
          trace("text-layout", {
            mode,
            lines: nativeEvent.lines.map(({ text, x, y, height, width }) => ({
              text,
              x,
              y,
              height,
              width,
            })),
          });
        }}
      >
        {paragraph}
      </Text>
      <View
        testID="plain-surface"
        style={styles.surface}
        {...observeContact(mode, "plain-surface")}
      >
        <Text pointerEvents="none">Plain surface</Text>
      </View>
      <TextInput
        testID="editable-control"
        defaultValue="alpha bravo charlie delta"
        showSoftInputOnFocus={false}
        selectionColor="#00baff"
        style={styles.input}
        onSelectionChange={({ nativeEvent }) =>
          trace("editable-range", { mode, ...nativeEvent.selection })
        }
        {...observeContact(mode, "editable-control")}
      />
    </View>
  );
}

export default function App() {
  const [mode, setMode] = React.useState<Mode>("drawer");
  function select(next: Mode) {
    trace("mode", { mode: next });
    setMode(next);
  }
  const contents = <Panel mode={mode} select={select} />;
  return (
    <PortalHost style={styles.app} {...observeContact(mode, "host")}>
      {mode === "plain" ? (
        <View testID="ordinary-panel" style={styles.panel} {...observeContact(mode, "plain-panel")}>
          {contents}
        </View>
      ) : (
        <Drawer.Root
          open
          swipeDirection="down"
          onOpenChange={(open, details) => trace("open-request", { open, reason: details.reason })}
        >
          <Drawer.Portal>
            <Drawer.Backdrop
              testID="backdrop"
              render={(host, state) => {
                trace("backdrop", {
                  swiping: host["data-swiping"] !== undefined,
                  progress: state.swipeProgress,
                });
                return <View {...host} />;
              }}
            />
            <Drawer.Viewport testID="viewport" {...observeContact(mode, "viewport")}>
              <Drawer.Popup
                testID="popup"
                initialFocus={false}
                style={styles.panel}
                {...observeContact(mode, "popup")}
                onLayout={({ nativeEvent }) => trace("popup-layout", { ...nativeEvent.layout })}
                render={(host, state) => {
                  const transform = StyleSheet.flatten(host.style)?.transform;
                  const y = Array.isArray(transform)
                    ? (transform.find((entry) => "translateY" in entry)?.translateY ?? 0)
                    : 0;
                  trace("popup", { y, swiping: state.swiping, open: state.open });
                  return <View {...host} />;
                }}
              >
                <Drawer.Content testID="content" {...observeContact(mode, "content")}>
                  {contents}
                </Drawer.Content>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: "#e7eaeb" },
  panel: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 412,
    paddingHorizontal: 18,
    paddingTop: 12,
    backgroundColor: "#fff",
  },
  controls: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 24 },
  control: { backgroundColor: "#e4edf1", paddingHorizontal: 14, paddingVertical: 8 },
  paragraph: {
    fontFamily: "monospace",
    fontSize: 22,
    lineHeight: 35,
    color: "#172024",
    backgroundColor: "#fff",
  },
  surface: {
    backgroundColor: "#d5e5ea",
    marginTop: 46,
    height: 76,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  input: {
    fontFamily: "monospace",
    fontSize: 18,
    borderWidth: 1,
    borderColor: "#7f979c",
    marginTop: 14,
    paddingHorizontal: 8,
    height: 42,
  },
});
