import { Combobox } from "@rnbase-ui/react/combobox";
import { screen } from "@testing-library/react-native";
import { TextInput } from "react-native";

const { queryNativeRole, renderFixture } = require("#fixture");
const { nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  expectComboboxHostFocus,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

describe("<Combobox.Input />", () => {
  describe("rendering as a different element", () => {
    it("applies combobox aria attributes to a <textarea> only while the popup is open", async () => {
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Combobox.Root items={["apple", "banana"]}>
          <Combobox.Input
            testID="input"
            ref={comboboxEditingRef("input", true)}
            render={<TextInput multiline />}
          />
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
      const input = screen.getByTestId("input");
      const host = nativePublicHost(input);
      expect(input.type).toBe("TextInput");
      expect(input).toHaveProp("multiline", true);
      expect(input).not.toHaveProp("role", "combobox");
      expect(input.props.accessibilityState?.expanded).toBeUndefined();
      expect(input).not.toHaveProp("aria-controls");

      await user.type(input, "a", { skipBlur: true });

      const list = await queryNativeRole("findByRole", "list");
      const openEditor = screen.getByRole("combobox");
      expect(nativePublicHost(openEditor) === host).toBe(true);
      expect(openEditor).toHaveProp(
        "accessibilityState",
        expect.objectContaining({ expanded: true }),
      );
      expect(list.props.nativeID).toEqual(expect.any(String));
      expect(openEditor).toHaveProp("aria-controls", list.props.nativeID);
      expectComboboxHostFocus(openEditor, true);
    });
  });
});
