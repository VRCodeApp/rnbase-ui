import * as React from "react";
import {
  Dimensions,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type HostInstance,
  type LayoutRectangle,
} from "react-native";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";

type Mode = "resize" | "inset" | "overlap" | "control" | "nested" | "exit";
type Publish = (sample: object) => void;
type Rect = [number, number, number, number];

function measure(host: Pick<HostInstance, "measureInWindow"> | null | undefined) {
  return new Promise<Rect | null>((resolve) => {
    if (!host) resolve(null);
    else host.measureInWindow((x, y, width, height) => resolve([x, y, width, height]));
  });
}

function Button({ id, onPress, children }: { id: string; onPress: () => void; children: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} testID={id} style={styles.button}>
      <Text>{children}</Text>
    </Pressable>
  );
}

function KeyboardDrawer({ mode, publish }: { mode: Mode; publish: Publish }) {
  const window = useWindowDimensions();
  const [keyboardTop, setKeyboardTop] = React.useState<number>();
  const scroller = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lower = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const upper = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const reading = React.useRef({
    offset: 0,
    contentHeight: 0,
    value: "",
    commands: [] as object[],
    touches: [] as Array<{ phase: string; t: number; x: number; y: number }>,
    focusEvents: [] as Array<{ phase: string; t: number }>,
    viewport: null as LayoutRectangle | null,
  });
  const timeouts = React.useRef<ReturnType<typeof setTimeout>[]>([]);
  const report = React.useCallback(
    (reason: string, requestedAt?: number) => {
      const field = TextInput.State.currentlyFocusedInput();
      const startedAt = performance.now();
      const snapshot = {
        reason,
        t: Math.round(startedAt),
        requestedAt,
        focused:
          field && field === upper.current
            ? "upper"
            : field && field === lower.current
              ? "lower"
              : "none",
        keyboard: Keyboard.metrics() ?? null,
        window: Dimensions.get("window"),
        screen: Dimensions.get("screen"),
        viewport: reading.current.viewport,
        offset: reading.current.offset,
        contentHeight: reading.current.contentHeight,
        commands: [...reading.current.commands],
        touches: [...reading.current.touches],
        focusEvents: [...reading.current.focusEvents],
        value: reading.current.value,
      };
      void Promise.all([measure(scroller.current?.getNativeScrollRef()), measure(field)]).then(
        ([container, activeField]) => publish({ mode, ...snapshot, container, activeField }),
      );
    },
    [mode, publish],
  );
  const capture = React.useCallback(
    (reason: string) => {
      const requestedAt = Math.round(performance.now());
      report(reason, requestedAt);
      for (const delay of [32, 120, 420]) {
        timeouts.current.push(setTimeout(() => report(`${reason}+${delay}`, requestedAt), delay));
      }
    },
    [report],
  );
  const bindScroll = React.useCallback((instance: React.ComponentRef<typeof ScrollView> | null) => {
    scroller.current = instance;
    if (!instance) return;
    const nativeScrollTo = instance.scrollTo;
    const observedScrollTo: typeof nativeScrollTo = (options, x, animated) => {
      reading.current.commands.push({ t: Math.round(performance.now()), options, x, animated });
      nativeScrollTo.call(instance, options, x, animated);
    };
    Object.assign(instance, { scrollTo: observedScrollTo });
    return () => {
      Object.assign(instance, { scrollTo: nativeScrollTo });
      if (scroller.current === instance) scroller.current = null;
    };
  }, []);

  function recordTouch(phase: string) {
    return (event: GestureResponderEvent) => {
      const { pageX: x, pageY: y } = event.nativeEvent;
      reading.current.touches.push({ phase, t: Math.round(performance.now()), x, y });
    };
  }

  function focusChange(phase: string) {
    return () => {
      reading.current.focusEvents.push({ phase, t: Math.round(performance.now()) });
      capture(phase);
    };
  }

  React.useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (event) => {
      if (mode === "inset") setKeyboardTop(event.endCoordinates.screenY);
      capture("keyboardDidShow");
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      if (mode === "inset") setKeyboardTop(undefined);
      capture("keyboardDidHide");
    });
    return () => {
      show.remove();
      hide.remove();
      timeouts.current.forEach(clearTimeout);
    };
  }, [capture, mode]);

  const availableHeight = Math.min(window.height, keyboardTop ?? window.height);
  const foreground =
    mode === "resize" || mode === "inset"
      ? { height: Math.min(440, availableHeight - 100) }
      : ({ top: 172, bottom: "auto", height: 610 } as const);
  const body = (
    <Drawer.Portal>
      <Drawer.Viewport
        style={mode === "inset" ? { bottom: window.height - availableHeight } : undefined}
        onLayout={(event) => {
          reading.current.viewport = event.nativeEvent.layout;
          capture("viewport-layout");
        }}
      >
        <Drawer.Popup initialFocus={false} style={[styles.popup, foreground]}>
          <View style={styles.row}>
            <Button id="focus-lower" onPress={() => lower.current?.focus()}>
              Focus lower
            </Button>
            <Button id="read-ime" onPress={() => report("read-ime")}>
              Read IME
            </Button>
            <Button id="hide-ime" onPress={() => Keyboard.dismiss()}>
              Hide IME
            </Button>
          </View>
          <Drawer.Content
            render={
              <ScrollView
                ref={bindScroll}
                testID="ime-scroll"
                style={styles.flex}
                contentContainerStyle={{ paddingBottom: 20 }}
                onScroll={(event) => {
                  reading.current.offset = event.nativeEvent.contentOffset.y;
                }}
                onContentSizeChange={(_width, height) => {
                  reading.current.contentHeight = height;
                }}
                onLayout={() => capture("scroll-layout")}
              />
            }
          >
            <TextInput
              ref={upper}
              accessibilityLabel="Upper field"
              testID="upper"
              onFocus={focusChange("upper-focus")}
              onBlur={focusChange("upper-blur")}
              onTouchStart={recordTouch("upper-start")}
              onTouchEnd={recordTouch("upper-end")}
              onTouchCancel={recordTouch("upper-cancel")}
              style={styles.field}
            />
            <View style={{ height: 355 }} />
            <TextInput
              ref={lower}
              accessibilityLabel="Lower field"
              testID="lower"
              onFocus={focusChange("lower-focus")}
              onBlur={focusChange("lower-blur")}
              onChangeText={(value) => {
                reading.current.value = value;
              }}
              style={styles.field}
            />
            <View style={{ height: 22 }} />
          </Drawer.Content>
        </Drawer.Popup>
      </Drawer.Viewport>
    </Drawer.Portal>
  );
  return (
    <Drawer.Root defaultOpen modal={false} disablePointerDismissal>
      {mode === "control" ? (
        body
      ) : (
        <Drawer.VirtualKeyboardProvider>{body}</Drawer.VirtualKeyboardProvider>
      )}
    </Drawer.Root>
  );
}

type GestureReading = {
  vertical: number;
  horizontal: number;
  peak: number;
  starts: Array<{ name: string; x: number; y: number; t: number }>;
  requests: Array<{ owner: string; open: boolean; reason: string }>;
};

function NestedDrawer({ publish }: { publish: Publish }) {
  const trace = React.useRef<GestureReading>({
    vertical: 0,
    horizontal: 0,
    peak: 0,
    starts: [],
    requests: [],
  }).current;
  const [parent, setParent] = React.useState(true);
  const [child, setChild] = React.useState(false);
  function listen(owner: string, setter: React.Dispatch<React.SetStateAction<boolean>>) {
    return (open: boolean, details: Drawer.Root.ChangeEventDetails) => {
      trace.requests.push({ owner, open, reason: details.reason });
      setter(open);
    };
  }
  function read() {
    publish({ mode: "nested", reason: "read-gestures", parent, child, ...trace });
  }
  function start(name: string) {
    return (event: GestureResponderEvent) => {
      const { pageX: x, pageY: y, timestamp: t } = event.nativeEvent;
      trace.starts.push({ name, x, y, t });
    };
  }
  return (
    <Drawer.Root
      open={parent}
      modal={false}
      disablePointerDismissal
      onOpenChange={listen("parent", setParent)}
    >
      <View style={styles.externalControl}>
        <Button id="gesture-trace" onPress={read}>
          Read gesture
        </Button>
      </View>
      <Drawer.Portal>
        <Drawer.Viewport>
          <Drawer.Popup initialFocus={false} style={[styles.popup, { height: 480 }]}>
            <Drawer.Root
              open={child}
              modal={false}
              disablePointerDismissal
              onOpenChange={listen("child", setChild)}
            >
              <Button id="open-child" onPress={() => setChild(true)}>
                Open child
              </Button>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup
                    initialFocus={false}
                    style={({ swiping }) => ({
                      ...styles.popup,
                      height: 300,
                      backgroundColor: swiping ? "#dbeafe" : "#fff4d6",
                    })}
                    render={(host, state) => {
                      const step = StyleSheet.flatten(host.style)?.transform;
                      if (state.swiping && Array.isArray(step)) {
                        for (const value of step) {
                          if ("translateY" in value && typeof value.translateY === "number") {
                            trace.peak = Math.max(trace.peak, value.translateY);
                          }
                        }
                      }
                      return <View {...host} />;
                    }}
                  >
                    <Button id="child-trace" onPress={read}>
                      Read child
                    </Button>
                    <Drawer.Content
                      render={
                        <ScrollView
                          testID="vertical-scroll"
                          style={styles.flex}
                          onTouchStart={start("vertical")}
                          onScroll={({ nativeEvent }) => {
                            trace.vertical = nativeEvent.contentOffset.y;
                          }}
                        />
                      }
                    >
                      <View testID="vertical-drag" collapsable={false} style={{ height: 86 }}>
                        <Text>Vertical drag region</Text>
                      </View>
                      <ScrollView
                        horizontal
                        testID="horizontal-scroll"
                        style={{ height: 74 }}
                        onTouchStart={start("horizontal")}
                        onScroll={({ nativeEvent }) => {
                          trace.horizontal = nativeEvent.contentOffset.x;
                        }}
                        scrollEventThrottle={16}
                      >
                        <View style={{ width: 1200, height: 74, backgroundColor: "#dbf4ff" }}>
                          <Text>Horizontal drag region</Text>
                        </View>
                      </ScrollView>
                      <View style={{ height: 400 }} />
                    </Drawer.Content>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function RetainedExit({ publish }: { publish: Publish }) {
  const [open, setOpen] = React.useState(true);
  const [width, setWidth] = React.useState(100);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const reading = React.useRef({
    width: 0,
    open: true,
    translation: 0,
    requests: [] as Array<{ open: boolean; reason: string; t: number; canceled: boolean }>,
    layouts: [] as Array<{ width: number; height: number; t: number }>,
  }).current;
  React.useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <Drawer.Root
      open={open}
      modal={false}
      disablePointerDismissal
      swipeDirection="right"
      onOpenChange={(next, details) => {
        const canceled = !next && reading.requests.length === 0;
        reading.requests.push({
          open: next,
          reason: details.reason,
          canceled,
          t: Math.round(performance.now()),
        });
        if (canceled) {
          details.cancel();
          return;
        }
        if (!next) details.preventUnmountOnClose();
        setOpen(next);
        if (!next) timer.current = setTimeout(() => setWidth(160), 100);
      }}
    >
      <View style={styles.externalControl}>
        <Button
          id="read-exit"
          onPress={() => publish({ mode: "exit", reason: "read-exit", ...reading })}
        >
          Read exit
        </Button>
      </View>
      <Drawer.Portal keepMounted>
        <Drawer.Viewport>
          <Drawer.Popup
            initialFocus={false}
            style={[styles.popup, { width, height: 230 }]}
            onLayout={({ nativeEvent }) => {
              reading.width = nativeEvent.layout.width;
              reading.layouts.push({
                width: nativeEvent.layout.width,
                height: nativeEvent.layout.height,
                t: Math.round(performance.now()),
              });
            }}
            render={(host, state) => {
              const steps = StyleSheet.flatten(host.style)?.transform;
              const position = Array.isArray(steps)
                ? steps.find((step) => "translateX" in step)
                : undefined;
              reading.open = state.open;
              reading.translation =
                typeof position?.translateX === "number" ? position.translateX : 0;
              return <View {...host} />;
            }}
          >
            <View
              testID="exit-drag"
              collapsable={false}
              style={{ flex: 1, backgroundColor: "#dbeafe" }}
            >
              <Text>Drag right</Text>
            </View>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

export default function App() {
  const [mode, setMode] = React.useState<Mode>("resize");
  const [summary, setSummary] = React.useState("Drawer Android ready");
  const publish = React.useCallback((sample: object) => {
    const json = JSON.stringify({ fabric: "nativeFabricUIManager" in globalThis, ...sample });
    console.info(`DRAWER_ANDROID ${json}`);
    setSummary(json);
  }, []);
  return (
    <View style={styles.page}>
      <PortalHost>
        {mode === "nested" ? (
          <NestedDrawer publish={publish} />
        ) : mode === "exit" ? (
          <RetainedExit publish={publish} />
        ) : (
          <KeyboardDrawer key={mode} mode={mode} publish={publish} />
        )}
      </PortalHost>
      <View pointerEvents="box-none" style={styles.tools}>
        <View style={styles.row}>
          {(["resize", "inset", "overlap", "control", "nested", "exit"] as const).map((next) => (
            <Button
              key={next}
              id={`mode-${next}`}
              onPress={() => {
                Keyboard.dismiss();
                setSummary("Drawer Android ready");
                setMode(next);
              }}
            >
              {next}
            </Button>
          ))}
        </View>
        <Text testID="reading" accessibilityLabel={summary} numberOfLines={1}>
          {summary}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1, backgroundColor: "#fff" },
  tools: { position: "absolute", top: 42, left: 0, right: 0, zIndex: 2 },
  externalControl: { marginTop: 105 },
  popup: { backgroundColor: "#f5f8ff" },
  row: { flexDirection: "row", flexWrap: "wrap" },
  button: { padding: 8, minHeight: 36 },
  field: { marginHorizontal: 12, height: 48, borderWidth: 1, backgroundColor: "#fff" },
});
