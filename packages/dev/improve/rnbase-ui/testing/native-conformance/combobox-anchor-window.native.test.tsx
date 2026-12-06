import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";
import { derivePopupYogaLayout, popupYogaStyles } from "#popup-yoga-fixture";

type Box = [number, number, number, number];
type Frames = Record<
  number,
  { local: Box; window: Box; size: [number, number]; visible: Box | null }
>;
const exchange = process.env.RNBASE_COMBOBOX_ANCHOR_EXCHANGE!;
const yoga = process.env.RNBASE_NAVIGATION_YOGA_BIN!;
const size: [number, number] = [520, 760];
let measured: Frames = {};
const pending = new Map<number, ((...box: Box) => void)[]>();
const fabric = createPopupWindowHarness({
  getBoundingClientRect: ({ tag }) => measured[tag]?.window ?? [0, 0, 0, 0],
  measureInWindow({ tag }, receive) {
    if (measured[tag]) receive(...measured[tag].window);
    else pending.set(tag, [...(pending.get(tag) ?? []), receive]);
  },
});
const { Text, View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const cases = ["139", "172", "139-reversed", "172-reversed"].filter((id) =>
  new RegExp(process.env.RNBASE_COMBOBOX_ANCHOR_FILTER ?? ".").test(id),
);
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

function Fixture({
  grouped,
  inputWidth,
  outerWidth,
  report,
}: {
  grouped: boolean;
  inputWidth: number;
  outerWidth: number;
  report: (width: number) => void;
}) {
  const controls = (
    <>
      <Combobox.Input testID="input" style={{ width: inputWidth, height: 32 }} />
      <Combobox.Trigger
        testID="trigger"
        style={{ height: 28, ...(!grouped && { width: outerWidth }) }}
      >
        <Text>Open</Text>
      </Combobox.Trigger>
    </>
  );
  return (
    <View testID="surface" style={{ width: size[0], height: size[1] }}>
      <PortalHost>
        <Combobox.Root open>
          {grouped ? (
            <Combobox.InputGroup testID="group" style={{ width: outerWidth }}>
              {controls}
            </Combobox.InputGroup>
          ) : (
            controls
          )}
          <Combobox.Portal>
            <Combobox.Positioner
              testID="positioner"
              sideOffset={({ anchor }) => {
                report(anchor.width);
                return 0;
              }}
            >
              <Combobox.Popup testID="popup" style={{ width: 84, height: 26 }}>
                <Combobox.List>
                  <Combobox.Item value="One">
                    <Text>One</Text>
                  </Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </PortalHost>
    </View>
  );
}

function send(name: string, message: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(message));
  renameSync(file + ".tmp", file);
}

beforeAll(() => send("scenarios", { ids: cases }));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  pending.clear();
  measured = {};
});

it.each(cases)(
  "%s selects the mounted anchor width",
  async (id) => {
    let packet = 0;
    const grouped = id.startsWith("172");
    const [inputWidth, outerWidth] = id.endsWith("-reversed") ? [170, 92] : [120, 240];
    try {
      const widths: number[] = [];
      await React.act(async () =>
        fabric.renderer.render(
          <Fixture
            grouped={grouped}
            inputWidth={inputWidth}
            outerWidth={outerWidth}
            report={(width) => widths.push(width)}
          />,
          surface,
          null,
          true,
        ),
      );
      for (let iteration = 0; iteration < 4; iteration++) {
        const nodes = new Map<number, PopupWindowNode>();
        const tree = projectPopupWindow(find("surface")!, nodes, [...popupYogaStyles, "onLayout"]);
        const prefix = id + "-" + packet++;
        send(prefix + "-send", {
          tree,
          frames: derivePopupYogaLayout(yoga, tree, size),
          window: size,
        });
        const file = join(exchange, prefix + "-result.json");
        const limit = Date.now() + 45000;
        while (!existsSync(file) && Date.now() < limit) await wait(10);
        const frame = JSON.parse(readFileSync(file, "utf8")) as {
          window: number[];
          frames: Frames;
        };
        expect(frame.window).toEqual(size);
        const previous = measured;
        measured = frame.frames;
        await React.act(async () => {
          for (const [tag, receivers] of pending) {
            if (!measured[tag]) continue;
            pending.delete(tag);
            for (const receive of receivers) receive(...measured[tag].window);
          }
        });
        for (const [tag, node] of nodes) {
          const rect = measured[tag].local;
          if (node.props?.onLayout && !rect.every((n, i) => n === previous[tag]?.local[i])) {
            const [x, y, width, height] = rect;
            await fabric.dispatchNode(node, "topLayout", { layout: { x, y, width, height } });
          }
        }
        await React.act(() => wait(24));
      }
      const input = measured[find("input")!.tag];
      const alternative = measured[find(grouped ? "group" : "trigger")!.tag];
      for (const host of [input, alternative, measured[find("popup")!.tag]])
        expect(host.visible).not.toBeNull();
      expect(input.size[0]).toBe(inputWidth);
      expect(alternative.size[0]).toBe(outerWidth);
      send(id + "-" + inputWidth + "-observations", { widths, input, alternative });
      expect(widths.at(-1)).toBe(grouped ? alternative.window[2] : input.window[2]);
      expect(widths.at(-1)).not.toBe(grouped ? input.window[2] : alternative.window[2]);
    } finally {
      send(id + "-" + packet + "-send", { done: true });
    }
  },
  120000,
);
