import * as React from "react";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  NativeModules,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

const trials = {
  top: { direction: "down", horizontal: false, offset: 0 },
  bottom: { direction: "up", horizontal: false, offset: 80 },
  left: { direction: "right", horizontal: true, offset: 0 },
  right: { direction: "left", horizontal: true, offset: 80 },
  "vertical-right": { direction: "right", horizontal: false, offset: 0 },
  "vertical-left": { direction: "left", horizontal: false, offset: 0 },
  "horizontal-down": { direction: "down", horizontal: true, offset: 0 },
  "horizontal-up": { direction: "up", horizontal: true, offset: 0 },
  "vertical-interior": { direction: "down", horizontal: false, offset: 30 },
  "horizontal-interior": { direction: "right", horizontal: true, offset: 30 },
  "horizontal-dismiss": { direction: "right", horizontal: false, offset: 20 },
} as const satisfies Record<
  string,
  { direction: Drawer.Root.Props["swipeDirection"]; horizontal: boolean; offset: number }
>;
type Trial = keyof typeof trials;

function log(trial: Trial, event: string, data: unknown) {
  console.log("DRAWER_RESPONDER_LAYOUT", JSON.stringify({ trial, event, data }));
}

function TrialDrawer({ trial }: { trial: Trial }) {
  const { direction, horizontal, offset } = trials[trial];
  const [open, setOpen] = React.useState(true);
  const { width, height } = useWindowDimensions();
  const initialOffset = React.useMemo(
    () => ({ x: horizontal ? offset : 0, y: horizontal ? 0 : offset }),
    [horizontal, offset],
  );
  return (
    <Drawer.Root
      open={open}
      modal={false}
      disablePointerDismissal
      swipeDirection={direction}
      onOpenChange={(next, details) => {
        log(trial, "open", { open: next, reason: details.reason });
        setOpen(next);
      }}
    >
      <Drawer.Portal keepMounted>
        <Drawer.Backdrop
          pointerEvents="none"
          render={(props, { swipeProgress }) => {
            log(trial, "backdrop", {
              swiping: "data-swiping" in props && props["data-swiping"] === "",
              swipeProgress,
            });
            return <View {...props} />;
          }}
        />
        <Drawer.Viewport>
          <Drawer.Popup
            initialFocus={false}
            finalFocus={false}
            onLayout={({ nativeEvent }) => log(trial, "popup-layout", nativeEvent.layout)}
            style={({ swiping, open: popupOpen }) => {
              log(trial, "popup", { swiping, open: popupOpen });
              return [
                styles.popup,
                {
                  left: (width - 200) / 2,
                  top: (height - 200) / 2,
                  bottom: undefined,
                  right: undefined,
                },
              ];
            }}
          >
            <Drawer.Content style={styles.scroll}>
              <ScrollView
                testID="drawer-scroll"
                horizontal={horizontal}
                contentOffset={initialOffset}
                bounces={false}
                onLayout={({ nativeEvent }) => log(trial, "scroll-layout", nativeEvent.layout)}
                onContentSizeChange={(width, height) =>
                  log(trial, "content-size", { width, height })
                }
                onScroll={({ nativeEvent }) =>
                  log(trial, "scroll", { ...nativeEvent.contentOffset })
                }
                onScrollBeginDrag={({ nativeEvent }) =>
                  log(trial, "scroll-start", { ...nativeEvent.contentOffset })
                }
                onTouchStart={({ nativeEvent }) =>
                  log(trial, "touch-start", { x: nativeEvent.pageX, y: nativeEvent.pageY })
                }
                onTouchEnd={({ nativeEvent }) =>
                  log(trial, "touch-end", { x: nativeEvent.pageX, y: nativeEvent.pageY })
                }
                onTouchCancel={() => log(trial, "touch-cancel", null)}
                scrollEventThrottle={16}
                style={styles.scroll}
              >
                <View
                  style={[
                    styles.content,
                    horizontal ? { width: 120, height: 40 } : { width: 40, height: 120 },
                  ]}
                />
              </ScrollView>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

export default function App() {
  const [selection, select] = React.useState<{ trial: Trial; generation: number }>();
  React.useEffect(() => {
    const runtime = globalThis as typeof globalThis & {
      nativeFabricUIManager?: unknown;
      HermesInternal?: unknown;
    };
    console.log(
      "DRAWER_RESPONDER_LAYOUT",
      JSON.stringify({
        event: "ready",
        value: {
          scriptURL: NativeModules.SourceCode.getConstants().scriptURL,
          fabric: Boolean(runtime.nativeFabricUIManager),
          hermes: Boolean(runtime.HermesInternal),
        },
      }),
    );
  }, []);
  return (
    <View style={styles.root}>
      <View style={styles.controls}>
        {(Object.keys(trials) as Trial[]).map((trial) => (
          <Pressable
            key={trial}
            testID={trial}
            accessibilityRole="button"
            onPress={() => {
              log(trial, "reset", null);
              select({ trial, generation: (selection?.generation ?? 0) + 1 });
            }}
            style={styles.control}
          >
            <Text>{trial}</Text>
          </Pressable>
        ))}
      </View>
      <PortalHost>
        {selection && <TrialDrawer key={selection.generation} trial={selection.trial} />}
      </PortalHost>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  controls: {
    position: "absolute",
    top: 90,
    left: 0,
    right: 0,
    zIndex: 2,
    flexDirection: "row",
    flexWrap: "wrap",
  },
  control: { padding: 8, backgroundColor: "#eee", margin: 2 },
  popup: {
    width: 200,
    height: 200,
    backgroundColor: "#ddeafe",
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { width: 40, height: 40, flexGrow: 0, flexShrink: 0 },
  content: { backgroundColor: "#5977af" },
});
