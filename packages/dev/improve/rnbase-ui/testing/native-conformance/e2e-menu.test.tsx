// Install the existing Android view-manager boundary before loading the public package.
import {
  expectMenuFocus,
  focusMenuHost,
  observeMenuHost,
  pressMenuKeys,
  pressMenuPointer,
  renderMenuKeyboard,
  waitMenuFrame,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { Linking, Pressable, Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Menu } from "@rnbase-ui/react/menu";

const prefix = "rnbase-e2e://fixture";
const destinations = [
  { id: "link-one", path: "/e2e-fixtures/menu/PageOne", label: "Page one" },
  { id: "link-two", path: "/e2e-fixtures/menu/PageTwo", label: "Page two" },
];
type Destination = (typeof destinations)[number];

function MenuPage({ custom, navigate }: { custom: boolean; navigate: (path: string) => void }) {
  return (
    <>
      <Text testID="page-heading">
        {custom ? "Menu with React Router Link Items" : "Menu with Link Items"}
      </Text>
      <Menu.Root>
        <Menu.Trigger
          testID="menu-trigger"
          data-test-menu-host="menu-trigger"
          ref={observeMenuHost("menu-trigger")}
        >
          Open Menu
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner testID="menu-positioner">
            <Menu.Popup>
              {destinations.map(({ id, path, label }) => (
                <Menu.LinkItem
                  key={id}
                  testID={id}
                  data-test-menu-host={id}
                  ref={observeMenuHost(id)}
                  href={custom ? path : prefix + path}
                  render={
                    custom ? (
                      <Pressable
                        onPress={(event) => {
                          if (!event.isDefaultPrevented()) navigate(path);
                        }}
                      />
                    ) : undefined
                  }
                >
                  {label}
                </Menu.LinkItem>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </>
  );
}

async function fixture(custom = false) {
  const receive = jest.fn<void, [string]>();
  const openURL = jest.spyOn(Linking, "openURL").mockImplementation(async (uri) => {
    receive(uri);
  });

  openURL.mockClear();

  function Router() {
    const [path, setPath] = React.useState<string | null>(null);
    React.useLayoutEffect(() => {
      receive.mockImplementation((uri) =>
        setPath(uri.startsWith(prefix) ? uri.slice(prefix.length) : uri),
      );
    }, []);
    if (path === null) return <MenuPage custom={custom} navigate={receive} />;
    return (
      <>
        <Text testID="route">{path}</Text>
        <Text testID="test-page">
          {destinations.find((destination) => destination.path === path)?.label}
        </Text>
        <Pressable accessibilityRole="button" onPress={() => setPath(null)}>
          <Text>Back</Text>
        </Pressable>
      </>
    );
  }
  await renderMenuKeyboard(render, <Router />, { deliverFocusTransitions: true });

  return {
    openURL,
    receive,
    trigger: () => screen.getByTestId("menu-trigger"),
    expectPage(destination: Destination) {
      expect(screen.getByTestId("route")).toHaveTextContent(destination.path);
      expect(screen.getByTestId("test-page")).toHaveTextContent(
        new RegExp(`^${destination.label}$`),
      );
      expect(screen.queryByTestId("menu-trigger")).toBeNull();
    },
    async click(destination: Destination) {
      await pressMenuPointer(screen.getByTestId("menu-trigger"));
      expect(screen.getByTestId("menu-trigger")).toBeExpanded();
      await pressMenuPointer(screen.getByTestId(destination.id));
    },
    async back() {
      await fireEvent.press(screen.getByRole("button", { name: "Back" }));
      expect(screen.getByTestId("page-heading")).toHaveTextContent(
        custom ? "Menu with React Router Link Items" : "Menu with Link Items",
      );
      expect(screen.queryByTestId("test-page")).toBeNull();
    },
  };
}

describe("e2e", () => {
  describe("<Menu />", () => {
    describe("<Menu.LinkItem />", () => {
      it("navigates on click", async () => {
        const menu = await fixture();
        const [one, two] = destinations;
        expect(menu.openURL).not.toHaveBeenCalled();

        await menu.click(one);
        expect(menu.openURL.mock.calls).toEqual([[prefix + one.path]]);
        menu.expectPage(one);

        await menu.back();
        await menu.click(two);
        expect(menu.openURL.mock.calls).toEqual([[prefix + one.path], [prefix + two.path]]);
        menu.expectPage(two);
      });

      it("navigates on Enter key press", async () => {
        const menu = await fixture();
        const [one, two] = destinations;
        await focusMenuHost(menu.trigger());
        await pressMenuKeys("{Enter}");
        await waitMenuFrame();
        expectMenuFocus(screen.getByTestId(one.id));

        await pressMenuKeys("{ArrowDown}");
        expectMenuFocus(screen.getByTestId(two.id));
        expect(menu.openURL).not.toHaveBeenCalled();

        await pressMenuKeys("{Enter}");
        expect(menu.openURL.mock.calls).toEqual([[prefix + two.path]]);
        menu.expectPage(two);
      });

      it("navigates when rendering React Router Link component", async () => {
        const menu = await fixture(true);
        const [one, two] = destinations;
        expect(menu.receive).not.toHaveBeenCalled();

        await menu.click(one);
        expect(menu.receive.mock.calls).toEqual([[one.path]]);
        menu.expectPage(one);

        await menu.back();
        await menu.click(two);
        expect(menu.receive.mock.calls).toEqual([[one.path], [two.path]]);
        expect(menu.openURL).not.toHaveBeenCalled();
        menu.expectPage(two);
      });
    });
  });
});
