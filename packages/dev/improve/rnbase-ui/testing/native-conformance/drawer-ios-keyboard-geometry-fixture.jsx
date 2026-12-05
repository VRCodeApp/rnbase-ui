import * as React from "react";
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import NativeSourceCode from "react-native/Libraries/NativeModules/specs/NativeSourceCode";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";

const trials = {
  short: { padding: 20, overflow: false, enabled: true },
  unpadded: { padding: 0, overflow: false, enabled: true },
  overflowing: { padding: 20, overflow: true, enabled: true },
  stock: { padding: 20, overflow: false, enabled: false },
};
const hosts = ["outer", "left", "right"];
const fields = ["left", "right"];
const trace = (kind, data) =>
  console.info(`DRAWER_IOS_KEYBOARD ${JSON.stringify({ kind, ...data })}`);

function measure(view) {
  return new Promise((resolve) => {
    if (view) view.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }));
    else resolve(null);
  });
}

function Button({ id, press }) {
  return (
    <Pressable testID={id} accessibilityRole="button" style={styles.button} onPress={press}>
      <Text>{id}</Text>
    </Pressable>
  );
}

function Trial({ mode, select }) {
  const { padding, overflow, enabled } = trials[mode];
  const viewport = React.useRef(null);
  const scrollers = React.useRef({});
  const editors = React.useRef({});
  const ends = React.useRef({});
  const contentHeights = React.useRef({});
  const editorHeights = React.useRef({});
  const editorOffsets = React.useRef({});
  const [fittedHeight, setFittedHeight] = React.useState();
  const [leftMounted, setLeftMounted] = React.useState(true);

  React.useEffect(() => {
    const timer = setInterval(async () => {
      const active = TextInput.State.currentlyFocusedInput();
      const focus = fields.find((name) => active && editors.current[name] === active) ?? null;
      const keyboard = Keyboard.metrics() ?? null;
      const [viewportRect, scrollRects, fieldRects] = await Promise.all([
        measure(viewport.current),
        Promise.all(
          hosts.map(async (name) => {
            const native = scrollers.current[name]?.getNativeScrollRef();
            if (!native) return null;
            const [rect, end] = await Promise.all([measure(native), measure(ends.current[name])]);
            return {
              rect,
              end,
              offset: native.scrollTop,
              contentHeight: contentHeights.current[name],
            };
          }),
        ),
        Promise.all(
          fields.map(async (name) => {
            const rect = await measure(editors.current[name]);
            return (
              rect && {
                rect,
                contentHeight: editorHeights.current[name],
                offset: editorOffsets.current[name] ?? 0,
              }
            );
          }),
        ),
      ]);
      trace("sample", {
        mode,
        focus,
        keyboard,
        viewport: viewportRect,
        hosts: Object.fromEntries(hosts.map((name, index) => [name, scrollRects[index]])),
        fields: Object.fromEntries(fields.map((name, index) => [name, fieldRects[index]])),
      });
    }, 200);
    return () => clearInterval(timer);
  }, [mode]);

  const scrollRefs = React.useMemo(
    () =>
      Object.fromEntries(
        hosts.map((name) => [
          name,
          (view) => {
            scrollers.current[name] = view;
            if (!view) return;
            const original = view.scrollTo;
            view.scrollTo = function (...args) {
              trace("command", { mode, host: name, args });
              return original.apply(this, args);
            };
            return () => {
              view.scrollTo = original;
              scrollers.current[name] = null;
            };
          },
        ]),
      ),
    [mode],
  );

  function scrollProps(name, paddingBottom) {
    return {
      testID: name,
      ref: scrollRefs[name],
      contentContainerStyle: { paddingBottom },
      automaticallyAdjustKeyboardInsets: false,
      contentInsetAdjustmentBehavior: "never",
      keyboardShouldPersistTaps: "handled",
      bounces: false,
      onContentSizeChange: (_, height) => {
        contentHeights.current[name] = height;
      },
    };
  }

  function end(name) {
    return (
      <View
        collapsable={false}
        ref={(view) => {
          ends.current[name] = view;
        }}
        style={styles.end}
      />
    );
  }

  // Return a ScrollView element directly so Drawer.Content can discover and adapt it.
  function column(name) {
    const tallContent = overflow && name === "left";
    return (
      <ScrollView
        {...scrollProps(name, name === "left" ? padding : 20)}
        style={[styles.column, fittedHeight && { height: fittedHeight }]}
      >
        <View style={styles.gap} />
        <TextInput
          ref={(view) => {
            editors.current[name] = view;
          }}
          testID={`${name}-editor`}
          accessibilityLabel={`${name}-editor`}
          multiline
          style={styles.editor}
          defaultValue={tallContent ? "line\n".repeat(40) : "short"}
          onContentSizeChange={({ nativeEvent }) => {
            editorHeights.current[name] = nativeEvent.contentSize.height;
          }}
          onScroll={({ nativeEvent }) => {
            editorOffsets.current[name] = nativeEvent.contentOffset.y;
          }}
          onFocus={() => trace("focus", { mode, field: name })}
          onBlur={() => trace("blur", { mode, field: name })}
          onTouchStart={() => trace("touch", { mode, field: name })}
        />
        {tallContent && <View style={styles.overflow} />}
        {end(name)}
      </ScrollView>
    );
  }

  const drawer = (
    <Drawer.Portal>
      <Drawer.Viewport ref={viewport}>
        <Drawer.Popup initialFocus={false} style={styles.popup}>
          <View style={styles.controls}>
            <View style={styles.row}>
              {Object.keys(trials).map((id) => (
                <Button key={id} id={id} press={() => select(id)} />
              ))}
            </View>
            <View style={styles.row}>
              <Button id="next" press={() => editors.current.right?.focus()} />
              <Button
                id="fit"
                press={() => {
                  const keyboard = Keyboard.metrics();
                  if (keyboard) setFittedHeight(keyboard.screenY - 290);
                }}
              />
              <Button id="blur" press={Keyboard.dismiss} />
              <Button id="remove" press={() => setLeftMounted(false)} />
            </View>
          </View>
          <Drawer.Content
            render={<ScrollView {...scrollProps("outer", 20)} style={styles.outer} />}
          >
            <View style={styles.lead} />
            <View style={styles.row}>
              {leftMounted ? column("left") : <View style={styles.column} />}
              {column("right")}
            </View>
            {end("outer")}
          </Drawer.Content>
        </Drawer.Popup>
      </Drawer.Viewport>
    </Drawer.Portal>
  );
  return (
    <Drawer.Root open modal={false}>
      {enabled ? <Drawer.VirtualKeyboardProvider>{drawer}</Drawer.VirtualKeyboardProvider> : drawer}
    </Drawer.Root>
  );
}

export default function App() {
  const [trial, setTrial] = React.useState({ mode: "short", index: 0 });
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
        select={(mode) => setTrial(({ index }) => ({ mode, index: index + 1 }))}
      />
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: "white" },
  popup: { height: "100%", backgroundColor: "white" },
  controls: { position: "absolute", top: 66, left: 20, gap: 6 },
  row: { flexDirection: "row", gap: 8 },
  button: { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: "#e0e7ed" },
  outer: { position: "absolute", top: 170, bottom: 60, left: 20, right: 20 },
  lead: { height: 120 },
  column: { width: 166, height: 420, backgroundColor: "#f1f5f6" },
  gap: { height: 335 },
  editor: { height: 64, borderWidth: 1, borderColor: "#566f82", color: "black" },
  overflow: { height: 44 },
  end: { height: 1 },
});
