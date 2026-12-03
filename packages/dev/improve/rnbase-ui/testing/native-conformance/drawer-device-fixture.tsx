import * as React from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type LayoutRectangle,
} from "react-native";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";

type Mode = "nested" | "threshold" | "ime";
type SheetReading = {
  layout?: LayoutRectangle;
  open?: boolean;
  swiping?: boolean;
  nestedOpen?: boolean;
  peakTranslation?: number;
  swipeProgress?: number;
  peakNestedProgress?: number;
  touches?: number;
};
type Trace = {
  sheets: Record<string, SheetReading>;
  requests: Array<{ owner: string; open: boolean; reason: string }>;
  areaPeak: boolean;
  keyboardEvents: string[];
  keyboard?: object;
};

function initialTrace(): Trace {
  return { sheets: {}, requests: [], areaPeak: false, keyboardEvents: [] };
}

function Control({ id, children, onPress }: { id: string; children: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" testID={id} onPress={onPress} style={{ padding: 9 }}>
      <Text>{children}</Text>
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
  reading: SheetReading;
}) {
  const transform = StyleSheet.flatten(host.style)?.transform;
  const translation = Array.isArray(transform)
    ? transform.reduce(
        (distance, step) =>
          "translateY" in step && typeof step.translateY === "number"
            ? Math.max(distance, Math.abs(step.translateY))
            : distance,
        0,
      )
    : 0;
  React.useLayoutEffect(() => {
    reading.open = state.open;
    reading.swiping = state.swiping;
    reading.nestedOpen = state.nestedDrawerOpen;
    reading.swipeProgress = state.swipeProgress;
    if (state.swiping)
      reading.peakTranslation = Math.max(reading.peakTranslation ?? 0, translation);
    reading.peakNestedProgress = Math.max(reading.peakNestedProgress ?? 0, state.swipeProgress);
  }, [reading, state, translation]);
  return <View {...host} />;
}

function Surface({
  name,
  height,
  color,
  trace,
  publish,
  children,
}: {
  name: string;
  height: number;
  color: string;
  trace: Trace;
  publish: () => void;
  children: React.ReactNode;
}) {
  const reading = (trace.sheets[name] ??= {});
  return (
    <Drawer.Popup
      testID={name}
      initialFocus={false}
      finalFocus={false}
      style={{ height, backgroundColor: color, borderTopWidth: 1 }}
      render={(host, state) => <RecordedPopup host={host} state={state} reading={reading} />}
      onLayout={({ nativeEvent }) => {
        if (nativeEvent.layout.height > 0) reading.layout = nativeEvent.layout;
      }}
    >
      <View
        testID={`${name}-drag`}
        collapsable={false}
        onTouchStart={() => {
          reading.touches = (reading.touches ?? 0) + 1;
        }}
        style={{ height: 69, padding: 8, flexDirection: "row", alignItems: "center" }}
      >
        {children}
        <Control id={`read-${name}`} onPress={publish}>
          Read sheet
        </Control>
      </View>
    </Drawer.Popup>
  );
}

function GestureDrawer({
  trace,
  nested,
  publish,
}: {
  trace: Trace;
  nested: boolean;
  publish: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [childOpen, setChildOpen] = React.useState(false);
  function listener(owner: string, set: React.Dispatch<React.SetStateAction<boolean>>) {
    return (next: boolean, details: Drawer.Root.ChangeEventDetails) => {
      trace.requests.push({ owner, open: next, reason: details.reason });
      set(next);
    };
  }
  return (
    <Drawer.Root open={open} onOpenChange={listener("parent", setOpen)} modal={false}>
      <Control id="open-parent" onPress={() => setOpen(true)}>
        {nested ? "Open parent" : "Prime 200pt measurement"}
      </Control>
      {!nested && (
        <Drawer.SwipeArea
          id="threshold-area"
          testID="threshold-area"
          style={({ swiping }) => {
            trace.areaPeak ||= swiping;
            return {
              position: "absolute",
              top: 320,
              left: 18,
              right: 18,
              height: 50,
              backgroundColor: "#dbeafe",
            };
          }}
        />
      )}
      <Drawer.Portal keepMounted>
        <Drawer.Viewport>
          <Surface
            name="parent"
            height={nested ? 480 : 200}
            color="#edf2ff"
            trace={trace}
            publish={publish}
          >
            <Drawer.Close testID="close-parent">
              <Text style={{ padding: 9 }}>Close parent</Text>
            </Drawer.Close>
            {nested && (
              <Drawer.Root
                open={childOpen}
                onOpenChange={listener("child", setChildOpen)}
                modal={false}
              >
                <Control id="open-child" onPress={() => setChildOpen(true)}>
                  Open child
                </Control>
                <Drawer.Portal keepMounted>
                  <Drawer.Viewport>
                    <Surface
                      name="child"
                      height={300}
                      color="#fff4d5"
                      trace={trace}
                      publish={publish}
                    >
                      <Drawer.Close testID="close-child">
                        <Text style={{ padding: 9 }}>Close child</Text>
                      </Drawer.Close>
                    </Surface>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.Root>
            )}
          </Surface>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function KeyboardDrawer({ trace, publish }: { trace: Trace; publish: () => void }) {
  const first = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const second = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const scroll = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offset = React.useRef(0);
  const contentHeight = React.useRef(0);

  const report = React.useCallback(
    (label: string) => {
      const focused = TextInput.State.currentlyFocusedInput();
      const active =
        focused === first.current ? "first" : focused === second.current ? "second" : "none";
      const metrics = Keyboard.metrics();
      function measure(
        host: { measureInWindow: React.ComponentRef<typeof TextInput>["measureInWindow"] } | null,
      ) {
        return new Promise<number[] | null>((resolve) => {
          if (!host) resolve(null);
          else host.measureInWindow((...bounds) => resolve(bounds.map(Math.round)));
        });
      }
      void Promise.all([
        measure(scroll.current?.getNativeScrollRef() ?? null),
        measure(focused ?? null),
      ]).then(([container, field]) => {
        trace.keyboard = {
          label,
          active,
          keyboardY: metrics?.screenY ?? null,
          container,
          field,
          offset: Math.round(offset.current),
          contentHeight: Math.round(contentHeight.current),
        };
        publish();
      });
    },
    [publish, trace],
  );

  React.useEffect(() => {
    const names = [
      "keyboardWillShow",
      "keyboardDidShow",
      "keyboardWillHide",
      "keyboardDidHide",
    ] as const;
    const listeners = names.map((name) =>
      Keyboard.addListener(name, (event) => {
        trace.keyboardEvents.push(`${name}:${Math.round(event.endCoordinates.screenY)}`);
        report(name);
      }),
    );
    return () => listeners.forEach((listener) => listener.remove());
  }, [report, trace]);

  return (
    <Drawer.Root defaultOpen modal={false}>
      <Drawer.VirtualKeyboardProvider>
        <Drawer.Portal>
          <Drawer.Viewport>
            <Drawer.Popup initialFocus={false} style={{ height: 590, backgroundColor: "#f8fafc" }}>
              <View style={{ flexDirection: "row" }}>
                <Control id="read-keyboard" onPress={() => report("measure")}>
                  Read fields
                </Control>
                <Control id="focus-lower" onPress={() => second.current?.focus()}>
                  Focus lower
                </Control>
                <Control id="hide-keyboard" onPress={Keyboard.dismiss}>
                  End editing
                </Control>
              </View>
              <Drawer.Content style={{ flex: 1 }}>
                <ScrollView
                  ref={scroll}
                  testID="ime-scroll"
                  style={{ flex: 1 }}
                  contentContainerStyle={{ paddingBottom: 20 }}
                  onScroll={(event) => {
                    offset.current = event.nativeEvent.contentOffset.y;
                  }}
                  onContentSizeChange={(_width, height) => {
                    contentHeight.current = height;
                  }}
                >
                  <TextInput
                    ref={first}
                    testID="first"
                    accessibilityLabel="First field"
                    placeholder="First field"
                    style={styles.input}
                  />
                  <View style={{ height: 320 }} />
                  <TextInput
                    ref={second}
                    testID="second"
                    accessibilityLabel="Lower field"
                    placeholder="Lower field"
                    style={styles.input}
                    multiline
                  />
                  <View style={{ height: 76 }} />
                </ScrollView>
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.VirtualKeyboardProvider>
    </Drawer.Root>
  );
}

const styles = StyleSheet.create({
  input: { height: 48, backgroundColor: "#eef2ff", borderWidth: 1, marginHorizontal: 10 },
});

export default function DrawerDeviceFixture() {
  const [mode, setMode] = React.useState<Mode>("nested");
  const [summary, setSummary] = React.useState("No readings");
  const current = React.useRef(initialTrace());
  const publish = React.useCallback(() => {
    setSummary(
      JSON.stringify({ fabric: "nativeFabricUIManager" in globalThis, ...current.current }),
    );
  }, []);
  function show(next: Mode) {
    Keyboard.dismiss();
    current.current = initialTrace();
    setSummary("No readings");
    setMode(next);
  }
  return (
    <PortalHost>
      <View style={{ flex: 1, paddingTop: 56, backgroundColor: "white" }}>
        <View style={{ flexDirection: "row" }}>
          <Control id="mode-nested" onPress={() => show("nested")}>
            Nested
          </Control>
          <Control id="mode-threshold" onPress={() => show("threshold")}>
            Threshold
          </Control>
          <Control id="mode-ime" onPress={() => show("ime")}>
            IME
          </Control>
          <Control id="read-trace" onPress={publish}>
            Read trace
          </Control>
        </View>
        <Text testID="trace" accessibilityLabel={summary} numberOfLines={2}>
          {summary}
        </Text>
        {mode === "ime" ? (
          <KeyboardDrawer key={mode} trace={current.current} publish={publish} />
        ) : (
          <GestureDrawer
            key={mode}
            trace={current.current}
            nested={mode === "nested"}
            publish={publish}
          />
        )}
      </View>
    </PortalHost>
  );
}
