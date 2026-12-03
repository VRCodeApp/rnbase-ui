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
} from "react-native";
import NativeSourceCode from "react-native/Libraries/NativeModules/specs/NativeSourceCode";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";

const names = ["first", "number", "last"];
const modes = ["direct", "drawer", "stock", "resize"];
const layouts = ["full", "step50", "step300", "fit"];
const marker = "DRAWER_IOS_KEYBOARD ";
const trace = (kind, data) => console.info(marker + JSON.stringify({ kind, ...data }));

function measure(view) {
  return new Promise((resolve) => {
    if (view) view.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }));
    else resolve(null);
  });
}

function Button({ id, onPress, children }) {
  return (
    <Pressable testID={id} accessibilityRole="button" style={styles.button} onPress={onPress}>
      <Text>{children ?? id}</Text>
    </Pressable>
  );
}

function Trial({ mode, select }) {
  const window = useWindowDimensions();
  const [layout, setLayout] = React.useState("full");
  const [keyboardTop, setKeyboardTop] = React.useState();
  const [numericTail, setNumericTail] = React.useState(false);
  const viewport = React.useRef(null);
  const popup = React.useRef(null);
  const scroll = React.useRef(null);
  const fields = React.useRef({});
  const measuredScroll = React.useRef({ offset: 0, contentHeight: 0, inset: null });
  const sample = React.useCallback(
    async (reason) => {
      const active = TextInput.State.currentlyFocusedInput();
      const { width, height, scale } = Dimensions.get("window");
      const state = {
        reason,
        mode,
        layout,
        window: { width, height, scale },
        screen: Dimensions.get("screen"),
        keyboard: Keyboard.metrics() ?? null,
        focus: names.find((id) => active && fields.current[id] === active) ?? null,
        ...measuredScroll.current,
      };
      const [viewportRect, popupRect, scrollRect, ...rects] = await Promise.all([
        measure(viewport.current),
        measure(popup.current),
        measure(scroll.current?.getNativeScrollRef()),
        ...names.map((id) => measure(fields.current[id])),
      ]);
      trace("sample", {
        ...state,
        viewport: viewportRect,
        popup: popupRect,
        scroll: scrollRect,
        fields: Object.fromEntries(names.map((id, i) => [id, rects[i]])),
      });
    },
    [mode, layout],
  );

  React.useEffect(() => {
    const events = [
      "keyboardWillShow",
      "keyboardDidShow",
      "keyboardWillHide",
      "keyboardDidHide",
      "keyboardWillChangeFrame",
      "keyboardDidChangeFrame",
    ];
    const subscriptions = events.map((name) =>
      Keyboard.addListener(name, (event) => {
        trace("keyboard", {
          mode,
          name,
          start: event.startCoordinates,
          end: event.endCoordinates,
          duration: event.duration,
          easing: event.easing,
        });
        if (name === "keyboardDidShow" || name === "keyboardDidChangeFrame") {
          setKeyboardTop(event.endCoordinates.screenY);
        } else if (name === "keyboardDidHide") {
          setKeyboardTop(undefined);
        }
      }),
    );
    const dimensions = Dimensions.addEventListener("change", (value) => {
      trace("dimensions", { mode, ...value });
    });
    const timer = setInterval(() => void sample("settled"), 200);
    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
      dimensions.remove();
      clearInterval(timer);
    };
  }, [mode, sample]);

  const bindScroll = React.useCallback(
    (instance) => {
      scroll.current = instance;
      if (!instance) return;
      const original = instance.scrollTo;
      instance.scrollTo = function (...args) {
        trace("command", { mode, args });
        return original.apply(this, args);
      };
      return () => {
        instance.scrollTo = original;
        scroll.current = null;
      };
    },
    [mode],
  );

  function field(id, next) {
    return (
      <TextInput
        ref={(instance) => {
          fields.current[id] = instance;
        }}
        testID={id}
        accessibilityLabel={id}
        style={styles.field}
        defaultValue={id === "number" ? "42" : id}
        keyboardType={id === "number" || (id === "last" && numericTail) ? "number-pad" : "default"}
        showSoftInputOnFocus={mode !== "resize"}
        returnKeyType={next ? "next" : "done"}
        submitBehavior="submit"
        onFocus={() => trace("focus", { mode, field: id })}
        onBlur={() => trace("blur", { mode, field: id })}
        onTouchStart={({ nativeEvent }) =>
          trace("touch", {
            mode,
            field: id,
            x: nativeEvent.pageX,
            y: nativeEvent.pageY,
          })
        }
        onChangeText={(value) => trace("value", { mode, field: id, value })}
        onSubmitEditing={({ nativeEvent }) => {
          trace("submit", { mode, field: id, next, value: nativeEvent.text });
          if (next) fields.current[next]?.focus();
          else fields.current[id]?.blur();
        }}
      />
    );
  }

  const bottom =
    layout === "fit" && keyboardTop != null
      ? Math.max(20, window.height - keyboardTop + 20)
      : { full: 20, step50: 70, step300: 320, fit: 20 }[layout];
  const drawer = (
    <Drawer.Portal>
      <Drawer.Viewport ref={viewport}>
        <Drawer.Popup initialFocus={false} ref={popup} style={styles.popup}>
          <View style={styles.controls}>
            <View style={styles.row}>
              {modes.map((id) => (
                <Button key={id} id={id} onPress={() => select(id)} />
              ))}
            </View>
            <View style={styles.row}>
              {layouts.map((id) => (
                <Button key={id} id={id} onPress={() => setLayout(id)} />
              ))}
              <Button id="blur" onPress={Keyboard.dismiss} />
              <Button id="keys" onPress={() => setNumericTail((current) => !current)} />
            </View>
          </View>
          {mode === "direct" ? (
            <View style={styles.direct}>
              {field("first", "last")}
              {field("number")}
              {field("last")}
            </View>
          ) : (
            <Drawer.Content
              render={
                <ScrollView
                  ref={bindScroll}
                  testID="scroll"
                  style={[styles.scroll, { bottom }]}
                  contentContainerStyle={styles.scrollContent}
                  automaticallyAdjustKeyboardInsets={false}
                  contentInsetAdjustmentBehavior="never"
                  keyboardShouldPersistTaps="handled"
                  bounces={false}
                  scrollEventThrottle={16}
                  onContentSizeChange={(_, contentHeight) => {
                    measuredScroll.current.contentHeight = contentHeight;
                    trace("size", { mode, contentHeight });
                  }}
                  onScroll={({ nativeEvent }) => {
                    const { y } = nativeEvent.contentOffset;
                    if (measuredScroll.current.offset !== y) {
                      trace("offset", { mode, y });
                    }
                    measuredScroll.current.offset = y;
                    measuredScroll.current.inset = nativeEvent.contentInset;
                  }}
                  onScrollBeginDrag={() => trace("drag", { mode, phase: "begin" })}
                  onScrollEndDrag={() => trace("drag", { mode, phase: "end" })}
                />
              }
            >
              {field("first", "last")}
              <View style={styles.firstGap} />
              {field("number")}
              <View style={styles.lastGap} />
              {field("last")}
            </Drawer.Content>
          )}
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
  const [trial, setTrial] = React.useState({ mode: "direct", index: 0 });
  React.useEffect(() => {
    trace("runtime", {
      bundleURL: NativeSourceCode.getConstants().scriptURL,
      fabric: globalThis.nativeFabricUIManager != null,
    });
  }, []);
  return (
    <PortalHost style={styles.app}>
      <Trial
        key={trial.index}
        mode={trial.mode}
        select={(mode) => setTrial((old) => ({ mode, index: old.index + 1 }))}
      />
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: "#e0e7ed" },
  popup: { height: "100%", backgroundColor: "#fff" },
  controls: { position: "absolute", left: 20, top: 62, gap: 6 },
  row: { flexDirection: "row", gap: 6 },
  button: { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: "#e0e7ed" },
  direct: { position: "absolute", left: 20, right: 20, top: 150, gap: 12 },
  scroll: { position: "absolute", left: 20, right: 20, top: 150, backgroundColor: "#f1f5f6" },
  scrollContent: { paddingBottom: 20 },
  field: {
    height: 40,
    borderWidth: 1,
    borderColor: "#566f82",
    paddingHorizontal: 8,
    color: "#000",
  },
  firstGap: { height: 442 },
  lastGap: { height: 109 },
});
