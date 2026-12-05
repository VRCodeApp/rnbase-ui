import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as React from "react";
import type { ScrollView as ScrollHost, TextInput as EditorHost, ViewStyle } from "react-native";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
} from "#popup-window-fabric";
import { derivePopupYogaLayout, popupYogaStyles } from "#popup-yoga-fixture";

const exchange = process.env.RNBASE_VISUALLY_HIDDEN_EXCHANGE!;
const yoga = process.env.RNBASE_VISUALLY_HIDDEN_YOGA!;
const surface = 1;
const windowSize = [400, 400] as const;
const fabric = createPopupWindowHarness({});
const { ScrollView, TextInput, View } = require("react-native") as typeof import("react-native");
const layoutStyles = [
  ...popupYogaStyles,
  "direction",
  "overflow",
  "minWidth",
  "flexGrow",
  "padding",
  "paddingTop",
  "margin",
  "borderWidth",
];
type Direction = "ltr" | "rtl";
type Box = [number, number, number, number];
type Frame = {
  density: number;
  bounds: Record<
    string,
    { tag: number; window: Box; local: Box; direction: number; visible: boolean }
  >;
  focus: number;
  scroll: null | {
    kind: string;
    viewport: [number, number];
    content: [number, number];
    offset: [number, number];
    scrollable: [boolean, boolean];
  };
  events: { type: string; tag: number }[];
};

let index = 0;
const tag = (name: string) => fabric.find(surface, name)!.tag;

function send(request: object) {
  const file = join(exchange, `${index}-request.json`);
  writeFileSync(file + ".tmp", JSON.stringify(request));
  renameSync(file + ".tmp", file);
}

async function receive(): Promise<Frame[]> {
  const file = join(exchange, `${index++}-response.json`);
  const deadline = Date.now() + 60_000;
  while (!existsSync(file) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  if (!existsSync(file)) throw new Error(`No Android window response for ${file}`);
  return (JSON.parse(readFileSync(file, "utf8")) as { frames: Frame[] }).frames;
}

jest.setTimeout(240_000);
afterAll(() => send({ done: true }));

async function measure(
  scene: string,
  content: React.ReactNode,
  actions: (() => void)[],
  observations: string[],
) {
  try {
    await React.act(async () => {
      fabric.renderer.render(
        <View testID="root" collapsable={false}>
          {content}
        </View>,
        surface,
      );
    });
    const nodes = new Map();
    const tree = projectPopupWindow(
      fabric.find(surface, "root")!,
      nodes,
      [...layoutStyles, "transform", "scrollsChildToFocus"],
      ["AndroidHorizontalScrollView", "AndroidHorizontalScrollContentView"],
    );
    const frames = derivePopupYogaLayout(yoga, tree, windowSize, layoutStyles);
    takePopupFocusCommands(fabric);
    const commands = [];
    for (const action of actions) {
      await React.act(async () => action());
      const batch = takePopupFocusCommands(fabric, ["scrollTo", "scrollToEnd"]);
      expect(batch).toHaveLength(1);
      commands.push(batch);
    }
    send({
      scene,
      tree,
      frames,
      commands,
      viewport: fabric.find(surface, "viewport")?.tag,
      observations: Object.fromEntries(observations.map((name) => [name, tag(name)])),
    });
    const snapshots = await receive();
    expect(snapshots).toHaveLength(commands.length + 1);
    expect(snapshots[0].density).toBe(1);
    return snapshots;
  } finally {
    await React.act(async () => fabric.renderer.stopSurface(surface));
    fabric.reset();
  }
}

export async function checkHiddenWidth(
  name: string,
  style: ViewStyle,
  scrollerDirection: Direction,
  contentDirection: Direction,
) {
  async function layout(control: boolean) {
    const viewport = React.createRef<ScrollHost>();
    const [before, end] = await measure(
      `${control ? "wide" : name}-${scrollerDirection}-${contentDirection}`,
      <ScrollView
        ref={viewport}
        horizontal
        testID="viewport"
        style={{
          width: 100,
          height: 100,
          flexGrow: 0,
          flexShrink: 0,
          direction: scrollerDirection,
        }}
      >
        <View
          testID="translated"
          style={{
            minWidth: 100,
            height: 60,
            direction: contentDirection,
            transform: [{ translateY: 20 }],
          }}
        >
          <TextInput
            testID="editor"
            accessibilityRole="radio"
            style={control ? { width: 160, height: 30 } : style}
            showSoftInputOnFocus={false}
          />
        </View>
      </ScrollView>,
      [() => viewport.current!.scrollToEnd({ animated: false })],
      ["viewport", "translated", "editor"],
    );
    expect(before.scroll?.kind).toBe("ReactHorizontalScrollView");
    expect(before.scroll?.viewport).toEqual([100, 100]);
    expect(before.scroll?.content[0]).toBe(control ? 160 : 100);
    expect(before.bounds.viewport.direction).toBe(scrollerDirection === "rtl" ? 1 : 0);
    expect(before.bounds.translated.direction).toBe(contentDirection === "rtl" ? 1 : 0);
    expect(before.bounds.translated.window[1] - before.bounds.viewport.window[1]).toBe(20);
    expect(end.scroll?.offset).toEqual([control ? 60 : 0, 0]);
    expect(end.scroll?.scrollable).toEqual([control, false]);
    if (!control) {
      const pinned = name === "visuallyHiddenInputPinned";
      expect(before.bounds.editor.local).toEqual([
        0,
        pinned ? 0 : -1,
        pinned ? 0 : 1,
        pinned ? 0 : 1,
      ]);
    }
  }
  await layout(false);
  if (name === "visuallyHidden" && contentDirection === "ltr") await layout(true);
}

export async function checkHiddenFocus(name: string, style: ViewStyle) {
  async function layout(
    scene: string,
    editorStyle: ViewStyle,
    offset: number,
    scrollsChildToFocus?: boolean,
  ) {
    const viewport = React.createRef<ScrollHost>();
    const editor = React.createRef<EditorHost>();
    const [initial, before, focused, blurred] = await measure(
      scene,
      <ScrollView
        ref={viewport}
        testID="viewport"
        style={{ width: 300, height: 160, flexGrow: 0, flexShrink: 0 }}
        scrollsChildToFocus={scrollsChildToFocus}
      >
        <View testID="content" style={{ height: 5000, paddingTop: 2000 }}>
          <TextInput
            ref={editor}
            testID="editor"
            accessibilityRole="checkbox"
            style={editorStyle}
            showSoftInputOnFocus={false}
          />
        </View>
      </ScrollView>,
      [
        () => viewport.current!.scrollTo({ y: 1500, animated: false }),
        () => editor.current!.focus(),
        () => editor.current!.blur(),
      ],
      ["viewport", "content", "editor"],
    );
    expect(initial.scroll?.kind).toBe("ReactScrollView");
    expect(initial.scroll?.viewport).toEqual([300, 160]);
    expect(initial.scroll?.content).toEqual([300, 5000]);
    expect(before.scroll?.offset).toEqual([0, 1500]);
    const editorTag = focused.bounds.editor.tag;
    expect(before.focus).not.toBe(editorTag);
    expect(focused.focus).toBe(editorTag);
    expect(focused.events).toContainEqual(
      expect.objectContaining({ tag: editorTag, type: "topFocus" }),
    );
    expect(focused.scroll?.offset).toEqual([0, offset]);
    expect(focused.events.filter(({ type }) => type === "topScroll")).toEqual(
      scrollsChildToFocus === false
        ? []
        : [
            expect.objectContaining({
              tag: focused.bounds.viewport.tag,
              payload: expect.objectContaining({ contentOffset: { x: 0, y: offset } }),
            }),
          ],
    );
    expect(blurred.focus).not.toBe(editorTag);
    expect(blurred.events).toContainEqual(
      expect.objectContaining({ tag: editorTag, type: "topBlur" }),
    );
  }
  // The stock Android scroller brings focused descendants into view, even at zero size.
  await layout(`${name}-focused`, style, 0);
  await layout(`${name}-focus-with-scroll-disabled`, style, 1500, false);
  if (name === "visuallyHidden") {
    await layout("visible-focus", { width: 100, height: 40 }, 1880);
  }
}

export async function checkHiddenBounds(style: ViewStyle) {
  async function layout(scene: string, hiddenStyle: ViewStyle) {
    const [frame] = await measure(
      scene,
      <>
        <View testID="window-hidden" style={hiddenStyle} />
        <View
          testID="container"
          style={{ position: "absolute", left: 10, top: 60, width: 100, height: 60 }}
        >
          <View style={{ height: 26 }} />
          <View testID="container-hidden" style={hiddenStyle} />
          <View testID="next" style={{ height: 10 }} />
        </View>
      </>,
      [],
      ["window-hidden", "container", "container-hidden", "next"],
    );
    return frame.bounds;
  }
  const hidden = await layout("bounds", style);
  expect(hidden["window-hidden"].window).toEqual([0, -1, 1, 1]);
  expect(hidden["window-hidden"].visible).toBe(false);
  expect(hidden["container-hidden"].window).toEqual([10, 59, 1, 1]);
  expect(hidden.next.local[1]).toBe(26);

  const control = await layout("in-flow-bounds", { width: 1, height: 1 });
  expect(control["window-hidden"].window).toEqual([0, 0, 1, 1]);
  expect(control["window-hidden"].visible).toBe(true);
  expect(control.next.local[1]).toBe(27);
}
