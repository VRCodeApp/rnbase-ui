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
  type KeyboardEventName,
} from "react-native";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";

const fieldIds = ["first", "number", "last"] as const;
const modes = ["direct", "scroll", "stock"] as const;
type Field = (typeof fieldIds)[number];
type Mode = (typeof modes)[number];
type Frame = { x: number; y: number; width: number; height: number };
type Measurable = Pick<React.ComponentRef<typeof View>, "measureInWindow">;
const trace = (kind: string, data: object) =>
  console.info(`DRAWER_KEYBOARD ${JSON.stringify({ kind, ...data })}`);

function measure(view: Measurable | null | undefined) {
  return new Promise<Frame | null>((resolve) => {
    if (!view) resolve(null);
    else view.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }));
  });
}

function Panel({ mode, select }: { mode: Mode; select: (mode: Mode) => void }) {
  const viewport = React.useRef<React.ComponentRef<typeof View>>(null);
  const popup = React.useRef<React.ComponentRef<typeof View>>(null);
  const scroll = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const window = useWindowDimensions();
  const [fit, setFit] = React.useState(false);
  const [keyboardTop, setKeyboardTop] = React.useState<number>();
  const fields = React.useRef<Partial<Record<Field, React.ComponentRef<typeof TextInput> | null>>>(
    {},
  );
  const totals = React.useRef({ offset: 0, contentHeight: 0 });

  const sample = React.useCallback(
    async (reason: string) => {
      const active = TextInput.State.currentlyFocusedInput();
      const focus = active && fieldIds.find((id) => fields.current[id] === active);
      const keyboard = Keyboard.metrics() ?? null;
      const { width, height } = Dimensions.get("window");
      const [{ offset, contentHeight }, ...frames] = await Promise.all([
        { ...totals.current },
        measure(viewport.current),
        measure(popup.current),
        measure(scroll.current?.getNativeScrollRef()),
        ...fieldIds.map((id) => measure(fields.current[id])),
      ]);
      trace("sample", {
        reason,
        mode,
        window: { width, height },
        keyboard,
        focus: focus ?? null,
        offset,
        contentHeight,
        viewport: frames[0],
        popup: frames[1],
        scroll: frames[2],
        fields: Object.fromEntries(fieldIds.map((id, index) => [id, frames[index + 3]])),
      });
    },
    [mode],
  );

  React.useEffect(() => {
    const keyboardEvents: KeyboardEventName[] = ["keyboardDidShow", "keyboardDidHide"];
    const subscriptions = keyboardEvents.map((name) =>
      Keyboard.addListener(name, (event) => {
        trace(name, { mode, coordinates: event.endCoordinates });
        setKeyboardTop(
          name === "keyboardDidShow" && event.endCoordinates.height > 0
            ? event.endCoordinates.screenY
            : undefined,
        );
        void sample(name);
      }),
    );
    const change = Dimensions.addEventListener("change", () => {
      void sample("dimensions");
    });
    const interval = setInterval(() => {
      void sample("settled");
    }, 250);
    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
      change.remove();
      clearInterval(interval);
    };
  }, [mode, sample]);

  const bindScroll = React.useCallback(
    (instance: React.ComponentRef<typeof ScrollView> | null) => {
      scroll.current = instance;
      if (!instance) return;
      const original = instance.scrollTo;
      const observe: typeof original = (options, x, animated) => {
        trace("command", { mode, options, x, animated });
        original.call(instance, options, x, animated);
      };
      Object.assign(instance, { scrollTo: observe });
      return () => {
        Object.assign(instance, { scrollTo: original });
        scroll.current = null;
      };
    },
    [mode],
  );

  function input(id: Field, next?: Field) {
    return (
      <TextInput
        testID={id}
        accessibilityLabel={id}
        ref={(field) => {
          fields.current[id] = field;
        }}
        style={styles.input}
        defaultValue={id === "number" ? "42" : id}
        keyboardType={id === "number" ? "number-pad" : "default"}
        returnKeyType={next ? "next" : "done"}
        submitBehavior="submit"
        onFocus={() => {
          trace("focus", { mode, field: id });
          void sample("focus");
        }}
        onBlur={() => trace("blur", { mode, field: id })}
        onTouchStart={() => trace("touch", { mode, field: id })}
        onSubmitEditing={() => {
          trace("submit", { mode, field: id, next });
          if (next) fields.current[next]?.focus();
          else fields.current[id]?.blur();
        }}
      />
    );
  }

  const contents =
    mode === "direct" ? (
      <View style={styles.direct}>
        {input("first", "number")}
        {input("number", "last")}
        {input("last")}
      </View>
    ) : (
      <Drawer.Content
        render={
          <ScrollView
            testID="scroll"
            ref={bindScroll}
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            scrollEventThrottle={16}
            onLayout={() => {
              void sample("scroll-layout");
            }}
            onContentSizeChange={(_, height) => {
              totals.current.contentHeight = height;
              void sample("content-size");
            }}
            onScroll={({ nativeEvent }) => {
              totals.current.offset = nativeEvent.contentOffset.y;
              void sample("scroll");
            }}
          />
        }
      >
        {input("first", "number")}
        <View style={{ height: 455 }} />
        {input("number", "last")}
        <View style={{ height: 170 }} />
        {input("last")}
      </Drawer.Content>
    );
  const drawer = (
    <Drawer.Portal>
      <Drawer.Viewport
        ref={viewport}
        testID={`viewport-${mode}`}
        style={
          fit && keyboardTop !== undefined
            ? { bottom: Math.max(0, window.height - keyboardTop) }
            : undefined
        }
        onLayout={() => {
          void sample("viewport-layout");
        }}
      >
        <Drawer.Popup
          ref={popup}
          testID="popup"
          initialFocus={false}
          style={styles.popup}
          onLayout={() => {
            void sample("popup-layout");
          }}
        >
          <View style={styles.controls}>
            {modes.map((next) => (
              <Pressable
                key={next}
                testID={`show-${next}`}
                accessibilityRole="button"
                onPress={() => select(next)}
                style={styles.control}
              >
                <Text>{next}</Text>
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="button"
              testID="fit"
              onPress={() => setFit((value) => !value)}
              style={styles.control}
            >
              <Text>{fit ? "Full" : "Fit"}</Text>
            </Pressable>
          </View>
          {contents}
        </Drawer.Popup>
      </Drawer.Viewport>
    </Drawer.Portal>
  );
  return (
    <Drawer.Root open modal={false}>
      {mode === "stock" ? (
        drawer
      ) : (
        <Drawer.VirtualKeyboardProvider>{drawer}</Drawer.VirtualKeyboardProvider>
      )}
    </Drawer.Root>
  );
}

export default function App() {
  const [mode, setMode] = React.useState<Mode>("direct");
  return (
    <PortalHost style={styles.app}>
      <Panel key={mode} mode={mode} select={setMode} />
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: "#e0e7ed" },
  controls: { flexDirection: "row", gap: 8, marginBottom: 12 },
  control: { paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "#e0e7ed" },
  popup: { height: "75%", backgroundColor: "#fff", padding: 12 },
  direct: { gap: 12 },
  scroll: { flex: 1, backgroundColor: "#f1f5f6" },
  scrollContent: { paddingBottom: 20 },
  input: {
    height: 40,
    borderWidth: 1,
    borderColor: "#566f82",
    paddingHorizontal: 8,
    color: "#000",
  },
});
