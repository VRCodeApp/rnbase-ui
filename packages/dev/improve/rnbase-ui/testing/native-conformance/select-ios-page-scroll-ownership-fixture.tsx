import * as React from "react";
import { PortalHost } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";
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
  type NativeScrollEvent,
} from "react-native";

const cases = ["List", "Nonmodal", "Nested", "20 pt", "21 pt"] as const;
type Case = (typeof cases)[number];
type Host = React.ComponentRef<typeof View>;

function record(kind: string, data: Record<string, unknown>) {
  console.log("SELECT_PAGE_SCROLL", JSON.stringify({ kind, ...data }));
}

function measure(id: string, host: Host | null) {
  host?.measureInWindow((x, y, width, height) => record("rect", { id, x, y, width, height }));
}

function observeScroll(id: string) {
  function observe(phase: string) {
    return ({ nativeEvent }: { nativeEvent: unknown }) => {
      const { contentOffset } = nativeEvent as NativeScrollEvent;
      record("offset", { id, phase, y: contentOffset.y });
    };
  }
  return {
    onScroll: observe("scroll"),
    onScrollBeginDrag: observe("begin"),
    onScrollEndDrag: observe("end"),
    onMomentumScrollEnd: observe("momentum-end"),
    scrollEventThrottle: 32,
  };
}

function Rows() {
  return Array.from({ length: 32 }, (_, index) => (
    <Text key={index} style={styles.row}>
      Row {index + 1}
    </Text>
  ));
}

function Choices({ mode }: { mode: Case }) {
  const { width } = useWindowDimensions();
  const trigger = React.useRef<Host>(null);
  const positioner = React.useRef<Host>(null);
  const [open, setOpen] = React.useState(false);
  const gutter = mode === "20 pt" ? 20 : mode === "21 pt" ? 21 : 10;
  return (
    <Select.Root
      modal={mode !== "Nonmodal"}
      onOpenChange={(next, details) => {
        setOpen(next);
        record("open", { id: "select", open: next, reason: details.reason });
      }}
      onOpenChangeComplete={(next) => {
        record("complete", { id: "select", open: next });
        if (next) measure("trigger", trigger.current);
      }}
    >
      <Select.Trigger
        ref={trigger}
        style={styles.trigger}
        onClick={() => record("trigger-click", { previouslyOpen: open })}
      >
        Choose option
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner
          ref={positioner}
          style={{ width: width - gutter }}
          onLayout={() => measure("positioner", positioner.current)}
        >
          <Select.Popup style={styles.popup}>
            {mode === "List" ? (
              <Select.List style={styles.list} {...observeScroll("list")}>
                {Array.from({ length: 22 }, (_, index) => (
                  <Select.Item key={index} value={index} style={styles.item}>
                    {"Option " + (index + 1)}
                  </Select.Item>
                ))}
              </Select.List>
            ) : (
              <Select.Item style={styles.item}>Option 1</Select.Item>
            )}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

function NestedChoices() {
  const { width } = useWindowDimensions();
  return (
    <Popover.Root
      modal
      onOpenChange={(open, details) =>
        record("open", { id: "outer", open, reason: details.reason })
      }
    >
      <Popover.Trigger style={styles.trigger}>Open outer</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner style={{ width: width - 24 }}>
          <Popover.Popup style={styles.outer}>
            <ScrollView style={styles.viewport} {...observeScroll("outer")}>
              <View style={styles.nestedLead}>
                <Choices mode="Nested" />
              </View>
              <Rows />
            </ScrollView>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export default function App() {
  const [{ mode, trial }, setMode] = React.useState<{ mode: Case; trial: number }>({
    mode: "List",
    trial: 0,
  });
  React.useEffect(() => {
    record("runtime", {
      scriptURL: NativeModules.SourceCode.getConstants().scriptURL,
      reactNative: Platform.constants.reactNativeVersion,
      fabric: Boolean(Reflect.get(globalThis, "nativeFabricUIManager")),
    });
  }, []);
  React.useEffect(() => record("ready", { mode, trial, y: 0 }), [mode, trial]);
  return (
    <PortalHost style={styles.host}>
      <View style={styles.toolbar}>
        {cases.map((value) => (
          <Pressable
            accessibilityRole="button"
            key={value}
            style={styles.control}
            onPress={() => setMode((previous) => ({ mode: value, trial: previous.trial + 1 }))}
          >
            <Text>{value}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.status}>{mode} ready</Text>
      <ScrollView
        key={trial}
        style={styles.viewport}
        contentInsetAdjustmentBehavior="never"
        {...observeScroll("page")}
      >
        <View style={styles.lead}>
          {mode === "Nested" ? <NestedChoices /> : <Choices mode={mode} />}
        </View>
        <Rows />
      </ScrollView>
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1, paddingTop: 84, backgroundColor: "#ecf2fa" },
  toolbar: { height: 48, flexDirection: "row", justifyContent: "space-evenly" },
  control: { padding: 8, backgroundColor: "#d4e3f1", justifyContent: "center" },
  status: { height: 30, paddingTop: 6, textAlign: "center" },
  viewport: { flex: 1 },
  lead: { paddingTop: 100, paddingBottom: 15, alignItems: "center" },
  nestedLead: { paddingTop: 54, paddingBottom: 15, alignItems: "center" },
  trigger: {
    width: 136,
    height: 50,
    backgroundColor: "#a9ced9",
    alignItems: "center",
    justifyContent: "center",
  },
  row: { height: 92, borderTopWidth: 1, borderColor: "#a9bac9", padding: 14 },
  outer: { height: 275, backgroundColor: "#e2f3c8" },
  popup: { backgroundColor: "#f8d783", borderWidth: 1, borderColor: "#83591e" },
  list: { height: 150 },
  item: { minHeight: 54, justifyContent: "center", padding: 12 },
});
