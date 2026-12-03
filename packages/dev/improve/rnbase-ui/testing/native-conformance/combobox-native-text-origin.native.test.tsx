import { Combobox } from "@rnbase-ui/react/combobox";
import { fireEvent, screen } from "@testing-library/react-native";

const { queryNativeRole, renderFixture } = require("#fixture");
const { collectionKeyEvent } = require("#collection-fixture");
const { nativePublicHost } = require("#overlay-fixture");

it("distinguishes a committed native text notification from a controlled editor update", async () => {
  const onInputValueChange = jest.fn();
  const onOpenChange = jest.fn();
  const { setProps } = await renderFixture(
    <Combobox.Root
      inputValue=""
      items={["Darlinghurst", "Sydney"]}
      onInputValueChange={onInputValueChange}
      onOpenChange={onOpenChange}
    >
      <Combobox.Input />
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.List>
              {(item: string) => (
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
  const input = screen.getByRole("combobox");
  const host = nativePublicHost(input);

  await setProps({ inputValue: "Darlinghurst" });

  expect(input).toHaveDisplayValue("Darlinghurst");
  expect(nativePublicHost(screen.getByRole("combobox")) === host).toBe(true);
  expect(queryNativeRole("queryByRole", "list")).toBeNull();
  expect(onInputValueChange).not.toHaveBeenCalled();
  expect(onOpenChange).not.toHaveBeenCalled();

  await setProps({ inputValue: "" });
  const change = collectionKeyEvent({
    text: "Darlinghurst",
    target: host,
    currentTarget: host,
    eventCount: 1,
  });
  change.type = change.nativeEvent.type = "change";
  await fireEvent(input, "change", change);

  expect(await queryNativeRole("findByRole", "list")).toBeOnTheScreen();
  expect(onInputValueChange.mock.calls).toEqual([
    ["Darlinghurst", expect.objectContaining({ reason: "input-change" })],
  ]);
  expect(onOpenChange.mock.calls).toEqual([
    [true, expect.objectContaining({ reason: "input-change" })],
  ]);
  expect(onInputValueChange.mock.lastCall?.[1].event === change.nativeEvent).toBe(true);
  expect(onOpenChange.mock.lastCall?.[1].event === change.nativeEvent).toBe(true);

  await setProps({ inputValue: onInputValueChange.mock.lastCall?.[0] });

  expect(input).toHaveDisplayValue("Darlinghurst");
  expect(screen.getByRole("option", { name: "Darlinghurst" })).toBeOnTheScreen();
  expect(screen.queryByRole("option", { name: "Sydney" })).toBeNull();
});
