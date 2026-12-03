import * as React from "react";
import { Select } from "@rnbase-ui/react/select";
import { act, fireEvent, screen } from "@testing-library/react-native";

const { renderFixture, queryNativeRole } = require("#fixture");
const { collectionKeyEvent } = require("#collection-fixture");
const {
  expectSelectKeyboardFocus,
  renderSelectKeyboardFixture,
  selectKeyboard,
  selectKeyboardPointer,
  selectKeyboardRef,
} = require("#select-keyboard-fixture");

type Measure = (x: number, y: number, width: number, height: number) => void;
type ItemClick = NonNullable<Select.Item.Props["onClick"]>;
type SelectionScenario = {
  choices?: { value: string; label: string }[];
  initial?: string;
  disabled?: string;
  hover?: boolean;
  steps: [option: string, delta: number][];
  time: number;
  selection?: string;
  align?: boolean;
};
const anchor = { measureInWindow: (receive: Measure) => receive(100, 100, 100, 40) };
const host = (id: string) => screen.getByTestId(id, { includeHiddenElements: true });
const options = ["one", "two", "three"].map((value) => ({ value, label: value }));

function HeldSelect({
  choices = options.slice(0, 2),
  defaultValue,
  disabled,
  highlightItemOnHover,
  multiple,
  onClick,
  onOpenChange,
  onValueChange,
  optionRef,
  defaultOpen,
  align,
  popupClassName,
  placeholder = multiple ? "Select items" : "Select font",
}: {
  choices?: typeof options;
  defaultValue?: string;
  disabled?: string;
  highlightItemOnHover?: boolean;
  multiple?: boolean;
  onClick?: ItemClick;
  onOpenChange?: Select.Root.Props<string>["onOpenChange"];
  onValueChange?: Select.Root.Props<string, boolean>["onValueChange"];
  optionRef?: React.RefObject<React.ComponentRef<typeof Select.Item> | null>;
  defaultOpen?: boolean;
  align?: boolean;
  popupClassName?: Select.Popup.Props["className"];
  placeholder?: string;
}) {
  const trackTrigger = selectKeyboardRef("trigger");
  return (
    <Select.Root<string, boolean>
      items={choices}
      defaultValue={defaultValue}
      defaultOpen={defaultOpen}
      multiple={multiple}
      highlightItemOnHover={highlightItemOnHover}
      onOpenChange={onOpenChange}
      onValueChange={onValueChange}
    >
      <Select.Trigger
        testID="trigger"
        ref={(element) => {
          if (element)
            Object.defineProperty(element, "measureInWindow", {
              configurable: true,
              value: anchor.measureInWindow,
            });
          trackTrigger(element);
        }}
      >
        <Select.Value testID="value" placeholder={placeholder}>
          {multiple
            ? (value) => (Array.isArray(value) && value.length ? value.join(", ") : "Select items")
            : undefined}
        </Select.Value>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner testID="positioner" anchor={anchor} alignItemWithTrigger={align}>
          <Select.Popup testID="popup" className={popupClassName} ref={selectKeyboardRef("popup")}>
            {choices.map(({ value, label }) => {
              const trackOption = selectKeyboardRef(value);
              return (
                <Select.Item
                  key={value}
                  value={value}
                  testID={value}
                  disabled={disabled === value}
                  ref={(element) => {
                    if (optionRef && value === "two") optionRef.current = element;
                    trackOption(element);
                  }}
                  onClick={onClick}
                >
                  {label}
                </Select.Item>
              );
            })}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

function mouse() {
  let x = 150;
  let y = 120;
  return async (
    target: string,
    type: "pointerDown" | "pointerEnter" | "pointerMove" | "pointerUp" | "pointerCancel" | "press",
    movement?: { x?: number; y?: number },
  ) => {
    x += movement?.x ?? 0;
    y += movement?.y ?? 0;
    if (type === "press") {
      await selectKeyboardPointer(host(target), type, {
        pointerType: undefined,
        pageX: x,
        pageY: y,
      });
      return;
    }
    const released = type === "pointerUp" || type === "pointerCancel";
    await selectKeyboardPointer(host(target), type, {
      pointerType: "mouse",
      pointerId: 1,
      isPrimary: true,
      button: 0,
      buttons: released ? 0 : 1,
      screenX: x,
      screenY: y,
      pageX: x,
      pageY: y,
      clientX: x,
      clientY: y,
      detail: 1,
    });
  };
}

async function openHeld() {
  const send = mouse();
  await send("trigger", "pointerDown");
  expect(host("trigger").props.accessibilityState.expanded).toBe(true);
  expect(queryNativeRole("getByRole", "list", { includeHiddenElements: true })).toBe(host("popup"));
  return send;
}

const advance = (time: number) => act(() => jest.advanceTimersByTimeAsync(time));

describe("<Select.Popup />", () => {
  describe("data-instant", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("is absent when a drag from the trigger releases on an item", async () => {
      const closingInstants: Select.Popup.State["instant"][] = [];
      const onOpenChange = jest.fn();
      await renderSelectKeyboardFixture(
        renderFixture,
        <HeldSelect
          align={false}
          choices={["a", "b"].map((value) => ({ value, label: value }))}
          onOpenChange={onOpenChange}
          popupClassName={(state) => {
            if (!state.open) closingInstants.push(state.instant);
            return undefined;
          }}
        />,
      );
      const send = await openHeld();
      expect(host("popup")).toHaveProp("data-open", "");
      expect(queryNativeRole("getByRole", "option", { name: "a" })).toBe(host("a"));
      await send("a", "pointerEnter");
      for (let move = 0; move < 4; move += 1) {
        await send("a", "pointerMove", { y: 2 });
      }
      await advance(100);
      closingInstants.length = 0;
      await send("a", "pointerUp");

      expect(host("trigger")).toHaveTextContent("a");
      expect(host("popup")).not.toHaveProp("data-open");
      expect(closingInstants).not.toHaveLength(0);
      expect(closingInstants[0]).toBeUndefined();
      expect(onOpenChange).toHaveBeenCalledTimes(2);
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({
          reason: "item-press",
          event: expect.objectContaining({ pointerType: "mouse", type: "pointerup" }),
        }),
      );
    });
  });
});

describe("<Select.Item />", () => {
  it("should ignore an unhighlighted item with a generic virtual click", async () => {
    const optionRef = React.createRef<React.ComponentRef<typeof Select.Item>>();
    const onValueChange = jest.fn();
    await renderSelectKeyboardFixture(
      renderFixture,
      <HeldSelect
        defaultOpen
        placeholder=""
        highlightItemOnHover={false}
        optionRef={optionRef}
        onValueChange={onValueChange}
      />,
    );
    const option = host("two");
    expect(option).not.toHaveProp("data-highlighted");
    const event = collectionKeyEvent({
      detail: 0,
      target: optionRef.current,
      currentTarget: optionRef.current,
    });
    event.type = event.nativeEvent.type = "click";
    await fireEvent(option, "click", event);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(host("trigger").props.accessibilityState.expanded).toBe(true);
    expect(host("value")).toHaveTextContent(/^$/);

    await fireEvent(option, "accessibilityAction", { nativeEvent: { actionName: "activate" } });
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(
      "two",
      expect.objectContaining({ reason: "item-press" }),
    );
  });

  describe("quick selection", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const fonts = [
      { value: "sans", label: "Sans-serif" },
      { value: "serif", label: "Serif" },
      { value: "mono", label: "Monospace" },
      { value: "cursive", label: "Cursive" },
    ];
    async function verify(scenario: SelectionScenario) {
      const { choices, initial, disabled, hover, steps, time, selection, align } = scenario;
      const onClick = jest.fn();
      const onValueChange = jest.fn();
      const onOpenChange = jest.fn();
      await renderSelectKeyboardFixture(
        renderFixture,
        <HeldSelect
          choices={choices}
          defaultValue={initial}
          disabled={disabled}
          highlightItemOnHover={hover}
          align={align}
          onClick={onClick}
          onValueChange={onValueChange}
          onOpenChange={onOpenChange}
        />,
      );
      expect(host("value")).toHaveTextContent(initial ?? "Select font");
      const send = await openHeld();
      let lastOption: string | undefined;
      for (const [option, delta] of steps) {
        if (option !== lastOption) await send(option, "pointerEnter");
        if (delta) await send(option, "pointerMove", { y: delta });
        lastOption = option;
      }
      if (hover === false) expect(host(lastOption!)).not.toHaveProp("data-highlighted");
      await advance(time);
      await send(lastOption!, "pointerUp");

      expect(host("value")).toHaveTextContent(selection ?? initial ?? "Select font");
      const opens = [[true, expect.objectContaining({ reason: "trigger-press" })]];
      if (selection) {
        const release = expect.objectContaining({
          pointerType: "mouse",
          type: "pointerup",
          buttons: 0,
        });
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(onClick.mock.lastCall?.[0].nativeEvent).toEqual(release);
        expect(onValueChange.mock.calls).toEqual([
          [selection, expect.objectContaining({ reason: "item-press", event: release })],
        ]);
        expect(onOpenChange.mock.calls).toEqual([
          ...opens,
          [false, expect.objectContaining({ reason: "item-press", event: release })],
        ]);
      } else {
        expect(onClick).not.toHaveBeenCalled();
        expect(onValueChange).not.toHaveBeenCalled();
        expect(onOpenChange.mock.calls).toEqual(opens);
      }
    }

    it("should not select an item on quick mouseup when showing a placeholder (no null item)", async () => {
      await verify({
        choices: fonts,
        steps: [["sans", 0]],
        time: 250,
      });
    });

    it("should not select an unselected item within the selected delay when aligned with the trigger", async () => {
      await verify({
        initial: "one",
        steps: [["two", 0]],
        time: 250,
        align: true,
      });
    });

    it("should call onClick when selecting via drag-to-select (mousedown on trigger, mouseup on item)", async () => {
      await verify({
        steps: [
          ["one", 2],
          ["one", 2],
          ["one", 2],
          ["one", 2],
        ],
        time: 100,
        selection: "one",
      });
    });

    it("does not fire click handlers on a disabled item during drag-to-select", async () => {
      await verify({
        disabled: "one",
        steps: [
          ["one", 2],
          ["one", 2],
          ["one", 2],
          ["one", 2],
        ],
        time: 100,
      });
    });

    it("should not select a disabled item via drag-to-select", async () => {
      await verify({
        disabled: "one",
        steps: [
          ["one", 2],
          ["one", 2],
          ["one", 2],
          ["one", 2],
        ],
        time: 100,
      });
    });

    it("should accumulate drag-to-select movement across items", async () => {
      await verify({
        initial: "one",
        choices: options,
        steps: [
          ["two", 4],
          ["three", 4],
        ],
        time: 100,
        selection: "three",
        align: true,
      });
    });

    it("should select via drag-to-select when hover highlighting is disabled", async () => {
      await verify({
        hover: false,
        steps: [["two", 8]],
        time: 500,
        selection: "two",
      });
    });

    it("should not treat small pointer movement as drag-to-select", async () => {
      await verify({
        initial: "one",
        steps: [["two", 2]],
        time: 100,
        align: true,
      });
    });

    it("should allow small pointer movement to select after the opening delay", async () => {
      await verify({
        initial: "one",
        steps: [["two", 2]],
        time: 500,
        selection: "two",
        align: true,
      });
    });

    it("focuses the selected item after drag-to-select so arrow navigation continues from it", async () => {
      await renderSelectKeyboardFixture(
        renderFixture,
        <HeldSelect choices={options} multiple highlightItemOnHover={false} />,
      );
      const send = await openHeld();
      await send("two", "pointerEnter");
      await send("two", "pointerMove", { y: 8 });
      expectSelectKeyboardFocus(host("two"), false);
      await advance(500);
      await send("two", "pointerUp");
      expect(host("two").props.accessibilityState.selected).toBe(true);
      expectSelectKeyboardFocus(host("two"));
      jest.useRealTimers();
      await selectKeyboard("{ArrowDown}");
      expectSelectKeyboardFocus(host("three"));
    });

    it("should ignore an opening click that did not start on the item", async () => {
      const onClick = jest.fn();
      const onValueChange = jest.fn();
      await renderSelectKeyboardFixture(
        renderFixture,
        <HeldSelect
          highlightItemOnHover={false}
          align
          onClick={onClick}
          onValueChange={onValueChange}
        />,
      );
      const send = await openHeld();
      await send("one", "pointerUp");
      await send("one", "press");
      expect(host("value")).toHaveTextContent("Select font");
      expect(onClick).not.toHaveBeenCalled();
      expect(onValueChange).not.toHaveBeenCalled();
      await send("one", "pointerDown");
      await send("one", "pointerUp");
      await send("one", "press");
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledTimes(1);
    });

    it("honors an item click veto on the held native mouse release", async () => {
      const onClick = jest.fn<void, Parameters<ItemClick>>((event) => event.preventBaseUIHandler());
      const onValueChange = jest.fn();
      const onOpenChange = jest.fn();
      await renderSelectKeyboardFixture(
        renderFixture,
        <HeldSelect onClick={onClick} onValueChange={onValueChange} onOpenChange={onOpenChange} />,
      );
      const send = await openHeld();
      await send("one", "pointerEnter");
      await send("one", "pointerMove", { y: 8 });
      await advance(500);
      await send("one", "pointerUp");
      await send("one", "press");

      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onClick.mock.lastCall?.[0].nativeEvent).toMatchObject({
        type: "pointerup",
        pointerType: "mouse",
      });
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onOpenChange.mock.calls).toEqual([
        [true, expect.objectContaining({ reason: "trigger-press" })],
      ]);
      expect(host("value")).toHaveTextContent("Select font");
      expect(host("trigger").props.accessibilityState.expanded).toBe(true);
    });
  });
});

describe("<Select.Trigger />", () => {
  describe("releasing the opening press", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("ignores a later release when the opening press was released immediately", async () => {
      const onOpenChange = jest.fn();
      await renderSelectKeyboardFixture(
        renderFixture,
        <HeldSelect align={false} onOpenChange={onOpenChange} />,
      );
      const send = await openHeld();
      await send("trigger", "pointerUp");
      await send("trigger", "press");
      await advance(20);
      expect(onOpenChange.mock.calls).toEqual([
        [true, expect.objectContaining({ reason: "trigger-press" })],
      ]);
      onOpenChange.mockClear();
      await send("trigger", "pointerUp", { x: -140, y: -110 });
      await advance(20);
      expect(host("trigger").props.accessibilityState.expanded).toBe(true);
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("keeps the popup open when the press slips up to 5px off the trigger", async () => {
      const onOpenChange = jest.fn();
      await renderSelectKeyboardFixture(
        renderFixture,
        <HeldSelect align={false} onOpenChange={onOpenChange} />,
      );
      const send = await openHeld();
      await send("trigger", "pointerUp", { x: -54 });
      await advance(20);
      expect(host("trigger").props.accessibilityState.expanded).toBe(true);
      expect(onOpenChange.mock.calls).toEqual([
        [true, expect.objectContaining({ reason: "trigger-press" })],
      ]);
    });

    it("closes the popup when the press is dragged off the trigger and released", async () => {
      const onOpenChange = jest.fn();
      await renderSelectKeyboardFixture(
        renderFixture,
        <HeldSelect align={false} onOpenChange={onOpenChange} />,
      );
      const send = await openHeld();
      await send("trigger", "pointerUp", { x: -56 });
      expect(host("trigger").props.accessibilityState.expanded).toBe(false);
      expect(onOpenChange.mock.calls).toEqual([
        [true, expect.objectContaining({ reason: "trigger-press" })],
        [
          false,
          expect.objectContaining({
            reason: "cancel-open",
            event: expect.objectContaining({ screenX: 94, screenY: 120 }),
          }),
        ],
      ]);
    });
  });
});

describe("<Select.FilterProvider><Select.Root/></Select.FilterProvider>", () => {
  describe("drag to select", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("keeps focus on the input after drag-to-select", async () => {
      const onValueChange = jest.fn();
      const countries = [
        ["au", "Australia"],
        ["fr", "France"],
        ["de", "Germany"],
        ["jp", "Japan"],
      ];
      await renderSelectKeyboardFixture(
        renderFixture,
        <Select.FilterProvider>
          <Select.Root multiple highlightItemOnHover={false} onValueChange={onValueChange}>
            <Select.Label>Country</Select.Label>
            <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner anchor={anchor}>
                <Select.Popup testID="popup" ref={selectKeyboardRef("popup")}>
                  <Select.Input
                    testID="input"
                    aria-label="Filter countries"
                    ref={selectKeyboardRef("input")}
                  />
                  <Select.Clear aria-label="Clear filter" />
                  <Select.Empty>No matches</Select.Empty>
                  <Select.List>
                    {countries.map(([value, label]) => (
                      <Select.Item
                        key={value}
                        value={value}
                        testID={value}
                        ref={selectKeyboardRef(value)}
                      >
                        <Select.ItemText>{label}</Select.ItemText>
                      </Select.Item>
                    ))}
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>,
      );
      const send = mouse();
      await send("trigger", "pointerDown");
      await advance(16);
      const input = host("input");
      await send("de", "pointerEnter");
      expectSelectKeyboardFocus(input);
      await send("de", "pointerMove", { y: 8 });
      await advance(434);
      await send("de", "pointerUp");
      expect(host("de").props.accessibilityState.selected).toBe(true);
      expectSelectKeyboardFocus(input);
      expect(onValueChange.mock.calls).toEqual([
        [
          ["de"],
          expect.objectContaining({
            reason: "item-press",
            event: expect.objectContaining({ type: "pointerup", pointerType: "mouse" }),
          }),
        ],
      ]);
    });
  });
});
