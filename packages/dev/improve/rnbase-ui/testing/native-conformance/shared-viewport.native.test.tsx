import * as React from "react";
import { Animated, StyleSheet } from "react-native";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import {
  act,
  fireEvent,
  isHiddenFromAccessibility,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { registerSharedHelper } from "#shared-upstream";

type ViewportFixture = {
  createComponent: (props: {
    root?: { open: boolean; onOpenChange?: (open: boolean) => void };
    portal?: { keepMounted: boolean };
    positioner?: {
      "data-testid": string;
      side: Side;
      anchor: {
        measureInWindow(receive: (x: number, y: number, w: number, h: number) => void): void;
      };
      collisionAvoidance: { side: "none" };
    };
    popup?: { "data-testid": string };
    triggers: Array<{
      children: string;
      payload?: string | number | undefined;
      "data-testid": string;
      style: { position: "absolute"; left: number; top: number };
    }>;
    viewport: { "data-testid": string; transitionDuration: number };
    renderContent: (payload: string | number | undefined) => string;
  }) => React.JSX.Element;
  openOn: "click" | "focus";
};

type Side = "top" | "bottom" | "left" | "right" | "inline-start" | "inline-end";
type PhysicalSide = "top" | "bottom" | "left" | "right";
type AnchorCase = { side: Side; direction: "ltr" | "rtl"; edge: PhysicalSide };

const anchorCases: AnchorCase[] = [
  { side: "top", direction: "ltr", edge: "top" },
  { side: "top", direction: "rtl", edge: "top" },
  { side: "bottom", direction: "ltr", edge: "bottom" },
  { side: "bottom", direction: "rtl", edge: "bottom" },
  { side: "left", direction: "ltr", edge: "left" },
  { side: "left", direction: "rtl", edge: "left" },
  { side: "right", direction: "ltr", edge: "right" },
  { side: "right", direction: "rtl", edge: "right" },
  { side: "inline-start", direction: "ltr", edge: "left" },
  { side: "inline-start", direction: "rtl", edge: "right" },
  { side: "inline-end", direction: "ltr", edge: "right" },
  { side: "inline-end", direction: "rtl", edge: "left" },
];

function registerNative({ createComponent, openOn }: ViewportFixture) {
  type Options = Pick<
    Parameters<ViewportFixture["createComponent"]>[0],
    "root" | "portal" | "popup"
  > & {
    positions?: number[][];
    firstPayload?: number;
  };
  function element(transitionDuration: number, options: Options = {}) {
    const {
      positions = [
        [10, 10],
        [200, 100],
        [100, 50],
      ],
      firstPayload = 0,
      ...props
    } = options;
    return createComponent({
      ...props,
      triggers: positions.map(([left, top], index) => ({
        children: `Trigger ${index + 1}`,
        payload: firstPayload + index,
        "data-testid": `trigger${index + 1}`,
        style: { position: "absolute", left, top },
      })),
      viewport: { "data-testid": "viewport", transitionDuration },
      renderContent: (payload) => `Content ${payload}`,
    });
  }

  const layer = (name: "current" | "previous") =>
    screen.container.queryAll((node) => node.props[`data-${name}`] !== undefined)[0];

  async function activate(index: number) {
    const target = screen.getByTestId(`trigger${index}`);
    const event = {
      nativeEvent: { type: openOn === "click" ? "press" : "focus" },
      preventDefault() {},
      stopPropagation() {},
    };
    if (openOn === "click") await fireEvent.press(target, event);
    else await fireEvent(target, "focus", event);
  }

  describe("Viewport conformance", () => {
    it.each(anchorCases)(
      "anchors the popup for side=$side in $direction mode",
      async ({ side, direction, edge }) => {
        const component = createComponent({
          root: { open: true },
          triggers: [
            {
              children: "Trigger",
              "data-testid": "trigger",
              style: { position: "absolute", left: 140, top: 124 },
            },
          ],
          positioner: {
            "data-testid": "positioner",
            side,
            anchor: { measureInWindow: (receive) => receive(140, 124, 40, 24) },
            collisionAvoidance: { side: "none" },
          },
          popup: { "data-testid": "popup" },
          viewport: { "data-testid": "viewport", transitionDuration: 0 },
          renderContent: () => "Content",
        });
        await render(<DirectionProvider direction={direction}>{component}</DirectionProvider>);
        const positioner = screen.getByTestId("positioner");
        const popup = within(positioner).getByTestId("popup");
        expect(within(popup).getByTestId("viewport")).toHaveTextContent("Content");
        for (const { width, height } of [
          { width: 80, height: 40 },
          { width: 116, height: 64 },
        ]) {
          await fireEvent.layout(positioner, { x: 0, y: 0, width, height });
          const origin = {
            top: { left: 160 - width / 2, top: 124 - height },
            bottom: { left: 160 - width / 2, top: 148 },
            left: { left: 140 - width, top: 136 - height / 2 },
            right: { left: 180, top: 136 - height / 2 },
          }[edge];
          await waitFor(() => expect(positioner).toHaveStyle({ position: "absolute", ...origin }));
          const popupStyle = StyleSheet.flatten(popup.props.style) ?? {};
          for (const inset of ["left", "top", "right", "bottom"] as const) {
            expect(popupStyle[inset] ?? 0).toBe(0);
          }
          expect(popup).toBeVisible();
        }
      },
    );
    describe("morphing containers", () => {
      beforeEach(() => {
        jest.useFakeTimers();
        // The RN Jest preset completes native-driver animations on the first frame.
        // Exercise the same timing animation on the JS driver so its actual duration elapses.
        const timing = Animated.timing;
        jest
          .spyOn(Animated, "timing")
          .mockImplementation((value, config) =>
            timing(value, { ...config, useNativeDriver: false }),
          );
      });
      afterEach(() => jest.useRealTimers());

      it("creates morphing containers during transitions", async () => {
        const view = await render(element(300));
        await activate(1);
        expect(layer("current")).toHaveTextContent("Content 0");
        const viewport = screen.getByTestId("viewport");
        expect(viewport.props["data-transitioning"]).toBeUndefined();
        expect(viewport.props["data-activation-direction"]).toBeUndefined();
        await fireEvent.layout(layer("current"), { x: 0, y: 0, width: 120, height: 48 });

        await activate(2);
        const previous = layer("previous");
        expect(previous).toHaveTextContent("Content 0");
        expect(previous).toHaveProp("pointerEvents", "none");
        expect(isHiddenFromAccessibility(previous)).toBe(true);
        expect(previous).toHaveStyle({ width: 120, height: 48 });
        expect(viewport).toHaveProp("data-transitioning", "");
        expect(viewport.props["data-activation-direction"].split(" ")).toEqual(["right", "down"]);
        expect(layer("current")).toHaveTextContent("Content 1");

        await act(() => jest.advanceTimersByTime(280));
        expect(layer("previous")).toBe(previous);
        await act(() => jest.advanceTimersByTime(40));
        expect(layer("previous")).toBeUndefined();
        expect(layer("current")).toBeVisible();
        expect(viewport.props["data-transitioning"]).toBeUndefined();

        await view.rerender(element(0));
        await activate(1);
        expect(layer("current")).toHaveTextContent("Content 0");
        expect(layer("previous")).toBeUndefined();
        expect(viewport.props["data-transitioning"]).toBeUndefined();
      });

      it("sets `data-activation-direction` from the previous to the new trigger", async () => {
        await render(
          element(200, {
            positions: [
              [200, 100],
              [10, 10],
            ],
          }),
        );
        await activate(1);
        const previous = layer("current");
        const viewport = screen.getByTestId("viewport");
        expect(layer("current")).toHaveTextContent("Content 0");
        expect(layer("current")).toBeVisible();
        expect(viewport.props["data-activation-direction"]).toBeUndefined();
        await activate(2);
        expect(viewport).toHaveProp("data-activation-direction", "left up");
        expect(layer("current")).toHaveTextContent("Content 1");
        expect(layer("previous")).toBe(previous);
      });

      it("creates morphing containers after a kept-mounted popup closes and reopens", async () => {
        let setOpenExternal: React.Dispatch<React.SetStateAction<boolean>>;
        function Test() {
          const [open, setOpen] = React.useState(false);
          setOpenExternal = setOpen;
          return element(200, {
            positions: [
              [0, 0],
              [0, 0],
            ],
            root: { open, onOpenChange: setOpen },
            portal: { keepMounted: true },
            popup: { "data-testid": "popup" },
          });
        }
        await render(<Test />);
        await activate(1);
        const popup = screen.getByTestId("popup");
        expect(screen.getByText("Content 0")).toBeVisible();
        await activate(2);
        expect(layer("previous")).toHaveTextContent("Content 0");
        await act(() => jest.advanceTimersByTime(240));
        expect(layer("previous")).toBeUndefined();
        await act(() => setOpenExternal(false));
        await waitFor(() => {
          expect(popup).toBeOnTheScreen();
          expect(popup).not.toBeVisible();
          expect(popup).not.toHaveProp("data-ending-style");
        });
        await activate(1);
        await waitFor(() => expect(screen.getByText("Content 0")).toBeVisible());
        expect(screen.getByTestId("popup")).toBe(popup);
        const reopened = layer("current");
        await fireEvent.layout(reopened, { x: 0, y: 0, width: 120, height: 48 });
        await activate(2);
        const previous = layer("previous");
        expect(previous).toBe(reopened);
        expect(previous).toHaveTextContent("Content 0");
        expect(previous).toHaveStyle({
          position: "absolute",
          top: 0,
          left: 0,
          width: 120,
          height: 48,
        });
        expect(previous).toHaveProp("pointerEvents", "none");
        expect(isHiddenFromAccessibility(previous)).toBe(true);
        await waitFor(() => expect(screen.getByText("Content 1")).toBeVisible());
        await act(() => jest.advanceTimersByTime(240));
        expect(layer("previous")).toBeUndefined();
      });

      it("shows the latest content after rapid trigger changes", async () => {
        await render(
          element(1_000, {
            firstPayload: 1,
            positions: [
              [30, 10],
              [200, 100],
              [10, 60],
            ],
          }),
        );
        await activate(1);
        const viewport = screen.getByTestId("viewport");
        for (const { from, to, direction, width, height } of [
          { from: 1, to: 2, direction: "right down", width: 120, height: 48 },
          { from: 2, to: 3, direction: "left up", width: 140, height: 56 },
          { from: 3, to: 1, direction: "right up", width: 100, height: 40 },
        ]) {
          const previous = layer("current");
          await fireEvent.layout(previous, { x: 0, y: 0, width, height });
          await activate(to);
          expect(layer("current")).toHaveTextContent(`Content ${to}`);
          expect(layer("previous")).toBe(previous);
          expect(previous).toHaveTextContent(`Content ${from}`);
          expect(previous).toHaveStyle({ position: "absolute", left: 0, width, height });
          expect(viewport).toHaveProp("data-activation-direction", direction);
          expect(viewport).toHaveProp("data-transitioning", "");
          await act(() => jest.advanceTimersByTime(350));
          expect(layer("previous")).toBe(previous);
        }
        // The first superseded animation would have completed by now.
        expect(layer("previous")).toHaveTextContent("Content 3");
        const latest = layer("current");
        await act(() => jest.advanceTimersByTime(700));
        expect(layer("previous")).toBeUndefined();
        expect(layer("current")).toBe(latest);
        expect(latest).toHaveTextContent("Content 1");
        expect(latest).toBeVisible();
        expect(viewport.props["data-transitioning"]).toBeUndefined();
      });

      it("keeps the latest transition active during rapid trigger changes", async () => {
        await render(element(10_000));
        await activate(1);
        await activate(2);
        expect(layer("previous")).toHaveTextContent("Content 0");
        await act(() => jest.advanceTimersByTime(100));

        await activate(3);
        const current = layer("current");
        expect(current).toHaveTextContent("Content 2");
        expect(layer("previous")).toHaveTextContent("Content 1");
        const viewport = screen.getByTestId("viewport");
        await act(() => jest.advanceTimersByTime(9_950));
        expect(viewport).toHaveProp("data-transitioning", "");
        expect(layer("previous")).toHaveTextContent("Content 1");

        await act(() => jest.advanceTimersByTime(100));
        expect(layer("previous")).toBeUndefined();
        expect(layer("current")).toBe(current);
        expect(current).toBeVisible();
        expect(viewport.props["data-transitioning"]).toBeUndefined();
      });

      it("cleans up the transition when a lagging payload remounts the current container", async () => {
        const duration = 320;
        const payloadDelay = 64;
        let setPayload: React.Dispatch<React.SetStateAction<string | undefined>>;

        function Test() {
          const [payload, updatePayload] = React.useState<string>();
          setPayload = updatePayload;
          return createComponent({
            triggers: [
              {
                children: "Trigger 1",
                "data-testid": "trigger1",
                style: { position: "absolute", left: 10, top: 10 },
              },
              {
                children: "Trigger 2",
                payload,
                "data-testid": "trigger2",
                style: { position: "absolute", left: 200, top: 100 },
              },
            ],
            viewport: { "data-testid": "viewport", transitionDuration: duration },
            renderContent: (value) => `Content ${String(value)}`,
          });
        }

        await render(<Test />);
        await activate(1);
        const initial = layer("current");
        expect(initial).toHaveTextContent("Content undefined");
        await fireEvent.layout(initial, { x: 0, y: 0, width: 120, height: 48 });

        await activate(2);
        const previous = layer("previous");
        const beforePayload = layer("current");
        expect(previous).toBe(initial);
        expect(previous).toHaveStyle({ width: 120, height: 48, opacity: 1 });
        expect(previous).toHaveProp("pointerEvents", "none");
        expect(isHiddenFromAccessibility(previous)).toBe(true);
        expect(beforePayload).toHaveStyle({ opacity: 0 });
        expect(beforePayload).toHaveTextContent("Content undefined");

        await act(() => jest.advanceTimersByTime(payloadDelay));
        await act(() => setPayload("ready"));

        const current = layer("current");
        expect(current).not.toBe(beforePayload);
        expect(current).toHaveTextContent("Content ready");
        expect(current).toHaveStyle({ opacity: 0 });
        expect(layer("previous")).toBe(previous);

        // The old animation would have ended here. The remounted content still has an exit layer.
        await act(() => jest.advanceTimersByTime(duration - payloadDelay / 2));
        expect(layer("previous")).toBe(previous);
        expect(layer("current")).toBe(current);

        await act(() => jest.advanceTimersByTime(payloadDelay));
        expect(layer("previous")).toBeUndefined();
        expect(screen.queryByText("Content undefined", { includeHiddenElements: true })).toBeNull();
        expect(layer("current")).toBe(current);
        expect(current).toBeVisible();
        expect(screen.getByTestId("viewport").props["data-transitioning"]).toBeUndefined();
      });
    });
  });
}

const helper = "viewportConformanceTests";
registerSharedHelper(
  "src/menu/viewport/MenuViewport.test.tsx",
  helper,
  { Menu },
  { registerNative },
);
registerSharedHelper(
  "src/popover/viewport/PopoverViewport.test.tsx",
  helper,
  { Popover },
  { registerNative },
);
registerSharedHelper(
  "src/preview-card/viewport/PreviewCardViewport.test.tsx",
  helper,
  { PreviewCard },
  { registerNative },
);
registerSharedHelper(
  "src/tooltip/viewport/TooltipViewport.test.tsx",
  helper,
  { Tooltip },
  { registerNative },
);
