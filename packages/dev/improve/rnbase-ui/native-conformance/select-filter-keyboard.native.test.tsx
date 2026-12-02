import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { PortalHost } from "@rnbase-ui/react/host";
import { Select } from "@rnbase-ui/react/select";
import { Pressable } from "react-native";

const anchor = {
  measureInWindow(callback: (x: number, y: number, width: number, height: number) => void) {
    callback(40, 80, 100, 36);
  },
};

function nativeKey(key?: string) {
  let prevented = false;
  return {
    get key(): undefined {
      return undefined;
    },
    nativeEvent: Object.freeze({ key, text: "" }),
    preventDefault() {
      prevented = true;
    },
    isDefaultPrevented: () => prevented,
    stopPropagation: jest.fn(),
    persist: jest.fn(),
  };
}

async function renderSelect({
  onKeyDown,
  onValueChange,
  onOpenChange,
  alternate = false,
}: {
  onKeyDown?: Select.Input.Props["onKeyDown"];
  onValueChange?: Select.Root.Props<string, false>["onValueChange"];
  onOpenChange?: Select.Root.Props<string, false>["onOpenChange"];
  alternate?: boolean;
} = {}) {
  await render(
    <PortalHost>
      <Select.FilterProvider autoHighlight="always">
        <Select.Root
          defaultOpen={!alternate}
          onValueChange={onValueChange}
          onOpenChange={onOpenChange}
        >
          <Select.Trigger
            id={alternate ? "alternate-trigger" : undefined}
            testID="trigger"
            render={alternate ? <Pressable /> : undefined}
          >
            Choose a country
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner anchor={anchor} testID="positioner">
              <Select.Popup testID="popup">
                <Select.Input testID="filter" aria-label="Filter countries" onKeyDown={onKeyDown} />
                <Select.List testID="list">
                  <Select.Item value="fr">France</Select.Item>
                  <Select.Item value="jp">Japan</Select.Item>
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </Select.FilterProvider>
    </PortalHost>,
  );
  if (alternate) await userEvent.setup().press(screen.getByTestId("trigger"));
  await fireEvent.layout(screen.getByTestId("positioner"), { x: 0, y: 0, width: 160, height: 124 });
  const input = screen.getByTestId("filter");
  expect(input).toHaveProp("autoCorrect", false);
  expect(input).toHaveProp("spellCheck", false);
  return input;
}

describe("native Select filter keyboard events", () => {
  it("routes one Enter through the public input handler and selects with the original native event", async () => {
    const onKeyDown = jest.fn();
    const onValueChange = jest.fn();
    const input = await renderSelect({ onKeyDown, onValueChange });
    const enter = nativeKey("Enter");
    const submit = nativeKey();
    await fireEvent(input, "keyPress", enter);
    await fireEvent(input, "submitEditing", submit);

    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(onKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key: "Enter" }));
    expect(onKeyDown.mock.calls[0][0].nativeEvent).toBe(submit.nativeEvent);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(
      "fr",
      expect.objectContaining({ reason: "item-press" }),
    );
    expect(onValueChange.mock.calls[0][1].event).toBe(submit.nativeEvent);
    expect(screen.queryByTestId("popup")).toBeNull();
    expect(enter.key).toBeUndefined();
    expect(submit.key).toBeUndefined();
  });

  it("normalizes readonly navigation keys and respects the public Escape cancellation", async () => {
    const onKeyDown = jest.fn<
      ReturnType<NonNullable<Select.Input.Props["onKeyDown"]>>,
      Parameters<NonNullable<Select.Input.Props["onKeyDown"]>>
    >((event) => {
      if ("key" in event && event.key === "Escape" && onKeyDown.mock.calls.length === 2) {
        event.preventBaseUIHandler();
      }
    });
    const onOpenChange = jest.fn();
    const input = await renderSelect({ onKeyDown, onOpenChange });
    const japan = screen.getByRole("option", { name: "Japan" });
    const arrow = nativeKey("ArrowDown");
    await fireEvent(input, "keyDown", arrow);
    expect(input).toHaveProp("aria-activedescendant", japan.props.nativeID);
    expect(japan).toHaveProp("data-highlighted", "");

    const escape = nativeKey("Escape");
    await fireEvent(input, "keyPress", escape);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
    expect(onKeyDown.mock.calls[1][0].nativeEvent).toBe(escape.nativeEvent);

    const dismiss = nativeKey("Escape");
    await fireEvent(input, "keyPress", dismiss);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "escape-key" }),
    );
    expect(onOpenChange.mock.calls[0][1].event).toBe(dismiss.nativeEvent);
    expect(screen.queryByTestId("popup")).toBeNull();
    expect(arrow.key).toBeUndefined();
    expect(escape.key).toBeUndefined();
    expect(dismiss.key).toBeUndefined();
  });

  it("links the popup and list when opened by a custom native trigger", async () => {
    const input = await renderSelect({ alternate: true });
    const trigger = screen.getByTestId("trigger", { includeHiddenElements: true });
    const popup = screen.getByTestId("popup");
    const list = screen.getByTestId("list");
    expect(trigger).toHaveProp("nativeID", "alternate-trigger");
    expect(trigger).toHaveProp("aria-controls", popup.props.nativeID);
    expect(input).toHaveProp("aria-controls", list.props.nativeID);
    expect(input).toHaveProp("accessibilityLabel", "Filter countries");
    expect(popup).toHaveProp("role", "dialog");
    expect(list).toHaveProp("role", "list");
  });

  it.each(["keyDown", "keyPress", "submitEditing"])(
    "routes a fully frozen native %s event",
    async (name) => {
      const onKeyDown = jest.fn<void, Parameters<NonNullable<Select.Input.Props["onKeyDown"]>>>(
        (event) => {
          if (onKeyDown.mock.calls.length === 1) event.preventBaseUIHandler();
        },
      );
      const onValueChange = jest.fn();
      const onOpenChange = jest.fn();
      const input = await renderSelect({ onKeyDown, onValueChange, onOpenChange });
      const france = screen.getByRole("option", { name: "France" });
      const japan = screen.getByRole("option", { name: "Japan" });
      const key =
        name === "submitEditing" ? undefined : name === "keyPress" ? "Escape" : "ArrowDown";
      const event = Object.freeze(nativeKey(key));
      await fireEvent(input, name, event);
      expect(onKeyDown).toHaveBeenCalledTimes(1);
      expect(onKeyDown.mock.calls[0][0].nativeEvent).toBe(event.nativeEvent);
      expect(input).toHaveProp("aria-activedescendant", france.props.nativeID);
      expect(screen.getByTestId("popup")).toBeOnTheScreen();
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(onKeyDown.mock.calls[0][0].baseUIHandlerPrevented).toBe(true);
      expect(event.key).toBeUndefined();
      expect("preventBaseUIHandler" in event).toBe(false);
      expect("baseUIHandlerPrevented" in event).toBe(false);

      const accepted = Object.freeze(nativeKey(key));
      await fireEvent(input, name, accepted);
      expect(onKeyDown).toHaveBeenCalledTimes(2);
      expect(onKeyDown.mock.calls[1][0].nativeEvent).toBe(accepted.nativeEvent);
      if (name === "keyDown") {
        expect(input).toHaveProp("aria-activedescendant", japan.props.nativeID);
        expect(onValueChange).not.toHaveBeenCalled();
        expect(onOpenChange).not.toHaveBeenCalled();
      } else {
        expect(screen.queryByTestId("popup")).toBeNull();
        if (name === "submitEditing") {
          expect(onValueChange).toHaveBeenCalledTimes(1);
          expect(onValueChange.mock.calls[0][0]).toBe("fr");
          expect(onValueChange.mock.calls[0][1].event).toBe(accepted.nativeEvent);
        } else {
          expect(onValueChange).not.toHaveBeenCalled();
          expect(onOpenChange).toHaveBeenCalledWith(
            false,
            expect.objectContaining({ reason: "escape-key" }),
          );
          expect(onOpenChange.mock.calls[0][1].event).toBe(accepted.nativeEvent);
        }
      }
    },
  );
});
