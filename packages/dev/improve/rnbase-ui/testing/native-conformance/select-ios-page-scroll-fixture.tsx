import * as React from "react";
import { PortalHost } from "@rnbase-ui/react/host";
import { Select } from "@rnbase-ui/react/select";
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
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";

const modes = ["Page", "Wide", "Narrow"] as const;
type Mode = (typeof modes)[number];
type NativeView = React.ComponentRef<typeof View>;

function record(kind: string, data: Record<string, unknown>) {
  console.log("SELECT_PAGE_SCROLL", JSON.stringify({ kind, ...data }));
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

function measure(name: string, view: NativeView | null) {
  view?.measureInWindow((x, y, width, height) => record("rect", { name, x, y, width, height }));
}

function Page({ mode, trial }: { mode: Mode; trial: number }) {
  const { width } = useWindowDimensions();
  const [open, setOpen] = React.useState(false);
  const [offset, setOffset] = React.useState(0);
  const y = React.useRef(0);
  const positioner = React.useRef<NativeView>(null);
  const trigger = React.useRef<NativeView>(null);

  React.useEffect(() => {
    record("ready", { mode, trial, y: y.current, viewportWidth: width });
  }, [mode, trial, width]);

  function scroll(phase: string, event: NativeSyntheticEvent<NativeScrollEvent>) {
    y.current = event.nativeEvent.contentOffset.y;
    setOffset(y.current);
    record("offset", { phase, y: y.current, open, mode, trial });
  }

  return (
    <>
      <Text pointerEvents="none" style={styles.status}>
        {`${mode} ${open ? "open" : "closed"}  y=${offset.toFixed(2)}`}
      </Text>
      <ScrollView
        testID="ordinary-page"
        style={styles.viewport}
        contentInsetAdjustmentBehavior="never"
        scrollEventThrottle={32}
        {...observeTouch("page")}
        onScroll={(event) => scroll("scroll", event)}
        onScrollBeginDrag={(event) => scroll("begin", event)}
        onScrollEndDrag={(event) => scroll("end", event)}
        onMomentumScrollBegin={(event) => scroll("momentum-begin", event)}
        onMomentumScrollEnd={(event) => scroll("momentum-end", event)}
      >
        <View style={styles.lead}>
          {mode === "Page" ? (
            <View style={styles.trigger} {...observeTouch("control-anchor")}>
              <Text>Plain anchor</Text>
            </View>
          ) : (
            <Select.Root
              modal
              onOpenChange={(next, details) => {
                setOpen(next);
                record("open-change", {
                  open: next,
                  reason: details.reason,
                  mode,
                  trial,
                  y: y.current,
                });
              }}
              onOpenChangeComplete={(next) => {
                record("open-complete", { open: next, mode, trial, y: y.current });
                if (next) {
                  measure("trigger", trigger.current);
                }
              }}
            >
              <Select.Trigger ref={trigger} style={styles.trigger} {...observeTouch("trigger")}>
                Open Select
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner
                  ref={positioner}
                  onLayout={() => measure("positioner", positioner.current)}
                  style={{ width: mode === "Wide" ? width - 10 : 240 }}
                >
                  <Select.Popup style={styles.popup} {...observeTouch("popup")}>
                    <Select.Item style={styles.item}>1</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          )}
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
    mode: "Page",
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
  control: { padding: 13, backgroundColor: "#d4e3f1" },
  status: { height: 30, paddingTop: 6, textAlign: "center", fontVariant: ["tabular-nums"] },
  viewport: { flex: 1 },
  lead: { paddingTop: 100, paddingBottom: 15, alignItems: "center" },
  trigger: {
    width: 136,
    height: 50,
    backgroundColor: "#a9ced9",
    alignItems: "center",
    justifyContent: "center",
  },
  row: { height: 92, borderTopWidth: 1, borderColor: "#a9bac9", padding: 14 },
  popup: { backgroundColor: "#f8d783", borderWidth: 1, borderColor: "#83591e" },
  item: { minHeight: 54, justifyContent: "center", padding: 12 },
});
