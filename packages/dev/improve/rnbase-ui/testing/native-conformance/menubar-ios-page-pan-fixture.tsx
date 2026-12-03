import * as React from "react";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { Menubar } from "@rnbase-ui/react/menubar";
import {
  NativeModules,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  findNodeHandle,
  useWindowDimensions,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";

type MenuName = "File" | "Edit";
type OffsetScope = "page" | MenuName;
type Options = { width: "Wide" | "Narrow" | "Nonmodal"; keepMounted: boolean };
type Trial = Options & { id: number };
type NativeView = React.ComponentRef<typeof View>;

function record(kind: string, data: Record<string, unknown>) {
  console.log("MENUBAR_PAGE_PAN", JSON.stringify({ kind, ...data }));
}

function observeTouch(scope: string) {
  function observe(phase: string) {
    return ({ nativeEvent }: GestureResponderEvent) => {
      const { pageX: x, pageY: y, timestamp, target, identifier } = nativeEvent;
      record("touch", { scope, phase, x, y, timestamp, target, identifier });
    };
  }
  return {
    onTouchStart: observe("start"),
    onTouchEnd: observe("end"),
    onTouchCancel: observe("cancel"),
  };
}

function measure(trial: number, name: string, view: NativeView | null) {
  if (!view) return;
  const tag = findNodeHandle(view);
  view.measureInWindow((x, y, width, height) =>
    record("rect", { trial, name, tag, x, y, width, height }),
  );
}

function Page({ trial }: { trial: Trial }) {
  const { width, height } = useWindowDimensions();
  const { id, width: mode, keepMounted } = trial;
  const fileWidth = mode === "Narrow" ? 240 : width - 10;
  const [open, setOpen] = React.useState({ File: false, Edit: false });
  const [offsets, setOffsets] = React.useState({ page: 0, File: 0, Edit: 0 });
  const bar = React.useRef<NativeView>(null);
  const blank = React.useRef<NativeView>(null);

  React.useEffect(() => {
    record("ready", { ...trial, viewportWidth: width, viewportHeight: height });
  }, [trial, width, height]);

  function scrollProps(scope: OffsetScope) {
    function offset(phase: string) {
      return ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
        const { y } = nativeEvent.contentOffset;
        setOffsets((previous) => ({ ...previous, [scope]: y }));
        record("offset", { trial: id, scope, phase, y });
      };
    }
    return {
      ...observeTouch(scope === "page" ? "page" : `${scope}-list`),
      scrollEventThrottle: 32,
      onScrollBeginDrag: offset("begin"),
      onScroll: offset("scroll"),
      onScrollEndDrag: offset("end"),
      onMomentumScrollEnd: offset("settled"),
    };
  }

  function menuProps(name: MenuName) {
    return {
      trial,
      name,
      width: name === "File" ? fileWidth : 240,
      scrollProps: scrollProps(name),
      onOpenChange(next: boolean, reason: string) {
        setOpen((previous) => ({ ...previous, [name]: next }));
        record("open-change", { trial: id, name, open: next, reason });
      },
    };
  }

  return (
    <>
      <Text pointerEvents="none" style={styles.status}>
        {`${mode} keep=${keepMounted} ${open.File ? "File" : open.Edit ? "Edit" : "closed"} page=${offsets.page.toFixed(2)} file=${offsets.File.toFixed(2)} edit=${offsets.Edit.toFixed(2)}`}
      </Text>
      <ScrollView
        testID="ordinary-page"
        style={styles.viewport}
        contentInsetAdjustmentBehavior="never"
        {...scrollProps("page")}
      >
        <View style={styles.lead}>
          <Menubar
            ref={bar}
            testID="menubar"
            modal={mode !== "Nonmodal"}
            style={styles.bar}
            onLayout={() => measure(id, "bar", bar.current)}
            {...observeTouch("bar")}
          >
            <TopMenu {...menuProps("File")} />
            <TopMenu {...menuProps("Edit")} />
            <View
              ref={blank}
              testID="blank"
              collapsable={false}
              style={styles.blank}
              onLayout={() => measure(id, "blank", blank.current)}
              {...observeTouch("blank")}
            />
          </Menubar>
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

function TopMenu({
  trial,
  name,
  width,
  onOpenChange,
  scrollProps,
}: {
  trial: Trial;
  name: MenuName;
  width: number;
  onOpenChange: (open: boolean, reason: string) => void;
  scrollProps: React.ComponentProps<typeof ScrollView>;
}) {
  const trigger = React.useRef<NativeView>(null);
  const positioner = React.useRef<NativeView>(null);
  const popup = React.useRef<NativeView>(null);
  const frameTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const first = name === "File" ? "Open" : "Copy";
  React.useEffect(() => () => clearTimeout(frameTimer.current), []);
  return (
    <Menu.Root
      onOpenChange={(open, details) => onOpenChange(open, details.reason)}
      onOpenChangeComplete={(open) => {
        record("open-complete", { trial: trial.id, name, open });
        clearTimeout(frameTimer.current);
        if (open) {
          // The positioner initially mounts at the host origin before anchor layout.
          frameTimer.current = setTimeout(() => {
            measure(trial.id, `${name}-positioner`, positioner.current);
            measure(trial.id, `${name}-popup`, popup.current);
          }, 200);
        }
      }}
    >
      <Menu.Trigger
        ref={trigger}
        testID={`${name}-trigger`}
        style={styles.trigger}
        onLayout={() => measure(trial.id, `${name}-trigger`, trigger.current)}
        {...observeTouch(`${name}-trigger`)}
      >
        {name}
      </Menu.Trigger>
      <Menu.Portal keepMounted={trial.keepMounted}>
        <Menu.Positioner ref={positioner} testID={`${name}-positioner`} style={{ width }}>
          <Menu.Popup
            ref={popup}
            testID={`${name}-popup`}
            style={styles.popup}
            {...observeTouch(`${name}-popup`)}
          >
            <ScrollView
              testID={`${name}-scroll`}
              style={styles.list}
              contentInsetAdjustmentBehavior="never"
              {...scrollProps}
            >
              {Array.from({ length: 20 }, (_, index) => (
                <Menu.Item key={index} style={styles.item}>
                  {index === 0 ? first : `${name} item ${index + 1}`}
                </Menu.Item>
              ))}
            </ScrollView>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

const modes: Options["width"][] = ["Wide", "Narrow", "Nonmodal"];
export default function App() {
  const [trial, setTrial] = React.useState<Trial>({ width: "Wide", keepMounted: false, id: 0 });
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
        {modes.flatMap((width) =>
          [false, true].map((keepMounted) => {
            const label = `${width} keep ${keepMounted ? "on" : "off"}`;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={label}
                key={label}
                style={styles.control}
                onPress={() => setTrial((current) => ({ width, keepMounted, id: current.id + 1 }))}
              >
                <Text>{label}</Text>
              </Pressable>
            );
          }),
        )}
      </View>
      <Page key={trial.id} trial={trial} />
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1, paddingTop: 66, backgroundColor: "#eef4fa" },
  toolbar: { height: 76, flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  control: {
    width: "31%",
    margin: 2,
    paddingVertical: 6,
    alignItems: "center",
    backgroundColor: "#d6e5f2",
  },
  status: { height: 30, paddingTop: 5, textAlign: "center", fontVariant: ["tabular-nums"] },
  viewport: { flex: 1 },
  lead: { paddingTop: 114, paddingBottom: 16, alignItems: "center" },
  bar: { width: 350, height: 50, flexDirection: "row", backgroundColor: "#b5cddd" },
  trigger: {
    width: 90,
    height: 50,
    backgroundColor: "#a4c9d2",
    alignItems: "center",
    justifyContent: "center",
  },
  blank: { flex: 1 },
  row: { height: 92, borderTopWidth: 1, borderColor: "#a9bac9", padding: 14 },
  popup: { backgroundColor: "#f8d783", borderWidth: 1, borderColor: "#83591e" },
  list: { height: 192 },
  item: { minHeight: 50, justifyContent: "center", padding: 12 },
});
