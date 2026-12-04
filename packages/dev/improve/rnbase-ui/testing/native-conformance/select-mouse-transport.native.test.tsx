import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { Select as SelectTypes } from "@rnbase-ui/react/select";
import { dispatchMousePhase, type MousePhase } from "#android-choice-mouse";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.unmock("react-native/Libraries/Text/Text");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);

type Sample = MousePhase & { host: string };
type Held = { events: Sample[] };
type ItemClick = NonNullable<SelectTypes.Item.Props["onClick"]>;
const recorded = require(
  process.env.RNBASE_SELECT_MOUSE_EVENTS ??
    "./android-drawer-text-selection/select-mouse-events.json",
) as Record<string, Held> & {
  arrow: {
    entered: Sample[];
    stationary: Sample[];
    moved: Sample[];
    leave: Sample[];
    viewport: number;
    content: number;
    offsetAfterScrollTo40: number;
  };
};
const surface = 1;
let rowMeasurement: (() => void) | undefined;
const fabric = createFabricHarness({
  viewFocus: true,
  getBoundingClientRect(node) {
    const id = node.props?.testID;
    const row = id && /^item-(\d+)$/.exec(id);
    if (row) return [100, 100 + Number(row[1]) * 40, 200, 40];
    if (id === "list") return [100, 100, 200, 200];
    if (id === "trigger") return [100, 100, 100, 40];
    return [100, 140, 100, 40];
  },
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { ScrollView, View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");

const mount = (tree: React.ReactElement) =>
  React.act(async () => fabric.renderer.render(tree, surface, null, true));
const advance = (ms: number) => React.act(() => jest.advanceTimersByTimeAsync(ms));
const find = (id: string) => fabric.find(surface, id);

async function send(samples: Sample[], itemName?: string) {
  for (const sample of samples) {
    const host = sample.host === "one" && itemName ? itemName : sample.host;
    // Release may unmount the popup before Android reports a sibling's exit.
    if (!find(host)) {
      expect(["topPointerLeave", "topPointerOut"]).toContain(sample.type);
      continue;
    }
    await dispatchMousePhase(fabric, surface, host, sample);
  }
}

function opening(replay: Held) {
  const down = replay.events.findIndex(({ type }) => type === "topPointerDown");
  expect(down).toBeGreaterThanOrEqual(0);
  return [replay.events.slice(0, down + 1), replay.events.slice(down + 1)] as const;
}

beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  fabric.dispatchCommand.mockClear();
  rowMeasurement = undefined;
  jest.useRealTimers();
});

describe("Select Android mouse transport", () => {
  it.each([
    { replay: "quick", name: "placeholder on quick release", dispatch: 250 },
    {
      replay: "quick-aligned",
      name: "aligned value on quick release",
      dispatch: 250,
      initial: "one",
    },
    { replay: "drag", name: "click callback on held drag", dispatch: 100, value: "one" },
    {
      replay: "drag",
      name: "non-instant close on held drag",
      dispatch: 100,
      value: "a",
      unaligned: true,
    },
    { replay: "drag", name: "click veto on held drag", dispatch: 100, veto: true },
    { replay: "drag", name: "disabled option on held drag", dispatch: 100, disabled: true },
    {
      replay: "cross",
      name: "accumulated movement across options",
      dispatch: 100,
      initial: "one",
      value: "three",
    },
    { replay: "small", name: "small movement before the delay", dispatch: 100, initial: "one" },
    {
      replay: "delay",
      name: "small movement after the delay",
      dispatch: 500,
      initial: "one",
      value: "two",
    },
    {
      replay: "hover-disabled",
      name: "selection without hover highlighting",
      dispatch: 500,
      value: "two",
      hover: false,
    },
    {
      replay: "hover-disabled",
      name: "highlighting enabled on the same option crossing",
      dispatch: 500,
      initial: "one",
      value: "two",
      hover: true,
    },
    {
      replay: "delay",
      name: "slow input dispatched in the same JS turn",
      dispatch: 0,
      initial: "one",
      value: "two",
    },
    { replay: "small", name: "quick input dispatched late in JS", dispatch: 500, initial: "one" },
  ])(
    "replays $name",
    async ({ replay, dispatch, initial, value, disabled, hover, veto, unaligned }) => {
      const onClick = jest.fn<ReturnType<ItemClick>, Parameters<ItemClick>>((event) => {
        if (veto) event.preventBaseUIHandler();
      });
      const onOpenChange = jest.fn();
      const onValueChange = jest.fn();
      const closingInstants: SelectTypes.Popup.State["instant"][] = [];
      const options =
        replay === "quick"
          ? ["sans", "serif", "mono", "cursive"]
          : unaligned
            ? ["a", "b"]
            : replay === "cross"
              ? ["one", "two", "three"]
              : ["one", "two"];
      const labels: Record<string, string> = {
        sans: "Sans-serif",
        serif: "Serif",
        mono: "Monospace",
        cursive: "Cursive",
      };
      await mount(
        <PortalHost>
          <View testID="background">
            <Select.Root
              defaultValue={initial}
              highlightItemOnHover={hover}
              onOpenChange={onOpenChange}
              onValueChange={onValueChange}
            >
              <Select.Trigger testID="trigger">
                <Select.Value placeholder="Select font" />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner alignItemWithTrigger={!unaligned && replay !== "hover-disabled"}>
                  <Select.Popup
                    testID="popup"
                    style={(state) => {
                      if (!state.open) closingInstants.push(state.instant);
                      return {};
                    }}
                  >
                    {options.map((option) => (
                      <Select.Item
                        key={option}
                        value={option}
                        testID={option}
                        style={({ highlighted }) => ({ opacity: highlighted ? 1 : 0.5 })}
                        disabled={disabled && option === "one"}
                        onClick={onClick}
                      >
                        {labels[option] ?? option}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </View>
        </PortalHost>,
      );
      expect(find("trigger")?.props?.accessibilityState).toMatchObject({ expanded: false });
      const [start, rest] = opening(recorded[replay]!);
      await send(start);
      expect(find("trigger")?.props?.accessibilityState).toMatchObject({ expanded: true });
      expect(find("popup")).toBeDefined();
      await advance(dispatch);
      const release = rest.findIndex(({ type }) => type === "topPointerUp");
      expect(release).toBeGreaterThanOrEqual(0);
      await send(rest.slice(0, release), options[0]);
      if (hover !== undefined) expect(find("two")?.props?.opacity).toBe(hover ? 1 : 0.5);
      await send(rest.slice(release), options[0]);
      expect(onValueChange.mock.calls.map(([selected]) => selected)).toEqual(value ? [value] : []);
      expect(onClick).toHaveBeenCalledTimes(value || veto ? 1 : 0);
      expect(onOpenChange.mock.calls.map(([open, detail]) => [open, detail.reason])).toEqual(
        value
          ? [
              [true, "trigger-press"],
              [false, "item-press"],
            ]
          : [[true, "trigger-press"]],
      );
      expect(find("trigger")?.props?.accessibilityState).toMatchObject({ expanded: !value });
      if (value) {
        expect(onClick.mock.calls[0]?.[0].nativeEvent).toMatchObject({
          pointerType: "mouse",
          buttons: 0,
        });
        expect(closingInstants).not.toHaveLength(0);
        expect(closingInstants[0]).toBeUndefined();
      }
    },
  );

  it.each([
    { replay: "slip", closed: false },
    { replay: "outside", closed: true },
  ])("preserves the measured trigger tolerance for $replay", async ({ replay, closed }) => {
    const onOpenChange = jest.fn();
    await mount(
      <PortalHost>
        <View testID="background">
          <Select.Root modal={false} onOpenChange={onOpenChange}>
            <Select.Trigger testID="trigger">Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner alignItemWithTrigger={false}>
                <Select.Popup testID="popup">
                  <Select.Item value="one" testID="one">
                    one
                  </Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </View>
      </PortalHost>,
    );
    const [start, rest] = opening(recorded[replay]!);
    await send(start);
    await send(rest);
    expect(find("trigger")?.props?.accessibilityState).toMatchObject({ expanded: !closed });
    expect(onOpenChange.mock.calls.map(([open, detail]) => [open, detail.reason])).toEqual(
      closed
        ? [
            [true, "trigger-press"],
            [false, "cancel-open"],
          ]
        : [[true, "trigger-press"]],
    );
  });

  it.each([false, true])(
    "applies the stock ScrollView command and stops on pointer leave (pending measurement: %s)",
    async (pending) => {
      const arrow = recorded.arrow;
      const measuredList = React.createRef<React.ComponentRef<typeof ScrollView>>();
      await mount(
        <PortalHost>
          <View testID="background">
            <Select.Root open modal={false}>
              <Select.Trigger testID="trigger">Open</Select.Trigger>
              <Select.Portal>
                <Select.Positioner alignItemWithTrigger={false}>
                  <Select.Popup testID="popup">
                    <Select.ScrollUpArrow keepMounted testID="up" />
                    <Select.List testID="list" render={<ScrollView ref={measuredList} />}>
                      {Array.from({ length: 10 }, (_, index) => (
                        <Select.Item key={index} testID={`item-${index}`} value={`item-${index}`}>
                          Item {index}
                        </Select.Item>
                      ))}
                    </Select.List>
                    <Select.ScrollDownArrow keepMounted testID="down" />
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </View>
        </PortalHost>,
      );
      await fabric.dispatch(surface, "list", "topScroll", {
        contentOffset: { x: 0, y: 0 },
        layoutMeasurement: { width: 200, height: arrow.viewport },
        contentSize: { width: 200, height: arrow.content },
      });
      if (pending) {
        const viewport = measuredList.current!.getNativeScrollRef()!;
        const measure = viewport.measureInWindow.bind(viewport);
        viewport.measureInWindow = (callback) => {
          rowMeasurement = () => measure(callback);
        };
      }
      const arrowEvents = (events: Sample[]) => events.filter(({ host }) => host === "down");
      await send(arrowEvents(arrow.entered));
      await advance(30);
      expect(arrow.stationary).toEqual([]);
      await send(arrowEvents(arrow.moved));
      await advance(15);
      const commands = () =>
        fabric.dispatchCommand.mock.calls
          .filter(([, command]) => command === "scrollTo")
          .map(([target, , args]) => [target.tag, args]);
      const expected = [[find("list")!.tag, [0, arrow.offsetAfterScrollTo40, false]]];
      expect(commands()).toEqual(pending ? [] : expected);
      await send(arrowEvents(arrow.leave));
      if (pending) {
        expect(rowMeasurement).toBeDefined();
        await React.act(async () => rowMeasurement!());
      }
      await advance(400);
      expect(commands()).toEqual(pending ? [] : expected);
    },
  );
});
