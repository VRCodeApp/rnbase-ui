import * as React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
  type LayoutRectangle,
  type TextInputSelectionChangeEventData,
  type NativeSyntheticEvent,
} from "react-native";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";

type Mode = "content" | "crossing" | "left" | "right";
type TouchPhase = "start" | "move" | "end" | "cancel";
type Reading = {
  popup?: LayoutRectangle;
  viewport?: LayoutRectangle;
  open: boolean;
  areaSwiping: boolean;
  popupSwiping: boolean;
  backdropSwiping: boolean;
  peakX: number;
  peakY: number;
  peakProgress: number;
  peakHeight: number;
  touches: Array<{ at: string; phase: TouchPhase; x: number; y: number }>;
  selections: Array<{ at: string; start: number; end: number }>;
  requests: Array<{ open: boolean; reason: string }>;
  activations: Array<{ at: string; source: string }>;
};

const sampleText = "alpha bravo charlie delta echo";
const multiText = "alpha bravo charlie\ndelta echo foxtrot\ngolf hotel india";

function freshReading(open: boolean): Reading {
  return {
    open,
    areaSwiping: false,
    popupSwiping: false,
    backdropSwiping: false,
    peakX: 0,
    peakY: 0,
    peakProgress: 0,
    peakHeight: 0,
    touches: [],
    selections: [],
    requests: [],
    activations: [],
  };
}

function Button({ id, children, onPress }: { id: string; children: string; onPress: () => void }) {
  return (
    <Pressable testID={id} accessibilityRole="button" onPress={onPress} style={styles.button}>
      <Text style={styles.buttonText}>{children}</Text>
    </Pressable>
  );
}

function RecordedPopup({
  host,
  state,
  reading,
}: {
  host: React.ComponentPropsWithRef<typeof View>;
  state: Drawer.Popup.State;
  reading: Reading;
}) {
  const transform = StyleSheet.flatten(host.style)?.transform;
  React.useLayoutEffect(() => {
    reading.open = state.open;
    reading.popupSwiping ||= state.swiping;
    if (!Array.isArray(transform)) return;
    for (const step of transform) {
      if ("translateX" in step && typeof step.translateX === "number") {
        reading.peakX = Math.max(reading.peakX, Math.abs(step.translateX));
      }
      if ("translateY" in step && typeof step.translateY === "number") {
        reading.peakY = Math.max(reading.peakY, Math.abs(step.translateY));
      }
    }
  }, [reading, state.open, state.swiping, transform]);
  return <View {...host} />;
}

export default function App() {
  const [mode, setMode] = React.useState<Mode>("content");
  const [open, setOpen] = React.useState(true);
  const [sample, setSample] = React.useState("No steps recorded");
  const reading = React.useRef(freshReading(true));
  const content = mode === "content" || mode === "crossing";

  function modeChange(next: Mode) {
    const nextOpen = next === "content" || next === "crossing";
    reading.current = freshReading(nextOpen);
    setMode(next);
    setOpen(nextOpen);
  }

  function publish(at: string) {
    const trace = JSON.stringify({ at, mode, ...reading.current });
    console.log("DRAWER_IOS_OWNERSHIP", trace);
    setSample(trace);
  }

  function recordTouch(at: string, phase: TouchPhase) {
    return (event: GestureResponderEvent) => {
      const { pageX, pageY } = event.nativeEvent;
      reading.current.touches.push({ at, phase, x: pageX, y: pageY });
    };
  }

  function touchProps(at: string) {
    return {
      onTouchStart: recordTouch(at, "start"),
      onTouchMove: recordTouch(at, "move"),
      onTouchEnd: recordTouch(at, "end"),
      onTouchCancel: recordTouch(at, "cancel"),
    };
  }

  function recordSelection(at: string) {
    return (event: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
      reading.current.selections.push({ at, ...event.nativeEvent.selection });
      console.log("DRAWER_IOS_SELECTION", JSON.stringify({ at, ...event.nativeEvent.selection }));
    };
  }

  return (
    <PortalHost style={styles.app}>
      <View style={styles.app} testID="underlay" {...touchProps("underlay")}>
        <View style={styles.bar}>
          <Button id="mode-content" onPress={() => modeChange("content")}>
            Fields
          </Button>
          <Button id="mode-left" onPress={() => modeChange("left")}>
            Left
          </Button>
          <Button id="mode-right" onPress={() => modeChange("right")}>
            Right
          </Button>
          <Button id="mode-crossing" onPress={() => modeChange("crossing")}>
            Cross
          </Button>
          <Button id="read" onPress={() => publish("outside read")}>
            Read
          </Button>
        </View>
        <Pressable
          accessibilityRole="button"
          testID="outside-action"
          style={styles.outsideAction}
          onPress={(event) =>
            reading.current.activations.push({
              at: "outside-action",
              source: "touches" in event.nativeEvent ? "touch-event" : "non-touch-event",
            })
          }
        >
          <Text>Outside action</Text>
        </Pressable>
        <View
          testID="outside-surface"
          collapsable={false}
          style={styles.outsideSurface}
          {...touchProps("outside-surface")}
        />
        <Text testID="trace" accessibilityLabel={sample} style={styles.trace}>
          Trace
        </Text>
      </View>
      <Drawer.Provider>
        <Drawer.Indent
          pointerEvents="none"
          style={(state) => {
            reading.current.peakProgress = Math.max(
              reading.current.peakProgress,
              state.swipeProgress,
            );
            reading.current.peakHeight = Math.max(
              reading.current.peakHeight,
              state.frontmostHeight,
            );
            return styles.indent;
          }}
        />
        <Drawer.Root
          key={mode}
          open={open}
          modal={false}
          disablePointerDismissal={content}
          swipeDirection={content ? "down" : mode}
          onOpenChange={(next, details) => {
            reading.current.requests.push({ open: next, reason: details.reason });
            setOpen(next);
          }}
        >
          {!content && (
            <Drawer.SwipeArea
              testID="swipe-area"
              style={(state) => {
                reading.current.areaSwiping ||= state.swiping;
                return styles.swipeArea;
              }}
              {...touchProps("swipe-area")}
            />
          )}
          <Drawer.Portal keepMounted>
            {!content && (
              <Drawer.Backdrop
                pointerEvents="none"
                style={(state) => {
                  reading.current.backdropSwiping ||= state.swipeProgress > 0;
                  return styles.backdrop;
                }}
              />
            )}
            <Drawer.Viewport
              testID="viewport"
              render={
                mode === "crossing"
                  ? (host, state) => <View {...host} pointerEvents={state.open ? "auto" : "none"} />
                  : undefined
              }
              {...(mode === "crossing" ? touchProps("viewport") : undefined)}
              onLayout={({ nativeEvent }) => {
                reading.current.viewport = nativeEvent.layout;
              }}
            >
              <Drawer.Popup
                testID="drawer-popup"
                initialFocus={false}
                finalFocus={false}
                render={(host, state) => (
                  <RecordedPopup host={host} state={state} reading={reading.current} />
                )}
                onLayout={({ nativeEvent }) => {
                  reading.current.popup = nativeEvent.layout;
                }}
                style={
                  content
                    ? styles.popup
                    : [styles.horizontal, mode === "left" ? styles.left : styles.right]
                }
                {...touchProps("popup")}
              >
                <View style={styles.panelBar}>
                  <Button id="read-popup" onPress={() => publish("popup read")}>
                    Read panel
                  </Button>
                  {mode === "content" && (
                    <Button id="cross-from-panel" onPress={() => modeChange("crossing")}>
                      Cross mode
                    </Button>
                  )}
                  {!content && (
                    <Button id="close-panel" onPress={() => setOpen(false)}>
                      Close panel
                    </Button>
                  )}
                </View>
                <Drawer.Content style={styles.content}>
                  {content ? (
                    <>
                      <View
                        style={styles.drag}
                        testID="plain-drag"
                        collapsable={false}
                        {...touchProps("plain-drag")}
                      >
                        <Text>Drawer drag surface</Text>
                      </View>
                      <TextInput
                        testID="single"
                        accessibilityLabel="Single line"
                        defaultValue={sampleText}
                        returnKeyType="done"
                        style={styles.input}
                        onSelectionChange={recordSelection("single")}
                        {...touchProps("single")}
                      />
                      <TextInput
                        testID="multi"
                        accessibilityLabel="Multiline"
                        multiline
                        defaultValue={multiText}
                        style={[styles.input, styles.multi]}
                        onSelectionChange={recordSelection("multi")}
                        {...touchProps("multi")}
                      />
                      <Text selectable testID="selectable" style={styles.selectable}>
                        {sampleText}
                      </Text>
                    </>
                  ) : (
                    <Text>Horizontal panel</Text>
                  )}
                </Drawer.Content>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      </Drawer.Provider>
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: "#f3f1eb" },
  bar: { position: "absolute", top: 75, left: 12, right: 12, flexDirection: "row", gap: 5 },
  button: {
    backgroundColor: "#163748",
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  buttonText: { color: "white", fontSize: 15 },
  outsideAction: {
    position: "absolute",
    top: 142,
    left: 20,
    backgroundColor: "#dfecf4",
    padding: 10,
  },
  outsideSurface: { position: "absolute", top: 190, bottom: 0, left: 0, right: 0 },
  trace: { position: "absolute", top: 158, right: 26, color: "#12435a" },
  popup: {
    position: "absolute",
    top: 375,
    bottom: "auto",
    left: 16,
    right: 16,
    height: 375,
    padding: 12,
    borderWidth: 1,
    borderColor: "#056f8a",
    backgroundColor: "#ffffff",
  },
  horizontal: {
    position: "absolute",
    top: 365,
    bottom: "auto",
    height: 300,
    width: 200,
    padding: 12,
    borderWidth: 1,
    borderColor: "#056f8a",
    backgroundColor: "#ffffff",
  },
  left: { left: 0, right: "auto" },
  right: { right: 0, left: "auto" },
  panelBar: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  content: { paddingTop: 8 },
  drag: { height: 52, padding: 10, backgroundColor: "#daeaf0" },
  input: {
    marginTop: 8,
    height: 48,
    padding: 6,
    borderWidth: 1,
    borderColor: "#056f8a",
    fontSize: 24,
    color: "#172e40",
    backgroundColor: "#ffffff",
  },
  multi: { height: 90 },
  selectable: { marginTop: 10, fontSize: 23, color: "#163748", paddingVertical: 8 },
  swipeArea: {
    position: "absolute",
    top: 244,
    height: 66,
    left: 8,
    right: 8,
    backgroundColor: "#d0dde6",
  },
  backdrop: { backgroundColor: "rgba(20, 40, 65, 0.08)" },
  indent: { position: "absolute", width: 1, height: 1 },
});
