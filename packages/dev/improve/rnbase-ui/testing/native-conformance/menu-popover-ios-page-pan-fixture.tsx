import * as React from "react";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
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

function record(kind: string, data: Record<string, unknown>) {
  console.log("OVERLAY_PAGE_PAN", JSON.stringify({ kind, ...data }));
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

type Options = {
  family: "Menu" | "Popover";
  wide: boolean;
  keepMounted: boolean;
  modal: boolean;
  list: boolean;
  trial: number;
};

function Page(options: Options) {
  const { family, wide, keepMounted, modal, list, trial } = options;
  const { width, height } = useWindowDimensions();
  const [open, setOpen] = React.useState(false);
  const [pageOffset, setPageOffset] = React.useState(0);
  const [popupOffset, setPopupOffset] = React.useState(0);
  const offsets = React.useRef({ page: 0, list: 0 });
  const trigger = React.useRef<React.ComponentRef<typeof View>>(null);
  const positioner = React.useRef<React.ComponentRef<typeof View>>(null);
  const parts = family === "Menu" ? Menu : Popover;
  const popupWidth = wide ? width - 10 : 240;

  React.useEffect(() => {
    record("ready", { ...options, viewportWidth: width, viewportHeight: height });
  }, [options, width, height]);

  function measure(name: string, view: typeof trigger.current) {
    const tag = findNodeHandle(view);
    view?.measureInWindow((x, y, width, height) =>
      record("rect", { name, trial, tag, x, y, width, height }),
    );
  }

  function scrollProps(scope: "page" | "list") {
    function offset(phase: string) {
      return ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
        const y = nativeEvent.contentOffset.y;
        offsets.current[scope] = y;
        if (scope === "page") setPageOffset(y);
        else setPopupOffset(y);
        record("offset", { trial, scope, phase, y, open });
      };
    }
    return {
      ...observeTouch(scope),
      scrollEventThrottle: 32,
      onScrollBeginDrag: offset("begin"),
      onScroll: offset("scroll"),
      onScrollEndDrag: offset("end"),
      onMomentumScrollEnd: offset("settled"),
    };
  }

  const item =
    family === "Menu"
      ? (index: number) => (
          <Menu.Item key={index} style={styles.item}>
            Menu item {index + 1}
          </Menu.Item>
        )
      : (index: number) => (
          <Text key={index} style={styles.item}>
            Popover item {index + 1}
          </Text>
        );

  return (
    <>
      <Text pointerEvents="none" style={styles.status}>
        {`${family} ${popupWidth} keep=${keepMounted} ${open ? "open" : "closed"} page=${pageOffset.toFixed(2)} list=${popupOffset.toFixed(2)}`}
      </Text>
      <ScrollView
        testID="ordinary-page"
        style={styles.viewport}
        contentInsetAdjustmentBehavior="never"
        {...scrollProps("page")}
      >
        <View style={styles.lead}>
          <parts.Root
            modal={modal}
            onOpenChange={(next, details: { reason: string }) => {
              setOpen(next);
              record("open-change", {
                trial,
                open: next,
                reason: details.reason,
                ...offsets.current,
              });
            }}
            onOpenChangeComplete={(next: boolean) => {
              record("open-complete", { trial, open: next, ...offsets.current });
              if (next) {
                measure("trigger", trigger.current);
                measure("positioner", positioner.current);
              }
            }}
          >
            <parts.Trigger
              ref={trigger}
              testID="trigger"
              style={styles.trigger}
              onLayout={() => measure("trigger", trigger.current)}
              {...observeTouch("trigger")}
            >
              Open {family}
            </parts.Trigger>
            <parts.Portal keepMounted={keepMounted}>
              <parts.Positioner
                ref={positioner}
                testID="positioner"
                style={{ width: popupWidth }}
                onLayout={() => measure("positioner", positioner.current)}
              >
                <parts.Popup testID="popup" style={styles.popup} {...observeTouch("popup")}>
                  {list ? (
                    <ScrollView testID="popup-scroll" style={styles.list} {...scrollProps("list")}>
                      {Array.from({ length: 20 }, (_, index) => item(index))}
                    </ScrollView>
                  ) : (
                    item(0)
                  )}
                </parts.Popup>
              </parts.Positioner>
            </parts.Portal>
          </parts.Root>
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
  const [options, setOptions] = React.useState<Options>({
    family: "Menu",
    wide: true,
    keepMounted: false,
    modal: true,
    list: false,
    trial: 0,
  });
  React.useEffect(() => {
    record("runtime", {
      scriptURL: NativeModules.SourceCode.getConstants().scriptURL,
      reactNative: Platform.constants.reactNativeVersion,
      fabric: Boolean(Reflect.get(globalThis, "nativeFabricUIManager")),
    });
  }, []);
  const controls: [string, Partial<Options>][] = [
    ["Menu", { family: "Menu" }],
    ["Popover", { family: "Popover" }],
    ["Wide", { wide: true }],
    ["Narrow", { wide: false }],
    ["Keep off", { keepMounted: false }],
    ["Keep on", { keepMounted: true }],
    ["Modal", { modal: true }],
    ["Nonmodal", { modal: false }],
    ["Single", { list: false }],
    ["List", { list: true }],
    ["Reset", {}],
  ];
  return (
    <PortalHost style={styles.host} {...observeTouch("host")}>
      <View style={styles.toolbar}>
        {controls.map(([label, update]) => (
          <Pressable
            accessibilityRole="button"
            key={label}
            style={styles.control}
            onPress={() =>
              setOptions((current) => ({ ...current, ...update, trial: current.trial + 1 }))
            }
          >
            <Text>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Page key={options.trial} {...options} />
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1, paddingTop: 70, backgroundColor: "#ecf2fa" },
  toolbar: { height: 84, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-evenly" },
  control: { padding: 8, margin: 2, backgroundColor: "#d4e3f1" },
  status: { height: 30, paddingTop: 5, textAlign: "center", fontVariant: ["tabular-nums"] },
  viewport: { flex: 1 },
  lead: { paddingTop: 96, paddingBottom: 16, alignItems: "center" },
  trigger: {
    width: 136,
    height: 50,
    backgroundColor: "#a9ced9",
    alignItems: "center",
    justifyContent: "center",
  },
  row: { height: 92, borderTopWidth: 1, borderColor: "#a9bac9", padding: 14 },
  popup: { backgroundColor: "#f8d783", borderWidth: 1, borderColor: "#83591e" },
  list: { height: 192 },
  item: { minHeight: 50, justifyContent: "center", padding: 12 },
});
