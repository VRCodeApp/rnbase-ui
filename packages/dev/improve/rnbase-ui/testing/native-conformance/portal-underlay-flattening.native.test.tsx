import { render } from "@testing-library/react-native";
import { Platform, View } from "react-native";

// The host reads the platform when it loads, and only iOS keeps this view for its own reasons.
jest.replaceProperty(Platform, "OS", "android");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");

// Android gives focus to the first focusable view when Fabric re-parents the focused one. A modal
// popup adds accessibility props to the view around the app content, so that view must be a real
// native view before and after: otherwise closing flattens it and moves every app view.
test("keeps the app content under one native view while a modal popup opens and closes", async () => {
  const screen = async (open: boolean) => (
    <PortalHost>
      <View testID="content" />
      <Select.Root open={open} modal>
        <Select.Trigger />
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <Select.Item value="a">A</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </PortalHost>
  );
  const { getByTestId, rerender } = await render(await screen(false));
  const underlay = () => getByTestId("content", { includeHiddenElements: true }).parent;

  expect(underlay()).toHaveProp("collapsable", false);
  await rerender(await screen(true));
  expect(underlay()).toHaveProp("importantForAccessibility", "no-hide-descendants");
  expect(underlay()).toHaveProp("collapsable", false);
  await rerender(await screen(false));
  expect(underlay()).toHaveProp("collapsable", false);
});
