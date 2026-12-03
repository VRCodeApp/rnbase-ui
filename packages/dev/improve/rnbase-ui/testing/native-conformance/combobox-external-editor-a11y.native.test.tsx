import { Combobox } from "@rnbase-ui/react/combobox";
import { PortalHost } from "@rnbase-ui/react/host";
import { isHiddenFromAccessibility, screen, waitFor } from "@testing-library/react-native";
import { Pressable, Text, View } from "react-native";

const { queryNativeRole, renderFixture } = require("#fixture");
const { nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  expectComboboxHostFocus,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

describe("<Combobox.Root />", () => {
  it("hides the trigger when popup is open with input outside the popup", async () => {
    const onOpenChange = jest.fn();
    const { user } = await renderComboboxEditing(
      renderFixture,
      <PortalHost>
        <View>
          <Pressable testID="outside" accessibilityRole="button" onPress={() => {}}>
            <Text>Outside</Text>
          </Pressable>
          <Combobox.Root items={["Apple", "Banana"]} onOpenChange={onOpenChange}>
            <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
            <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>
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
          </Combobox.Root>
        </View>
      </PortalHost>,
    );

    const input = screen.getByTestId("input");
    const trigger = screen.getByRole("button", { name: "Open" });
    const triggerHost = nativePublicHost(trigger);
    const inputHost = nativePublicHost(input);
    expect(screen.getByRole("button", { name: "Outside" })).toBeOnTheScreen();
    expect(queryNativeRole("queryByRole", "list")).toBeNull();

    await user.press(input);

    expect(await queryNativeRole("findByRole", "list")).toBeOnTheScreen();
    expect(screen.getByRole("option", { name: "Apple" })).toBeOnTheScreen();
    expect(screen.getByRole("option", { name: "Banana" })).toBeOnTheScreen();
    const hiddenTrigger = screen.getByTestId("trigger", { includeHiddenElements: true });
    expect(nativePublicHost(hiddenTrigger) === triggerHost).toBe(true);
    expect(isHiddenFromAccessibility(hiddenTrigger)).toBe(true);
    expect(screen.queryByRole("button", { name: "Open" })).toBeNull();
    expect(nativePublicHost(screen.getByRole("combobox")) === inputHost).toBe(true);
    expectComboboxHostFocus(input, true);

    await user.type(input, "Ap", { skipBlur: true });

    expect(input).toHaveDisplayValue("Ap");
    expect(screen.getByRole("option", { name: "Apple" })).toBeOnTheScreen();
    expect(screen.queryByRole("option", { name: "Banana" })).toBeNull();

    const escape = await comboboxKeyDown(input, { key: "Escape" });

    await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());
    expect(onOpenChange.mock.lastCall?.[1].event === escape.nativeEvent).toBe(true);
    expect(nativePublicHost(screen.getByRole("button", { name: "Open" })) === triggerHost).toBe(
      true,
    );
    expect(screen.getByRole("button", { name: "Outside" })).toBeOnTheScreen();
    expectComboboxHostFocus(input, true);
  });
});
