import * as React from "react";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutRectangle,
} from "react-native";

type Direction = "left" | "right";
type Mode = "measured" | "overshoot" | "cancel";
type Mark = Record<string, unknown>;

function Button({ id, text, select }: { id: string; text: string; select(): void }) {
  return (
    <Pressable testID={id} accessibilityRole="button" onPress={select} style={styles.button}>
      <Text>{text}</Text>
    </Pressable>
  );
}

function Trial({ direction, mode }: { direction: Direction; mode: Mode }) {
  const [open, setOpen] = React.useState(false);
  const [receipt, setReceipt] = React.useState("No receipt");
  const trace = React.useRef<Mark[]>([]);
  const popup = React.useRef<View>(null);
  const popupLayout = React.useRef<LayoutRectangle | null>(null);
  const offset = direction === "right" ? 60 : -60;
  const dismiss = direction === "right" ? "left" : "right";
  const mark = (type: string, payload: Mark) => trace.current.push({ type, ...payload });
  const bounds = () => {
    const rect = popup.current?.getBoundingClientRect();
    return rect && { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  };
  const contact = (phase: string) => (event: GestureResponderEvent) => {
    const { pageX, pageY, timestamp, identifier } = event.nativeEvent;
    mark("touch", { phase, pageX, pageY, timestamp, identifier, bounds: bounds() });
  };
  function read() {
    const rows = trace.current;
    console.log("DRAWER_IOS_RELEASE", JSON.stringify({ direction, mode, open, trace: rows }));
    const rowsOf = (type: string) => rows.filter((row) => row.type === type);
    const nativeTouches = rowsOf("touch");
    const preview = rowsOf("popup").filter((row) => row.swiping);
    setReceipt(
      JSON.stringify({
        direction,
        mode,
        open,
        start: nativeTouches.find((row) => row.phase === "start"),
        end: nativeTouches.filter((row) => row.phase === "end").at(-1),
        nativeMoveCount: nativeTouches.filter((row) => row.phase === "move").length,
        measuredMoves: nativeTouches.filter((row) => row.phase === "move" && row.bounds).length,
        areaLayout: rowsOf("area-layout").at(-1),
        layout: rowsOf("layout")[0],
        previewStart: preview[0],
        previewEnd: preview.at(-1),
        requests: rowsOf("request"),
        finalArea: rowsOf("area").at(-1),
        finalPopup: rowsOf("popup").at(-1),
        backdropWasSwiping: rowsOf("backdrop-host").some((row) => row.swiping),
        backdropMaxHeight: Math.max(0, ...rowsOf("backdrop").map((row) => Number(row.height))),
        backdropLast: rowsOf("backdrop").at(-1),
        indentMax: Math.max(0, ...rowsOf("indent").map((row) => Number(row.progress))),
        indentMaxHeight: Math.max(0, ...rowsOf("indent").map((row) => Number(row.height))),
        indentLast: rowsOf("indent").at(-1),
      }),
    );
  }

  return (
    <>
      <Button id="read-swipe" text="Read" select={read} />
      <Text testID="swipe-receipt" accessibilityLabel={receipt} style={styles.receipt}>
        Receipt
      </Text>
      <Drawer.Provider>
        <Drawer.Indent
          pointerEvents="none"
          style={(state) => {
            mark("indent", { progress: state.swipeProgress, height: state.frontmostHeight });
            return styles.indent;
          }}
        />
        <Drawer.Root
          modal={false}
          open={open}
          disablePointerDismissal
          swipeDirection={dismiss}
          onOpenChange={(next, details) => {
            if (mode === "cancel") details.cancel();
            mark("request", {
              next,
              reason: details.reason,
              canceled: details.isCanceled,
              bounds: bounds(),
            });
            if (!details.isCanceled) setOpen(next);
          }}
        >
          <Drawer.SwipeArea
            swipeDirection={direction}
            testID="swipe-area"
            onTouchStart={contact("start")}
            onTouchMove={contact("move")}
            onTouchEnd={contact("end")}
            onTouchCancel={contact("cancel")}
            onLayout={({ nativeEvent }) => mark("area-layout", { local: nativeEvent.layout })}
            style={(state) => {
              mark("area", { open: state.open, swiping: state.swiping });
              return styles.area;
            }}
          />
          <Drawer.Portal>
            <Drawer.Backdrop
              style={(state) => {
                mark("backdrop", { progress: state.swipeProgress, height: state.frontmostHeight });
                return styles.backdrop;
              }}
              render={(host) => {
                mark("backdrop-host", { swiping: host["data-swiping"] !== undefined });
                return <View {...host} pointerEvents="none" />;
              }}
            />
            <Drawer.Viewport>
              <Drawer.Popup
                testID="release-popup"
                ref={popup}
                initialFocus={false}
                finalFocus={false}
                onLayout={({ nativeEvent }) => {
                  popupLayout.current = nativeEvent.layout;
                  mark("layout", { local: nativeEvent.layout, bounds: bounds() });
                }}
                style={[
                  styles.panel,
                  mode !== "overshoot" && { transform: [{ translateX: offset }] },
                ]}
                render={(host, state) => {
                  mark("popup", {
                    open: state.open,
                    swiping: state.swiping,
                    progress: state.swipeProgress,
                    local: popupLayout.current,
                    transform: StyleSheet.flatten(host.style)?.transform,
                  });
                  return <View {...host} />;
                }}
              >
                <Text>Drawer</Text>
                <Button id="read-panel" text="Read panel" select={read} />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      </Drawer.Provider>
    </>
  );
}

export default function App() {
  const [trial, setTrial] = React.useState<{ direction: Direction; mode: Mode; sequence: number }>({
    direction: "right",
    mode: "measured",
    sequence: 0,
  });
  function choose(direction: Direction, mode: Mode) {
    setTrial((previous) => ({ direction, mode, sequence: previous.sequence + 1 }));
  }
  return (
    <PortalHost style={styles.app}>
      <View style={styles.controls}>
        <View style={styles.bar}>
          <Button id="measured-right" text="Right 60" select={() => choose("right", "measured")} />
          <Button id="measured-left" text="Left 60" select={() => choose("left", "measured")} />
          <Button id="overshoot-left" text="Overshoot" select={() => choose("left", "overshoot")} />
          <Button id="cancel-right" text="Cancel" select={() => choose("right", "cancel")} />
        </View>
        <Trial key={trial.sequence} direction={trial.direction} mode={trial.mode} />
      </View>
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: "#f3f1eb" },
  controls: { flex: 1, paddingTop: 64 },
  bar: { flexDirection: "row", gap: 4, marginBottom: 8 },
  button: { paddingVertical: 10, paddingHorizontal: 9, backgroundColor: "#dbe9ed", margin: 2 },
  area: {
    position: "absolute",
    top: 236,
    left: 12,
    right: 12,
    height: 80,
    backgroundColor: "#adc9d9",
  },
  indent: { width: 1, height: 1 },
  receipt: { position: "absolute", top: 167, right: 18 },
  backdrop: { backgroundColor: "transparent" },
  panel: {
    position: "absolute",
    top: 374,
    bottom: "auto",
    left: 145,
    right: "auto",
    width: 100,
    height: 100,
    padding: 8,
    backgroundColor: "#fff",
  },
});
