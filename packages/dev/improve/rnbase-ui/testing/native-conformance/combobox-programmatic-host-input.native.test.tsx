import { Combobox } from "@rnbase-ui/react/combobox";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { createRef, type ComponentRef } from "react";
import type { TextInput } from "react-native";
import { setMountedEditorText } from "#combobox-native-text-command";

jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual("react-native/Libraries/ReactNative/RendererProxy"),
  dispatchCommand: jest.fn(),
}));

const { dispatchCommand } = require("react-native/Libraries/ReactNative/RendererProxy") as {
  dispatchCommand: jest.Mock;
};
const { collectionKeyEvent } = require("#collection-fixture");
const { queryNativeRole, renderFixture } = require("#fixture");
const { nativePublicHost } = require("#overlay-fixture");

describe("<Combobox.Root />", () => {
  it("does not open on programmatic input events", async () => {
    const editor = createRef<ComponentRef<typeof TextInput>>();
    const onInputValueChange = jest.fn();
    const onOpenChange = jest.fn();
    await renderFixture(
      <Combobox.Root onInputValueChange={onInputValueChange} onOpenChange={onOpenChange}>
        <Combobox.Input ref={editor} />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="Darlinghurst">Darlinghurst</Combobox.Item>
                <Combobox.Item value="Sydney">Sydney</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );
    const input = screen.getByRole("combobox");
    const host = nativePublicHost(input);
    expect(editor.current?.getNativeRef() === host).toBe(true);
    expect(input).toHaveProp("text", "");
    expect(queryNativeRole("queryByRole", "list")).toBeNull();
    dispatchCommand.mockClear();

    // This test observes the command at the bridge. The iOS replay verifies its native effect.
    await act(() => setMountedEditorText(editor.current!, 0, "Darlinghurst"));

    expect(dispatchCommand).toHaveBeenCalledTimes(1);
    const [target, command, args] = dispatchCommand.mock.lastCall!;
    expect(target === host).toBe(true);
    expect(command).toBe("setTextAndSelection");
    expect(args).toEqual([0, "Darlinghurst", 12, 12]);
    expect(queryNativeRole("queryByRole", "list")).toBeNull();
    expect(onInputValueChange).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();

    const change = collectionKeyEvent({
      text: "DarlinghurstX",
      target: host,
      currentTarget: host,
      eventCount: 1,
    });
    change.type = change.nativeEvent.type = "change";
    await fireEvent(input, "change", change);

    expect(await queryNativeRole("findByRole", "list")).toBeOnTheScreen();
    expect(screen.getByRole("option", { name: "Darlinghurst" })).toBeOnTheScreen();
    expect(nativePublicHost(screen.getByRole("combobox")) === host).toBe(true);
    expect(onInputValueChange).toHaveBeenCalledTimes(1);
    expect(onInputValueChange.mock.lastCall?.[0]).toBe("DarlinghurstX");
    expect(onInputValueChange.mock.lastCall?.[1].reason).toBe("input-change");
    expect(onInputValueChange.mock.lastCall?.[1].event === change.nativeEvent).toBe(true);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange.mock.lastCall?.[0]).toBe(true);
    expect(onOpenChange.mock.lastCall?.[1].reason).toBe("input-change");
    expect(onOpenChange.mock.lastCall?.[1].event === change.nativeEvent).toBe(true);
  });
});
