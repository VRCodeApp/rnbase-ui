import * as React from "react";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";
import { findNodeHandle, Pressable, StyleSheet, Text, View } from "react-native";

type Point = {
  identifier?: number;
  target?: number;
  pageX?: number;
  pageY?: number;
  timestamp?: number;
};
type InputEvent = {
  target?: unknown;
  currentTarget?: unknown;
  defaultPrevented?: boolean;
  isDefaultPrevented?: () => boolean;
  nativeEvent: Point & {
    pointerType?: string;
    pointerId?: number;
    button?: number;
    buttons?: number;
    clientX?: number;
    clientY?: number;
    touches?: Point[];
    changedTouches?: Point[];
  };
};
type Row = Record<string, unknown>;

function targetTag(target: unknown) {
  if (typeof target === "number") return target;
  if (target && typeof target === "object") {
    try {
      return findNodeHandle(target as View);
    } catch {
      return null;
    }
  }
  return null;
}

export default function App() {
  const action = React.useRef<View>(null);
  const content = React.useRef<View>(null);
  const popup = React.useRef<View>(null);
  const trial = React.useRef(0);
  const rows = React.useRef<Row[]>([]);
  const [receipt, setReceipt] = React.useState("Waiting for input");

  function append(row: Row) {
    rows.current.push({ sequence: rows.current.length + 1, ...row });
  }

  function observe(scope: string, phase: string) {
    return (event: InputEvent) => {
      const native = event.nativeEvent;
      append({
        kind: "input",
        scope,
        phase,
        jsTimeMs: performance.now(),
        target: targetTag(event.target),
        nativeTarget: typeof native.target === "number" ? native.target : null,
        currentTarget: targetTag(event.currentTarget),
        pointerType: native.pointerType ?? null,
        pointerId: native.pointerId ?? null,
        button: native.button ?? null,
        buttons: native.buttons ?? null,
        identifier: native.identifier ?? null,
        timestamp: native.timestamp ?? null,
        x: native.pageX ?? native.clientX ?? null,
        y: native.pageY ?? native.clientY ?? null,
        touchIds: native.touches?.map((point) => point.identifier) ?? null,
        changedTouchIds: native.changedTouches?.map((point) => point.identifier) ?? null,
        prevented: Boolean(event.defaultPrevented || event.isDefaultPrevented?.()),
      });
    };
  }

  function observeContact(scope: string) {
    return {
      onPointerDown: observe(scope, "pointer-down"),
      onPointerMove: observe(scope, "pointer-move"),
      onPointerUp: observe(scope, "pointer-up"),
      onPointerCancel: observe(scope, "pointer-cancel"),
      onTouchStart: observe(scope, "touch-start"),
      onTouchMove: observe(scope, "touch-move"),
      onTouchEnd: observe(scope, "touch-end"),
      onTouchCancel: observe(scope, "touch-cancel"),
    };
  }

  function reset() {
    trial.current += 1;
    rows.current = [];
    setReceipt(`Ready ${trial.current}`);
  }

  function read() {
    const actionTag = targetTag(action.current);
    const actionTargets = new Set([
      actionTag,
      ...rows.current
        .filter((row) => row.kind === "input" && row.scope === "action")
        .flatMap(({ target, nativeTarget }) => [target, nativeTarget]),
    ]);
    actionTargets.delete(null);
    const relatedRows = rows.current.filter(
      (row) =>
        row.kind !== "input" ||
        actionTargets.has(row.target) ||
        actionTargets.has(row.nativeTarget),
    );
    const actionRows = relatedRows.filter((row) => row.scope === "action" && row.kind === "input");
    const hostRows = relatedRows.filter((row) => row.scope === "host" && row.kind === "input");
    const phases = (events: Row[]) =>
      events.map((row) => [row.sequence, row.phase, row.pointerType, row.y, row.prevented]);
    const panel = relatedRows.filter((row) => row.kind === "popup");
    const backdrop = relatedRows.filter((row) => row.kind === "backdrop");
    const summary = {
      trial: trial.current,
      tags: {
        action: actionTag,
        content: targetTag(content.current),
        popup: targetTag(popup.current),
      },
      observedTargets: Array.from(actionTargets),
      actionPhases: phases(actionRows),
      hostPhases: phases(hostRows),
      popupSwiping: panel.some((row) => row.swiping),
      maximumTranslateY: Math.max(0, ...panel.map((row) => Number(row.y))),
      backdropSwiping: backdrop.some((row) => row.swiping),
      maximumBackdropProgress: Math.max(0, ...backdrop.map((row) => Number(row.progress))),
      requests: relatedRows.filter((row) => row.kind === "request"),
    };
    for (const row of relatedRows) {
      console.log("DRAWER_STYLUS_EVENT", JSON.stringify({ trial: trial.current, ...row }));
    }
    console.log("DRAWER_STYLUS_RECEIPT", JSON.stringify(summary));
    setReceipt(JSON.stringify(summary));
  }

  return (
    <PortalHost style={styles.app} {...observeContact("host")}>
      <Drawer.Root
        open
        swipeDirection="down"
        onOpenChange={(open, details) => append({ kind: "request", open, reason: details.reason })}
      >
        <Drawer.Portal>
          <Drawer.Backdrop
            testID="backdrop"
            render={(host, state) => {
              append({
                kind: "backdrop",
                swiping: host["data-swiping"] !== undefined,
                progress: state.swipeProgress,
              });
              return <View {...host} />;
            }}
          />
          <Drawer.Viewport testID="viewport" {...observeContact("viewport")}>
            <Drawer.Popup
              ref={popup}
              initialFocus={false}
              testID="popup"
              style={styles.popup}
              render={(host, state) => {
                const transform = StyleSheet.flatten(host.style)?.transform;
                const y = Array.isArray(transform)
                  ? (transform.find((entry) => "translateY" in entry)?.translateY ?? 0)
                  : 0;
                append({ kind: "popup", swiping: state.swiping, y });
                return <View {...host} />;
              }}
            >
              <Drawer.Content ref={content} testID="content" {...observeContact("content")}>
                <Pressable
                  ref={action}
                  testID="action"
                  accessibilityRole="button"
                  accessibilityLabel="Action"
                  style={styles.action}
                  {...observeContact("action")}
                  onPress={() => append({ kind: "action-press" })}
                >
                  <Text pointerEvents="none">Action</Text>
                </Pressable>
                <View style={styles.controls}>
                  <Pressable
                    accessibilityRole="button"
                    testID="reset"
                    onPress={reset}
                    style={styles.control}
                  >
                    <Text>Reset</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    testID="read"
                    onPress={read}
                    style={styles.control}
                  >
                    <Text>Read</Text>
                  </Pressable>
                </View>
                <Text testID="receipt" accessibilityLabel={receipt}>
                  Input receipt
                </Text>
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: "#ebece4" },
  popup: { height: 360, backgroundColor: "#ffffff", padding: 18 },
  action: { height: 82, backgroundColor: "#b9d6db", justifyContent: "center", padding: 15 },
  controls: { flexDirection: "row", gap: 12, marginVertical: 10 },
  control: { backgroundColor: "#e9edd7", padding: 12 },
});
