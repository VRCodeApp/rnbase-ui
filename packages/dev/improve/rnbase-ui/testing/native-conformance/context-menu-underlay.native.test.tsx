import { fireEvent, render, screen } from "@testing-library/react-native";
import { ContextMenu } from "@rnbase-ui/react/context-menu";
import { PortalHost } from "@rnbase-ui/react/host";
import { View } from "react-native";

jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);

describe("native ContextMenu focus", () => {
  it("keeps the app under the same native view while a modal menu opens", async () => {
    await render(
      <PortalHost>
        <View testID="app" />
        <ContextMenu.Root>
          <ContextMenu.Trigger testID="surface">Surface</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup testID="popup" />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      </PortalHost>,
    );
    const underlay = () => screen.getByTestId("app").parent!;
    // Fabric would otherwise flatten this view until it hides the app from accessibility, and
    // reparenting the app on either change drops the focused View.
    expect(underlay().props.collapsable).toBe(false);
    expect(underlay().props.importantForAccessibility).toBeUndefined();

    await fireEvent(screen.getByTestId("surface"), "longPress", {
      nativeEvent: { pageX: 12, pageY: 12, touches: [] },
      preventDefault: jest.fn(),
      stopPropagation: jest.fn(),
    });
    await screen.findByTestId("popup", { includeHiddenElements: true });
    const app = screen.getByTestId("app", { includeHiddenElements: true });
    expect(app.parent!.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(app.parent!.props.collapsable).toBe(false);
  });
});
