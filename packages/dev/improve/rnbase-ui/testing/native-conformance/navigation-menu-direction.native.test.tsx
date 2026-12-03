import * as React from "react";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { PortalHost } from "@rnbase-ui/react/host";
import { NavigationMenu } from "@rnbase-ui/react/navigation-menu";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { View } from "react-native";

type Orientation = "horizontal" | "vertical";
type TriggerHost = React.ComponentRef<typeof NavigationMenu.Trigger>;

async function mountMenu(
  orientation: Orientation,
  positions: [number, number],
  direction: "ltr" | "rtl" = "ltr",
) {
  const refs = [React.createRef<TriggerHost>(), React.createRef<TriggerHost>()];
  await render(
    <DirectionProvider direction={direction}>
      <PortalHost>
        <NavigationMenu.Root orientation={orientation}>
          <NavigationMenu.List>
            {["one", "two"].map((value, index) => (
              <NavigationMenu.Item value={value} key={value}>
                <NavigationMenu.Trigger ref={refs[index]} testID={value}>
                  {value}
                </NavigationMenu.Trigger>
                <NavigationMenu.Content
                  render={(props, state) => (
                    <View
                      {...props}
                      testID={value + "-content"}
                      accessibilityValue={{ text: state.activationDirection ?? "none" }}
                    />
                  )}
                />
              </NavigationMenu.Item>
            ))}
          </NavigationMenu.List>
          <NavigationMenu.Portal>
            <NavigationMenu.Positioner>
              <NavigationMenu.Popup>
                <NavigationMenu.Viewport />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>
      </PortalHost>
    </DirectionProvider>,
  );
  refs.forEach((ref, index) => {
    Object.defineProperty(ref.current, "getBoundingClientRect", {
      configurable: true,
      value: () => {
        const x = orientation === "horizontal" ? positions[index] : 0;
        const y = orientation === "vertical" ? positions[index] : 0;
        return { x, y, left: x, top: y, right: x + 80, bottom: y + 32, width: 80, height: 32 };
      },
    });
  });
}

async function pressTrigger(name: string) {
  await fireEvent.press(screen.getByTestId(name));
}

function expectDirection(content: string, text: string) {
  expect(
    screen.getByTestId(content + "-content", { includeHiddenElements: true }).props
      .accessibilityValue?.text,
  ).toBe(text);
}

describe("<NavigationMenu.Root />", () => {
  describe("interactions", () => {
    it.each([
      ["horizontal", "right", "left"],
      ["vertical", "down", "up"],
    ] as const)(
      "reports %s activation direction when switching in either direction",
      async (orientation, forward, backward) => {
        await mountMenu(orientation, [0, orientation === "horizontal" ? 120 : 80]);
        await pressTrigger("one");
        await pressTrigger("two");
        expectDirection("two", forward);
        await pressTrigger("one");
        expectDirection("one", backward);
      },
    );
  });
});

describe("native trigger geometry", () => {
  it("keeps the last direction when both triggers occupy the same position on the active axis", async () => {
    const positions: [number, number] = [0, 120];
    await mountMenu("horizontal", positions);
    await pressTrigger("one");
    await pressTrigger("two");
    expectDirection("two", "right");
    positions[0] = positions[1];
    await pressTrigger("one");
    expectDirection("one", "right");
  });

  it.each(["ltr", "rtl"] as const)(
    "follows reversed on-screen positions in %s when registration order stays the same",
    async (direction) => {
      await mountMenu("horizontal", [120, 0], direction);
      await pressTrigger("one");
      await pressTrigger("two");
      expectDirection("two", "left");
      await pressTrigger("one");
      expectDirection("one", "right");
    },
  );
});
