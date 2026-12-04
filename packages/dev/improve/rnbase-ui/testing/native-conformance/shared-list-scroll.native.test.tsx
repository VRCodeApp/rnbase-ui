import { screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Form } from "@rnbase-ui/react/form";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { nativeBubble, nativePublicHost, withNativeHostAncestors } from "#overlay-fixture";
import { registerSharedHelper } from "#shared-upstream";

jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual("react-native/Libraries/ReactNative/RendererProxy"),
  dispatchCommand: jest.fn(),
}));

const { dispatchCommand } = require("react-native/Libraries/ReactNative/RendererProxy");
const { queryNativeRole } = require("#fixture");
type HostNode = ReturnType<typeof screen.getByTestId>;

function measure(node: HostNode, top: () => number, height: number, width: number) {
  Object.defineProperty(nativePublicHost(node), "measureInWindow", {
    configurable: true,
    value: (callback: (x: number, y: number, width: number, height: number) => void) =>
      callback(0, top(), width, height),
  });
}

for (const [name, component] of Object.entries({ Combobox, Menu, Select })) {
  let viewport: HostNode | undefined;
  let offset = 0;
  let height = 0;
  let content = 0;
  const width = 180;
  let rows: HostNode[] = [];
  let mouse: { over: HostNode; y: number } | undefined;
  let boundaryChanges = 0;
  function listWindowRect(node: HostNode) {
    let rect: { top: number; bottom: number } | undefined;
    nativePublicHost(node).measureInWindow((_x, y, _width, h) => {
      rect = { top: y, bottom: y + h };
    });
    if (!rect) throw new Error("Missing native row or viewport measurement");
    return rect;
  }
  async function pointAt(node: HostNode, y: number) {
    const nativeEvent = {
      pointerType: "mouse",
      pointerId: 1,
      clientX: width / 2,
      clientY: y,
      buttons: 0,
    };
    if (mouse && mouse.over !== node) {
      const previous = mouse.over;
      await withNativeHostAncestors(node, () =>
        nativeBubble(previous, "onPointerLeave", {
          type: "pointerleave",
          nativeEvent: { ...nativeEvent, relatedTarget: nativePublicHost(node) },
        }),
      );
      await nativeBubble(node, "onPointerEnter", { type: "pointerenter", nativeEvent });
      boundaryChanges++;
    }
    mouse = { over: node, y };
    await nativeBubble(node, "onPointerMove", { type: "pointermove", nativeEvent });
  }
  function setListScrollOffset(node: HostNode, y: number) {
    expect(node === viewport).toBe(true);
    offset = y;
    node.props.onScroll({
      nativeEvent: {
        contentOffset: { x: 0, y },
        layoutMeasurement: { width, height },
        contentSize: { width, height: content },
      },
    });
  }
  function reportLayout() {
    const node = screen.queryByTestId("scroller");
    if (!node || viewport === node) return;
    rows = queryNativeRole("getAllByRole", name === "Menu" ? "menuitem" : "option");
    viewport = node;
    offset = 0;
    height = StyleSheet.flatten(node.props.style).height;
    content = 0;
    const host = nativePublicHost(node);
    measure(node, () => 0, height, width);
    for (const row of rows) {
      const top = content;
      const itemHeight = StyleSheet.flatten(row.props.style).height;
      content += itemHeight;
      measure(row, () => top - offset, itemHeight, width);
    }
    expect(height).toBeGreaterThan(0);
    expect(content).toBeGreaterThan(height);
    dispatchCommand.mockImplementation((target: unknown, command: string, args: unknown[]) => {
      if (command !== "scrollTo") return;
      expect(target === host).toBe(true);
      expect(args).toEqual([0, expect.any(Number), false]);
      offset = Number(args[1]);
    });
    node.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
    setListScrollOffset(node, 0);
  }
  registerSharedHelper(
    `src/${name.toLowerCase()}/root/${name}Root.test.tsx`,
    "popupListConformanceTests",
    {
      [name]: component,
      Dialog,
      Button,
      Form,
      async waitSingleFrame() {
        reportLayout();
        if (mouse) {
          const { y, over } = mouse;
          const hit = rows.find((row) => {
            const rect = listWindowRect(row);
            return rect.top <= y && y < rect.bottom;
          });
          if (hit && hit !== over) await pointAt(hit, y);
        }
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      },
      listWindowRect,
      listPointer: {
        async hover(node: HostNode) {
          const rect = listWindowRect(node);
          await pointAt(node, (rect.top + rect.bottom) / 2);
        },
      },
      resetBrowserPointer: () => {
        mouse = undefined;
        boundaryChanges = 0;
      },
      withListPointer(
        callback: (context: { onTestFinished(fn: () => void): void }) => Promise<void>,
      ) {
        return async () => {
          const cleanup: Array<() => void> = [];
          try {
            await callback({ onTestFinished: (fn) => cleanup.push(fn) });
            expect(boundaryChanges).toBeGreaterThan(0);
          } finally {
            for (const fn of cleanup) fn();
          }
        };
      },
      listScrollOffset(node: HostNode) {
        expect(node === viewport).toBe(true);
        return offset;
      },
      setListScrollOffset,
    },
    { nativeFile: "shared-list-scroll.native.test.tsx" },
  );
}
