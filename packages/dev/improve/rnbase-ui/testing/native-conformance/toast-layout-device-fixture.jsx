import React, { useRef, useState } from "react";
import { findNodeHandle, NativeModules, Pressable, Text, View } from "react-native";
import { PortalHost } from "@rnbase-ui/react/host";
import { Toast } from "@rnbase-ui/react/toast";

const longTitle = "This title is much longer than before and wraps in the toast";
const longDescription = "The updated description also needs several lines on this screen";
const origin =
  NativeModules.SourceCode?.getConstants?.().scriptURL?.match(/^https?:\/\/[^/]+/)?.[0];

function measure(host) {
  return new Promise((resolve) => {
    host.measure((_x, _y, width, height, pageX, pageY) => resolve({ width, height, pageX, pageY }));
  });
}

function Fixture() {
  const { add, update, close, toasts } = Toast.useToastManager();
  const [step, setStep] = useState(0);
  const [sampled, setSampled] = useState(false);
  const [showSave, setShowSave] = useState(true);
  const [overrideTitle, setOverrideTitle] = useState();
  const observed = useRef({});
  const exit = useRef({ starts: 0, cancels: 0, complete: null });
  const addSave = () => add({ id: "save", title: "Saved", description: "Done" });
  /** @type {[string, () => void][]} */
  const actions = [
    ["add-oldest", () => add({ id: "oldest", title: "Earlier" })],
    ["add", addSave],
    ["grow", () => update("save", { title: longTitle, description: longDescription })],
    ["shrink", () => update("save", { title: "Saved", description: "Done" })],
    ["close", () => close("save")],
    ["reopen", addSave],
    ["close-again", () => close("save")],
    ["resize-during-exit", () => setOverrideTitle(longTitle)],
    ["reopen-resized", addSave],
    ["shorten-before-hide", () => setOverrideTitle(undefined)],
    ["hide", () => setShowSave(false)],
    [
      "remount",
      () => {
        setOverrideTitle(longTitle);
        setShowSave(true);
      },
    ],
    ["complete-exit", () => close("save")],
    ["remove", () => exit.current.complete()],
  ];
  const checkpoint = actions[step - 1]?.[0] ?? "ready";

  async function sample() {
    const rows = await Promise.all(
      toasts.flatMap(({ id }) => {
        const row = observed.current[id];
        if (!row?.root) return [];
        return [
          measure(row.root).then((frame) => ({
            id,
            root: findNodeHandle(row.root),
            positioner: findNodeHandle(row.positioner),
            frame,
            layout: row.layout,
            layouts: row.layouts,
            titleLines: row.titleLines,
            descriptionLines: row.descriptionLines,
            status: row.state.transitionStatus ?? null,
            height: row.state.height ?? null,
            offset: row.state.offsetY,
            rootIndex: row.state.index,
            positionerIndex: row.index,
          })),
        ];
      }),
    );
    const { starts, cancels } = exit.current;
    const body = JSON.stringify({ checkpoint, rows, starts, cancels });
    console.log("[toast-layout-device]", body);
    if (origin) await fetch(`${origin}/_rnbase/toast-hover`, { method: "POST", body });
    setSampled(true);
  }

  return (
    <View style={{ flex: 1, paddingTop: 80, paddingHorizontal: 20 }}>
      <Text>{`Checkpoint ${checkpoint}`}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          actions[step][1]();
          setSampled(false);
          setStep(step + 1);
        }}
        disabled={!sampled || step === actions.length}
        style={{ padding: 12 }}
      >
        <Text>Next</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={sample} style={{ padding: 12 }}>
        <Text>Sample</Text>
      </Pressable>
      <Text>{sampled ? `Sampled ${checkpoint}` : "Awaiting sample"}</Text>
      <Toast.Viewport style={{ marginTop: 16 }}>
        {toasts.map((toast) => {
          const { id } = toast;
          if (id === "save" && !showSave) return null;
          const row = (observed.current[id] ??= { layouts: 0 });
          return (
            <Toast.Positioner
              key={id}
              toast={toast}
              testID={`positioner-${id}`}
              ref={(ref) => {
                row.positioner = ref;
              }}
              style={({ index }) => {
                row.index = index;
                return { position: "absolute", top: 0, left: 0 };
              }}
            >
              <Toast.Root
                toast={toast}
                testID={`root-${id}`}
                ref={(ref) => {
                  row.root = ref;
                }}
                style={(state) => {
                  row.state = state;
                  return { width: 116, marginTop: state.offsetY };
                }}
                onLayout={({ nativeEvent: { layout } }) => {
                  row.layout = layout;
                  row.layouts += 1;
                }}
                onExit={(complete) => {
                  exit.current.starts += 1;
                  exit.current.complete = complete;
                  return () => {
                    exit.current.cancels += 1;
                  };
                }}
              >
                <Toast.Content>
                  <Toast.Title
                    style={{ fontSize: 16, lineHeight: 20 }}
                    onTextLayout={({ nativeEvent }) => {
                      row.titleLines = nativeEvent.lines.length;
                    }}
                  >
                    {id === "save" ? overrideTitle : undefined}
                  </Toast.Title>
                  <Toast.Description
                    style={{ fontSize: 14, lineHeight: 18 }}
                    onTextLayout={({ nativeEvent }) => {
                      row.descriptionLines = nativeEvent.lines.length;
                    }}
                  />
                </Toast.Content>
              </Toast.Root>
            </Toast.Positioner>
          );
        })}
      </Toast.Viewport>
    </View>
  );
}

export default function App() {
  return (
    <PortalHost>
      <Toast.Provider timeout={0}>
        <Fixture />
      </Toast.Provider>
    </PortalHost>
  );
}
