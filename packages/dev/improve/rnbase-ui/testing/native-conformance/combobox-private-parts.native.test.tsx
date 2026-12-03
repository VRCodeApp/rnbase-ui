/* eslint-disable flatcap/no-workspace-import-bypass, flatcap/no-relative-imports -- Exercise the packed private modules without exposing subpaths. */
import * as React from "react";
import { act, render } from "@testing-library/react-native";
import { Combobox } from "@rnbase-ui/react/combobox";
import type { ComboboxStore } from "../../../../../../npm/@rnbase-ui/react/dist/types/native/combobox/store.js";

const { useComboboxRootContext } = jest.requireActual<{
  useComboboxRootContext: () => ComboboxStore;
}>("../../../../../../npm/@rnbase-ui/react/dist/native/combobox/root/ComboboxRootContext.js");

const { clickHighlightedItem } = jest.requireActual<{
  clickHighlightedItem: (
    store: ComboboxStore,
    activeIndex: number,
    event: React.KeyboardEvent,
  ) => void;
}>("../../../../../../npm/@rnbase-ui/react/dist/native/combobox/utils/parts.native.js");

const { handleInputPress } = jest.requireActual<{
  handleInputPress: (event: React.MouseEvent, store: ComboboxStore, disabled: boolean) => void;
}>("../../../../../../npm/@rnbase-ui/react/dist/native/combobox/utils/handleInputPress.native.js");

function enterKey() {
  const nativeEvent = { type: "keydown", key: "Enter" };
  return {
    key: "Enter",
    nativeEvent,
    stopPropagation: jest.fn(),
  } as unknown as React.KeyboardEvent;
}

describe("Combobox part utilities", () => {
  it("does nothing when the highlighted item is not rendered", () => {
    const store = {
      context: {
        listRef: { current: [] },
        selectionEventRef: { current: null },
      },
    } as unknown as ComboboxStore;

    expect(clickHighlightedItem(store, 1, enterKey())).toBeUndefined();
    expect(store.context.selectionEventRef.current).toBeNull();
  });

  it("clicks the rendered highlighted item with the originating event", async () => {
    let store!: ComboboxStore;
    const click = jest.fn<void, Parameters<NonNullable<Combobox.Item.Props["onClick"]>>>();
    const onValueChange = jest.fn();
    function Probe() {
      store = useComboboxRootContext();
      return null;
    }

    await render(
      <Combobox.Root defaultOpen items={["apple"]} onValueChange={onValueChange}>
        <Probe />
        <Combobox.Input />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                {(item: string) => (
                  <Combobox.Item key={item} value={item} onClick={click}>
                    {item}
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const item = store.context.listRef.current[0];
    expect(item).toBeTruthy();
    const event = enterKey();
    let eventAtClick: ComboboxStore["context"]["selectionEventRef"]["current"] = null;
    click.mockImplementation(() => {
      eventAtClick = store.context.selectionEventRef.current;
    });
    await act(() => {
      expect(clickHighlightedItem(store, 0, event)).toBeUndefined();
    });

    expect(click).toHaveBeenCalledTimes(1);
    const [activation] = click.mock.calls[0];
    expect(activation.currentTarget).toBe(item);
    expect(activation.target).toBe(item);
    expect(activation.nativeEvent).toBe(event.nativeEvent);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange.mock.calls[0][0]).toBe("apple");
    expect(onValueChange.mock.calls[0][1].event).toBe(event.nativeEvent);
    expect(eventAtClick).toBeNull();
    expect(store.context.selectionEventRef.current).toBeNull();
  });
});

describe("handleInputPress", () => {
  it("handles an event whose target is not an Element", () => {
    const focus = jest.fn();
    const preventDefault = jest.fn();
    const setOpen = jest.fn();
    const nativeEvent = { target: 17 };
    const event = { currentTarget: {}, nativeEvent, preventDefault } as unknown as React.MouseEvent;
    const store = {
      state: { openOnInputClick: false },
      context: { inputRef: { current: { focus } } },
      setOpen,
    } as unknown as ComboboxStore;

    expect(handleInputPress(event, store, false)).toBeUndefined();

    expect(focus).toHaveBeenCalledTimes(1);
    expect(setOpen).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();
    expect(nativeEvent.target).toBe(17);
  });
});
