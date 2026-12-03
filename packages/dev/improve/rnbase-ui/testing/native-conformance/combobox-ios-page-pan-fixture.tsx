import * as React from "react";
import { Combobox } from "@rnbase-ui/react/combobox";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  NativeModules,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextInput,
} from "react-native";

const modes = ["Wide", "Narrow", "Nonmodal", "List", "List240", "Closed"] as const;
type Mode = (typeof modes)[number];
const apples = ["Apple"];
const options = Array.from({ length: 20 }, (_, index) => `Fruit ${index + 1}`);

function record(kind: string, data: Record<string, unknown>) {
  console.log("COMBOBOX_PAGE_PAN", JSON.stringify({ kind, ...data }));
}

function observeTouch(scope: string) {
  function observe(phase: string) {
    return ({ nativeEvent }: GestureResponderEvent) => {
      const { pageX: x, pageY: y, timestamp, target } = nativeEvent;
      record("touch", { scope, phase, x, y, timestamp, target });
    };
  }
  return {
    onTouchStart: observe("start"),
    onTouchEnd: observe("end"),
    onTouchCancel: observe("cancel"),
  };
}

function Page({ mode, trial }: { mode: Mode; trial: number }) {
  const { width, height } = useWindowDimensions();
  const [open, setOpen] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const [pageOffset, setPageOffset] = React.useState(0);
  const [listOffset, setListOffset] = React.useState(0);
  const offsets = React.useRef({ page: 0, list: 0 });
  const trigger = React.useRef<React.ComponentRef<typeof View>>(null);
  const editor = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const positioner = React.useRef<React.ComponentRef<typeof View>>(null);
  const scrollableList = mode === "List" || mode === "List240";
  const items = scrollableList ? options : apples;

  React.useEffect(() => {
    record("ready", { mode, trial, viewportWidth: width, viewportHeight: height });
  }, [mode, trial, width, height]);

  function measure(name: string, view: typeof editor.current | typeof trigger.current) {
    view?.measureInWindow((x, y, width, height) =>
      record("rect", { mode, trial, name, x, y, width, height }),
    );
  }

  function scroll(
    scope: "page" | "list",
    phase: string,
    event: NativeSyntheticEvent<NativeScrollEvent>,
  ) {
    const y = event.nativeEvent.contentOffset.y;
    offsets.current[scope] = y;
    if (scope === "page") setPageOffset(y);
    else setListOffset(y);
    record("offset", { mode, trial, scope, phase, y, open });
  }

  function scrollProps(scope: "page" | "list") {
    return {
      scrollEventThrottle: 32,
      ...observeTouch(scope),
      onScrollBeginDrag: (event: NativeSyntheticEvent<NativeScrollEvent>) =>
        scroll(scope, "begin", event),
      onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => scroll(scope, "scroll", event),
      onScrollEndDrag: (event: NativeSyntheticEvent<NativeScrollEvent>) =>
        scroll(scope, "end", event),
      onMomentumScrollEnd: (event: NativeSyntheticEvent<NativeScrollEvent>) =>
        scroll(scope, "settled", event),
    };
  }

  function focus(value: boolean) {
    setFocused(value);
    record("focus", { mode, trial, focused: value, open });
  }

  return (
    <>
      <Text pointerEvents="none" style={styles.status}>
        {`${mode} ${open ? "open" : "closed"} page=${pageOffset.toFixed(2)} list=${listOffset.toFixed(2)} editor=${focused ? "focused" : "idle"}`}
      </Text>
      <ScrollView
        testID="ordinary-page"
        style={styles.viewport}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="always"
        {...scrollProps("page")}
      >
        <View style={styles.lead}>
          <Combobox.Root
            modal={mode !== "Nonmodal"}
            openOnInputClick={mode !== "Closed"}
            items={items}
            onOpenChange={(next, details) => {
              setOpen(next);
              if (next) {
                offsets.current.list = 0;
                setListOffset(0);
              }
              record("open-change", {
                mode,
                trial,
                open: next,
                reason: details.reason,
                ...offsets.current,
              });
            }}
            onOpenChangeComplete={(next) => {
              record("open-complete", { mode, trial, open: next, ...offsets.current });
              if (next) {
                measure("trigger", trigger.current);
                measure("editor", editor.current);
                measure("positioner", positioner.current);
              }
            }}
            onInputValueChange={(value, details) =>
              record("input", { mode, trial, value, reason: details.reason })
            }
          >
            <Combobox.Trigger
              ref={trigger}
              testID="trigger"
              style={styles.trigger}
              onLayout={() => measure("trigger", trigger.current)}
              {...observeTouch("trigger")}
            >
              Open Combobox
            </Combobox.Trigger>
            <Combobox.Input
              ref={editor}
              testID="editor"
              placeholder="Editor"
              style={styles.editor}
              onLayout={() => measure("editor", editor.current)}
              onFocus={() => focus(true)}
              onBlur={() => focus(false)}
              {...observeTouch("editor")}
            />
            <Combobox.Portal>
              <Combobox.Positioner
                ref={positioner}
                testID="positioner"
                style={{ width: mode === "Narrow" || mode === "List240" ? 240 : width - 10 }}
                onLayout={({ nativeEvent }: LayoutChangeEvent) => {
                  record("positioner-layout", { mode, trial, ...nativeEvent.layout });
                  measure("positioner", positioner.current);
                }}
              >
                <Combobox.Popup style={styles.popup} {...observeTouch("popup")}>
                  <Combobox.List
                    render={
                      scrollableList ? (
                        <ScrollView style={styles.list} {...scrollProps("list")} />
                      ) : undefined
                    }
                  >
                    {items.map((item) => (
                      <Combobox.Item key={item} value={item} style={styles.item}>
                        {item}
                      </Combobox.Item>
                    ))}
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>
        </View>
        {Array.from({ length: 36 }, (_, index) => (
          <View key={index} style={styles.row}>
            <Text>Page row {index + 1}</Text>
          </View>
        ))}
      </ScrollView>
    </>
  );
}

export default function App() {
  const [{ mode, trial }, setTrial] = React.useState<{ mode: Mode; trial: number }>({
    mode: "Wide",
    trial: 0,
  });
  React.useEffect(() => {
    record("runtime", {
      scriptURL: NativeModules.SourceCode.getConstants().scriptURL,
      reactNative: Platform.constants.reactNativeVersion,
      fabric: Boolean(Reflect.get(globalThis, "nativeFabricUIManager")),
    });
  }, []);
  return (
    <PortalHost style={styles.host} {...observeTouch("host")}>
      <View style={styles.toolbar}>
        {modes.map((value) => (
          <Pressable
            accessibilityRole="button"
            key={value}
            style={styles.control}
            onPress={() => setTrial((current) => ({ mode: value, trial: current.trial + 1 }))}
          >
            <Text>{value}</Text>
          </Pressable>
        ))}
      </View>
      <Page key={trial} mode={mode} trial={trial} />
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1, paddingTop: 84, backgroundColor: "#ecf2fa" },
  toolbar: { height: 48, flexDirection: "row", justifyContent: "space-evenly" },
  control: { paddingVertical: 12, paddingHorizontal: 7, backgroundColor: "#d4e3f1" },
  status: { height: 34, paddingTop: 8, textAlign: "center", fontVariant: ["tabular-nums"] },
  viewport: { flex: 1 },
  lead: { paddingTop: 74, paddingBottom: 16, alignItems: "center", gap: 14 },
  trigger: {
    width: 136,
    height: 50,
    backgroundColor: "#a9ced9",
    alignItems: "center",
    justifyContent: "center",
  },
  editor: { width: 136, height: 50, borderWidth: 1, borderColor: "#407686", paddingHorizontal: 8 },
  row: { height: 92, borderTopWidth: 1, borderColor: "#a9bac9", padding: 14 },
  popup: { backgroundColor: "#f8d783", borderWidth: 1, borderColor: "#83591e" },
  list: { height: 192 },
  item: { minHeight: 50, justifyContent: "center", padding: 12 },
});
