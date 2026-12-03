import * as React from "react";
import { NativeModules, Pressable, StyleSheet, Text, View } from "react-native";
import {
  useAnchorPositioning,
  useFloatingRootStore,
} from "@rnbase-ui/react/internals/useAnchorPositioning";

const inset = { x: 40, y: 180 };
const lower = { x: 100, y: 250, width: 20, height: 20 };
const center = { x: 100, y: 100, width: 40, height: 20 };
const offscreen = { ...center, y: -1000 };
const edge = { ...center, x: -35 };
const growth = { ...lower, y: 180 };
const collisionAvoidance = { fallbackAxisSide: "none" };
const scenarios = [
  { name: "alignment-lock", anchor: lower, side: "right", align: "start", lazyFlip: "placement" },
  { name: "alignment-free", anchor: lower, side: "right", align: "start", lazyFlip: true },
  { name: "side-lock", anchor: lower, side: "bottom", align: "center", lazyFlip: true },
  { name: "side-free", anchor: lower, side: "bottom", align: "center", lazyFlip: false },
  { name: "arrow-center", anchor: center, side: "top", align: "center", arrow: true },
  {
    name: "anchor-switch",
    anchor: offscreen,
    second: center,
    side: "top",
    align: "center",
    arrow: true,
  },
  { name: "arrow-unmount", anchor: edge, side: "top", align: "center", arrow: true },
  { name: "capped-growth", anchor: growth, side: "bottom", align: "center", growth: true },
  { name: "reopen", anchor: lower, side: "bottom", align: "center", lazyFlip: "placement" },
];

function measure(node) {
  return new Promise((resolve) => {
    if (!node) {
      resolve(null);
      return;
    }
    node.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }));
  });
}

function anchorStyle(anchor) {
  return {
    left: inset.x + anchor.x,
    top: inset.y + anchor.y,
    width: anchor.width,
    height: anchor.height,
  };
}

function Control({ id, children, onPress }) {
  return (
    <Pressable accessibilityRole="button" style={styles.control} testID={id} onPress={onPress}>
      <Text>{children}</Text>
    </Pressable>
  );
}

function Positioner({ scenario, boundary, onNext }) {
  const [first, setFirst] = React.useState(null);
  const [second, setSecond] = React.useState(null);
  const [arrow, setArrow] = React.useState(false);
  const [shrunk, setShrunk] = React.useState(false);
  const [grown, setGrown] = React.useState(false);
  const [mounted, setMounted] = React.useState(true);
  const [trace, setTrace] = React.useState(null);
  const [layoutHeights, setLayoutHeights] = React.useState([]);
  const popup = React.useRef(null);
  const arrowHost = React.useRef(null);
  const content = React.useRef(null);
  const anchor = scenario.second && arrow ? second : first;
  const interactionStore = useFloatingRootStore({});
  const position = useAnchorPositioning({
    anchor,
    side: scenario.side,
    align: scenario.align,
    lazyFlip: scenario.lazyFlip,
    interactionStore,
    mounted,
    positionMethod: "fixed",
    collisionBoundary: boundary,
    collisionPadding: 5,
    arrowPadding: 5,
    collisionAvoidance,
    disableAnchorTracking: true,
  });
  const { align, arrowRef, arrowStyles, isPositioned, onLayout, refs, side } = position;
  const { left, top } = position.positionerStyles;
  const registerPopup = React.useCallback(
    (node) => {
      popup.current = node;
      refs.setFloating(node);
    },
    [refs],
  );
  const registerArrow = React.useCallback(
    (node) => {
      arrowHost.current = node;
      arrowRef(node);
    },
    [arrowRef],
  );
  function popupLayout(event) {
    onLayout(event);
    const { height } = event.nativeEvent.layout;
    setLayoutHeights((heights) => (heights.at(-1) === height ? heights : [...heights, height]));
  }

  // Native maxHeight corresponds to the upstream fixture's available-height CSS cap.
  const maxHeight = scenario.growth
    ? (side === "top" ? growth.y : boundary.height - growth.y - growth.height) - 5
    : undefined;
  const contentHeight = scenario.growth
    ? grown
      ? boundary.height * 2
      : 20
    : scenario.arrow
      ? 50
      : shrunk
        ? 10
        : 100;

  React.useEffect(() => {
    let current = true;
    let measureFrame;
    const commitFrame = requestAnimationFrame(() => {
      measureFrame = requestAnimationFrame(async () => {
        const [anchorRect, popupRect, arrowRect, contentRect] = await Promise.all([
          measure(anchor),
          measure(popup.current),
          measure(arrowHost.current),
          measure(content.current),
        ]);
        if (!current) return;
        const reading = {
          bundle: NativeModules.SourceCode?.getConstants?.()?.scriptURL,
          scenario: scenario.name,
          mounted,
          isPositioned,
          side,
          align,
          grown,
          shrunk,
          boundary,
          anchor: anchorRect,
          popup: popupRect,
          arrow: arrowRect,
          content: contentRect,
          layoutHeights,
        };
        setTrace(JSON.stringify(reading));
        console.info("[anchor-device]", JSON.stringify(reading));
      });
    });
    return () => {
      current = false;
      cancelAnimationFrame(commitFrame);
      if (measureFrame != null) cancelAnimationFrame(measureFrame);
    };
  }, [
    align,
    anchor,
    arrow,
    arrowStyles.left,
    arrowStyles.top,
    boundary,
    contentHeight,
    grown,
    isPositioned,
    layoutHeights,
    left,
    mounted,
    scenario,
    shrunk,
    side,
    top,
  ]);

  return (
    <>
      <View
        ref={setFirst}
        collapsable={false}
        style={[styles.anchor, anchorStyle(scenario.anchor)]}
      />
      {scenario.second && (
        <View
          ref={setSecond}
          collapsable={false}
          style={[styles.anchor, anchorStyle(scenario.second)]}
        />
      )}
      {mounted && (
        <View
          ref={registerPopup}
          collapsable={false}
          testID="popup"
          onLayout={popupLayout}
          style={[
            position.positionerStyles,
            styles.popup,
            {
              width: scenario.arrow ? 200 : 100,
              maxHeight,
              overflow: scenario.growth ? "hidden" : "visible",
            },
          ]}
        >
          <View ref={content} collapsable={false} style={{ height: contentHeight }} />
          {arrow && (
            <View
              ref={registerArrow}
              collapsable={false}
              testID="arrow"
              style={[arrowStyles, styles.arrow]}
            />
          )}
        </View>
      )}
      <View style={styles.controls}>
        <Text accessibilityRole="header">Anchor positioning device replay</Text>
        <Text>{scenario.name}</Text>
        <View style={styles.row}>
          {scenario.arrow ? (
            <Control id="toggle-arrow" onPress={() => setArrow((value) => !value)}>
              Toggle arrow
            </Control>
          ) : scenario.growth ? (
            <Control id="grow" onPress={() => setGrown(true)}>
              Grow
            </Control>
          ) : (
            <Control id="shrink" onPress={() => setShrunk(true)}>
              Shrink
            </Control>
          )}
          {scenario.name === "reopen" &&
            (mounted ? (
              <Control id="close" onPress={() => setMounted(false)}>
                Close
              </Control>
            ) : (
              <Control id="reopen" onPress={() => setMounted(true)}>
                Reopen
              </Control>
            ))}
          {onNext && (
            <Control id="next-case" onPress={onNext}>
              Next case
            </Control>
          )}
        </View>
        {trace && (
          <Text testID="anchor-trace" accessibilityLabel={trace}>
            {side}/{align}
          </Text>
        )}
      </View>
    </>
  );
}

export default function App() {
  const surface = React.useRef(null);
  const [boundary, setBoundary] = React.useState(null);
  const [current, setCurrent] = React.useState(0);
  async function layout() {
    const frame = await measure(surface.current);
    if (frame) {
      setBoundary({ x: frame.x + inset.x, y: frame.y + inset.y, width: 320, height: 300 });
    }
  }
  return (
    <View ref={surface} collapsable={false} style={styles.surface} onLayout={layout}>
      {boundary && (
        <Positioner
          key={current}
          scenario={scenarios[current]}
          boundary={boundary}
          onNext={current < scenarios.length - 1 ? () => setCurrent((value) => value + 1) : null}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: { flex: 1, backgroundColor: "white" },
  controls: { position: "absolute", top: 62, left: 16, right: 16, gap: 4, zIndex: 1 },
  row: { flexDirection: "row", gap: 8 },
  control: { padding: 10, backgroundColor: "#dceafe" },
  anchor: { position: "absolute", backgroundColor: "#5279aa" },
  popup: { backgroundColor: "#bce9ba" },
  arrow: { width: 10, height: 5, backgroundColor: "#102b22" },
});
