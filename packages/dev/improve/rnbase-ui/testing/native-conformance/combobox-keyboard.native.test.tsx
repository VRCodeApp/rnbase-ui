import * as React from "react";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Autocomplete } from "@rnbase-ui/react/autocomplete";
import { StyleSheet, View } from "react-native";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Form } from "@rnbase-ui/react/form";

class FabricEvent {
  #defaultPrevented = false;
  #propagationStopped = false;
  #type: string;
  #nativeEvent: { key?: string; text?: string; shiftKey?: boolean };
  #input: object;

  constructor(type: string, nativeEvent: FabricEvent["nativeEvent"], input: object) {
    this.#type = type;
    this.#nativeEvent = nativeEvent;
    this.#input = input;
  }

  get type() {
    return this.#type;
  }

  get target() {
    return this.#input;
  }

  get currentTarget() {
    return this.#input;
  }

  get nativeEvent() {
    return this.#nativeEvent;
  }

  get defaultPrevented() {
    return this.#defaultPrevented;
  }

  preventDefault() {
    this.#defaultPrevented = true;
  }

  isDefaultPrevented() {
    return this.#defaultPrevented;
  }

  stopPropagation() {
    this.#propagationStopped = true;
  }

  isPropagationStopped() {
    return this.#propagationStopped;
  }
}

const items = ["Apple", "Apricot", "Pear"];
type InputProps = React.ComponentProps<typeof Combobox.Input>;

async function renderCombobox({
  autoHighlight = false,
  onKeyDown,
  onOpenChange,
  onSubmitEditing,
  disabledItem,
}: Pick<InputProps, "onKeyDown" | "onSubmitEditing"> & {
  autoHighlight?: boolean;
  onOpenChange?: React.ComponentProps<typeof Combobox.Root>["onOpenChange"];
  disabledItem?: string;
} = {}) {
  const inputRef = React.createRef<React.ComponentRef<typeof Combobox.Input>>();
  const change = jest.fn();
  const submit = jest.fn();
  await render(
    <Form onFormSubmit={submit}>
      <Combobox.Root
        name="fruit"
        items={items}
        autoHighlight={autoHighlight}
        onOpenChange={onOpenChange}
        onValueChange={change}
      >
        <Combobox.Input
          ref={inputRef}
          testID="fruit-input"
          onKeyDown={onKeyDown}
          onSubmitEditing={onSubmitEditing}
        />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                {(item) => (
                  <Combobox.Item key={item} value={item} disabled={item === disabledItem}>
                    {item}
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </Form>,
  );
  const input = screen.getByTestId("fruit-input");
  await userEvent.setup().type(input, "ap", { skipBlur: true });
  expect(screen.getAllByRole("option")).toHaveLength(2);
  expect(screen.getByRole("option", { name: "Apple" })).toBeOnTheScreen();
  expect(screen.getByRole("option", { name: "Apricot" })).toBeOnTheScreen();
  return { input, host: inputRef.current!, change, submit };
}

describe("native Fabric keyboard events", () => {
  it("skips a hidden grid cell and restores its eligibility when the rendered style changes", async () => {
    const inputRef = React.createRef<React.ComponentRef<typeof Combobox.Input>>();
    const lastRef = React.createRef<React.ComponentRef<typeof Combobox.Item>>();
    const highlighted = jest.fn();
    const rows = Array.from({ length: 3 }, (_, row) =>
      Array.from({ length: 5 }, (_, col) => row * 5 + col),
    );
    const styles = StyleSheet.create({
      hidden: { display: "none" },
      transparent: { display: "flex", opacity: 0 },
    });
    function Grid({ hide }: { hide: boolean }) {
      return (
        <Combobox.Root defaultOpen inline grid onItemHighlighted={highlighted}>
          <Combobox.Input ref={inputRef} testID="editor" />
          <Combobox.List>
            {rows.map((row, index) => (
              <Combobox.Row key={index}>
                {row.map((i) => (
                  <Combobox.Item
                    key={i}
                    value={String(i)}
                    testID={`cell-${i}`}
                    ref={i === 14 ? lastRef : undefined}
                    render={<View />}
                    style={i === 14 ? [styles.hidden, !hide && styles.transparent] : undefined}
                  >
                    {i}
                  </Combobox.Item>
                ))}
              </Combobox.Row>
            ))}
          </Combobox.List>
        </Combobox.Root>
      );
    }
    const view = await render(<Grid hide />);
    const input = screen.getByTestId("editor");
    const press = (key: string) =>
      fireEvent(input, "keyPress", new FabricEvent("keypress", { key }, inputRef.current!));
    const expectHighlight = (index: number) => {
      const cell = screen.getByTestId(`cell-${index}`);
      expect(cell).toHaveProp("data-highlighted", "");
      expect(input).toHaveProp("aria-activedescendant", cell.props.nativeID);
      expect(highlighted.mock.lastCall?.[0]).toBe(String(index));
    };
    const last = lastRef.current;
    expect(last).toBeTruthy();
    await press("ArrowDown");
    for (let i = 0; i < 4; i++) await press("ArrowRight");
    await press("ArrowDown");
    expectHighlight(9);
    await press("ArrowDown");
    expectHighlight(13);
    await view.rerender(<Grid hide={false} />);
    expect(lastRef.current).toBe(last);
    await press("ArrowUp");
    await press("ArrowRight");
    expectHighlight(9);
    await press("ArrowDown");
    expectHighlight(14);
  });

  it("selects the highlighted Combobox option with Enter", async () => {
    const onKeyDown = jest.fn<void, Parameters<NonNullable<InputProps["onKeyDown"]>>>();
    const { input, host, change, submit } = await renderCombobox({
      autoHighlight: true,
      onKeyDown,
    });
    const keyPress = new FabricEvent("keypress", { key: "Enter" }, host);
    await fireEvent(input, "keyPress", keyPress);
    expect(onKeyDown).toHaveBeenCalledTimes(0);
    expect(keyPress.type).toBe("keypress");

    const source = new FabricEvent("submitediting", { text: "ap" }, host);
    await fireEvent(input, "submitEditing", source);

    expect(onKeyDown).toHaveBeenCalledTimes(1);
    const event = onKeyDown.mock.lastCall?.[0];
    expect(event).toMatchObject({ type: "keydown", key: "Enter" });
    expect(event?.target).toBe(host);
    expect(event?.currentTarget).toBe(host);
    expect(event?.nativeEvent).toBe(source.nativeEvent);
    expect(source.type).toBe("submitediting");
    expect(source.defaultPrevented).toBe(true);
    expect(event?.isDefaultPrevented()).toBe(true);
    expect(source.isPropagationStopped()).toBe(true);
    expect(event?.isPropagationStopped()).toBe(true);
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith(
      "Apple",
      expect.objectContaining({ reason: "item-press", event: source.nativeEvent }),
    );
    expect(input).toHaveDisplayValue("Apple");
    expect(submit).toHaveBeenCalledTimes(0);
  });

  it("submits the form when Enter has no highlighted suggestion", async () => {
    const { input, host, change, submit } = await renderCombobox();
    const source = new FabricEvent("submitediting", { text: "ap" }, host);
    await fireEvent(input, "submitEditing", source);
    expect(change).toHaveBeenCalledTimes(0);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledWith(
      { fruit: "" },
      expect.objectContaining({ event: source.nativeEvent }),
    );
  });

  it("honors native default prevention before adapting Enter", async () => {
    const onKeyDown = jest.fn();
    const { input, host, change, submit } = await renderCombobox({
      autoHighlight: true,
      onKeyDown,
      onSubmitEditing: (event) => event.preventDefault(),
    });
    const source = new FabricEvent("submitediting", { text: "ap" }, host);
    await fireEvent(input, "submitEditing", source);
    expect(source.defaultPrevented).toBe(true);
    expect(onKeyDown).toHaveBeenCalledTimes(0);
    expect(change).toHaveBeenCalledTimes(0);
    expect(submit).toHaveBeenCalledTimes(0);
  });

  it("honors Base UI prevention in the adapted key handler", async () => {
    const { input, host, change, submit } = await renderCombobox({
      autoHighlight: true,
      onKeyDown: (event) => event.preventBaseUIHandler(),
    });
    const source = new FabricEvent("submitediting", { text: "ap" }, host);
    await fireEvent(input, "submitEditing", source);
    expect(source).toHaveProperty("baseUIHandlerPrevented", true);
    expect(source.defaultPrevented).toBe(false);
    expect(change).toHaveBeenCalledTimes(0);
    expect(submit).toHaveBeenCalledTimes(0);
    expect(input).toHaveDisplayValue("ap");
  });

  it("honors default prevention in the adapted key handler before submitting", async () => {
    const { input, host, submit } = await renderCombobox({
      onKeyDown: (event) => event.preventDefault(),
    });
    const source = new FabricEvent("submitediting", { text: "ap" }, host);
    await fireEvent(input, "submitEditing", source);
    expect(source.isDefaultPrevented()).toBe(true);
    expect(submit).toHaveBeenCalledTimes(0);
  });

  it("preserves modifiers and passes through non-character keys", async () => {
    const onKeyDown = jest.fn();
    const { input, host, change } = await renderCombobox({ autoHighlight: true, onKeyDown });
    const modified = new FabricEvent("keypress", { key: "Home", shiftKey: true }, host);
    await fireEvent(input, "keyPress", modified);
    expect(onKeyDown.mock.lastCall?.[0]).toMatchObject({ key: "Home", shiftKey: true });
    expect(modified).not.toHaveProperty("baseUIHandlerPrevented");
    expect(screen.getAllByRole("option")).toHaveLength(2);

    const home = new FabricEvent("keypress", { key: "Home" }, host);
    await fireEvent(input, "keyPress", home);
    expect(home).toHaveProperty("baseUIHandlerPrevented", true);

    const escape = new FabricEvent("keypress", { key: "Escape" }, host);
    await fireEvent(input, "keyPress", escape);
    expect(escape.type).toBe("keypress");
    expect(escape.isPropagationStopped()).toBe(true);
    expect(change).toHaveBeenCalledTimes(0);
    expect(screen.queryAllByRole("option")).toHaveLength(0);
  });

  it("skips disabled suggestions when navigating and commits the enabled highlight", async () => {
    const { input, host, change, submit } = await renderCombobox({ disabledItem: "Apple" });
    expect(screen.getByRole("option", { name: "Apple", disabled: true })).toBeOnTheScreen();
    const arrow = new FabricEvent("keypress", { key: "ArrowDown" }, host);
    await fireEvent(input, "keyPress", arrow);
    expect(arrow.defaultPrevented).toBe(true);
    expect(input).toHaveDisplayValue("ap");

    await fireEvent(input, "submitEditing", new FabricEvent("submitediting", { text: "ap" }, host));
    expect(change.mock.lastCall?.[0]).toBe("Apricot");
    expect(input).toHaveDisplayValue("Apricot");
    expect(submit).toHaveBeenCalledTimes(0);
  });

  it("preserves the open popup when Escape is canceled", async () => {
    const onOpenChange = jest.fn<
      void,
      Parameters<NonNullable<React.ComponentProps<typeof Combobox.Root>["onOpenChange"]>>
    >((open, details) => {
      if (!open) {
        details.cancel();
      }
    });
    const { input, host } = await renderCombobox({ onOpenChange });
    const escape = new FabricEvent("keypress", { key: "Escape" }, host);
    await fireEvent(input, "keyPress", escape);
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "escape-key", event: escape.nativeEvent }),
    );
    expect(escape.isPropagationStopped()).toBe(true);
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(input).toHaveDisplayValue("ap");
  });

  it("handles a trigger blur without a native related target", async () => {
    const triggerRef = React.createRef<React.ComponentRef<typeof Combobox.Trigger>>();
    await render(
      <Combobox.Root items={items}>
        <Combobox.Trigger ref={triggerRef} testID="trigger">
          Choose fruit
        </Combobox.Trigger>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                {(item) => (
                  <Combobox.Item key={item} value={item}>
                    {item}
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );
    const trigger = screen.getByTestId("trigger");
    await userEvent.setup().press(trigger);
    const contains = jest.fn(() => {
      throw new TypeError("Expected a native host node");
    });
    const host = triggerRef.current!;
    Object.defineProperty(host, "contains", { value: contains, configurable: true });
    await fireEvent(trigger, "blur", new FabricEvent("blur", {}, host));
    expect(contains).not.toHaveBeenCalled();
  });

  it("handles ArrowDown on the trigger and Delete on a chip", async () => {
    const opened = jest.fn();
    const changed = jest.fn();
    const triggerRef = React.createRef<React.ComponentRef<typeof Combobox.Trigger>>();
    const chipRef = React.createRef<React.ComponentRef<typeof Combobox.Chip>>();
    await render(
      <Combobox.Root
        multiple
        defaultValue={["Apple"]}
        onOpenChange={opened}
        onValueChange={changed}
      >
        <Combobox.Trigger ref={triggerRef} testID="trigger">
          Choose fruit
        </Combobox.Trigger>
        <Combobox.Chips>
          <Combobox.Chip ref={chipRef} testID="chip">
            Apple
          </Combobox.Chip>
          <Combobox.Input />
        </Combobox.Chips>
      </Combobox.Root>,
    );
    const arrow = new FabricEvent("keydown", { key: "ArrowDown" }, triggerRef.current!);
    await fireEvent(screen.getByTestId("trigger"), "keyDown", arrow);
    expect(opened).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: "list-navigation", event: arrow.nativeEvent }),
    );
    expect(arrow.isPropagationStopped()).toBe(true);

    const remove = new FabricEvent("keydown", { key: "Delete" }, chipRef.current!);
    await fireEvent(screen.getByTestId("chip"), "keyDown", remove);
    expect(changed).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ reason: "none", event: remove.nativeEvent }),
    );
    expect(remove.isPropagationStopped()).toBe(true);
  });

  it("submits the Autocomplete suggestion committed through Enter", async () => {
    const inputRef = React.createRef<React.ComponentRef<typeof Autocomplete.Input>>();
    const change = jest.fn();
    const submit = jest.fn();
    await render(
      <Form onFormSubmit={submit}>
        <Autocomplete.Root
          name="fruit"
          items={items}
          autoHighlight
          submitOnItemClick
          onValueChange={change}
        >
          <Autocomplete.Input ref={inputRef} testID="search" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>
      </Form>,
    );
    const input = screen.getByTestId("search");
    await userEvent.setup().type(input, "ap", { skipBlur: true });
    const source = new FabricEvent("submitediting", { text: "ap" }, inputRef.current!);
    await fireEvent(input, "submitEditing", source);
    expect(change.mock.lastCall).toEqual([
      "Apple",
      expect.objectContaining({ reason: "item-press", event: source.nativeEvent }),
    ]);
    expect(input).toHaveDisplayValue("Apple");
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.lastCall?.[0]).toEqual({ fruit: "Apple" });
  });
});
