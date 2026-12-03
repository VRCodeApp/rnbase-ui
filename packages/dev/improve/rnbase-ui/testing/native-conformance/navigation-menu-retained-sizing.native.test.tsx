import * as React from "react";
import { PortalHost } from "@rnbase-ui/react/host";
import { NavigationMenu } from "@rnbase-ui/react/navigation-menu";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { DeviceEventEmitter, Dimensions, StyleSheet, Text, View } from "react-native";
import { nativePublicHost } from "#overlay-fixture";

const includeHidden = { includeHiddenElements: true };
const first = { width: 250, height: 220 };
const second = { width: 250, height: 300 };

function RetainedMenu({ inline = false }: { inline?: boolean }) {
  const popup = (
    <NavigationMenu.Positioner testID="positioner" side="top">
      <NavigationMenu.Popup testID="popup">
        <NavigationMenu.Viewport />
      </NavigationMenu.Popup>
    </NavigationMenu.Positioner>
  );
  return (
    <PortalHost>
      <NavigationMenu.Root>
        <NavigationMenu.List>
          <NavigationMenu.Item value="parent">
            <NavigationMenu.Trigger testID="parent-trigger">Parent</NavigationMenu.Trigger>
            <NavigationMenu.Content keepMounted>
              <View style={{ width: 250, height: 44 }}>
                <NavigationMenu.Link href="#parent">Parent link</NavigationMenu.Link>
              </View>
              <NavigationMenu.Root defaultValue="first">
                <NavigationMenu.List style={{ height: 56, flexDirection: "row" }}>
                  {Object.entries({ first, second }).map(([value, size]) => (
                    <NavigationMenu.Item key={value} value={value}>
                      <NavigationMenu.Trigger testID={`trigger-${value}`}>
                        {value}
                      </NavigationMenu.Trigger>
                      <NavigationMenu.Content testID={value} keepMounted>
                        <View style={{ width: size.width, height: size.height - 100 }}>
                          <Text>{value} panel</Text>
                        </View>
                      </NavigationMenu.Content>
                    </NavigationMenu.Item>
                  ))}
                </NavigationMenu.List>
                <NavigationMenu.Viewport testID="nested-viewport" />
              </NavigationMenu.Root>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        {inline ? popup : <NavigationMenu.Portal>{popup}</NavigationMenu.Portal>}
      </NavigationMenu.Root>
    </PortalHost>
  );
}

function positioner() {
  return screen.getByTestId("positioner");
}

function placement() {
  return StyleSheet.flatten(positioner().props.style);
}

async function layout(size: typeof first) {
  await fireEvent.layout(positioner(), { x: 0, y: 0, ...size });
}

function setMeasurement(
  node: ReturnType<typeof screen.getByTestId>,
  measure: (receive: (x: number, y: number, width: number, height: number) => void) => void,
) {
  const host = nativePublicHost(node);
  Object.defineProperty(host, "measureInWindow", { configurable: true, value: measure });
}

async function openMenu(inline = false) {
  await render(<RetainedMenu inline={inline} />);
  const trigger = screen.getByTestId("parent-trigger");
  setMeasurement(trigger, (receive) => receive(250, 450, 80, 32));
  await fireEvent.press(trigger);

  const viewport = screen.getByTestId("nested-viewport");
  const firstPanel = screen.getByTestId("first");
  const secondPanel = screen.getByTestId("second", includeHidden);
  expect(viewport).toContainElement(firstPanel);
  expect(viewport).toContainElement(secondPanel);
  expect(firstPanel).toBeVisible();
  expect(secondPanel).toHaveStyle({ display: "none" });

  await layout(first);
  await waitFor(() => expect(placement()).toMatchObject({ left: 165, top: 230 }));
  return { firstPanel, secondPanel };
}

function deferMeasurements() {
  const pending: ((x: number, y: number, width: number, height: number) => void)[] = [];
  setMeasurement(positioner(), (receive) => pending.push(receive));
  return pending;
}

async function press(value: "first" | "second") {
  await fireEvent.press(screen.getByTestId(`trigger-${value}`));
}

let initialWindow: ReturnType<typeof Dimensions.get>;

beforeEach(async () => {
  initialWindow = Dimensions.get("window");
  await act(() =>
    DeviceEventEmitter.emit("didUpdateDimensions", {
      window: { ...initialWindow, width: 800, height: 700 },
    }),
  );
});

afterEach(async () => {
  await act(() => DeviceEventEmitter.emit("didUpdateDimensions", { window: initialWindow }));
});

describe("<NavigationMenu.Root />", () => {
  describe("nested menus", () => {
    describe("inline nested viewport", () => {
      it("updates popup sizing when a kept nested content hidden attribute changes", async () => {
        const { firstPanel, secondPanel } = await openMenu();
        setMeasurement(positioner(), (receive) => receive(165, 230, second.width, second.height));

        await press("second");

        expect(firstPanel).toHaveStyle({ display: "none" });
        expect(firstPanel).not.toBeVisible();
        expect(secondPanel).toBeVisible();
        expect(screen.getByTestId("first", includeHidden)).toBe(firstPanel);
        expect(screen.getByTestId("second")).toBe(secondPanel);
        await waitFor(() => expect(placement()).toMatchObject({ left: 165, top: 150 }));
        const popupStyle = StyleSheet.flatten(screen.getByTestId("popup").props.style);
        expect(popupStyle?.width).toBeUndefined();
        expect(popupStyle?.height).toBeUndefined();
      });
    });
  });
});

describe("native retained NavigationMenu sizing", () => {
  it("updates placement from the positioner's own layout after a retained panel switch", async () => {
    await openMenu();
    await press("second");
    await layout(second);
    await waitFor(() => expect(placement()).toMatchObject({ left: 165, top: 150 }));
  });

  it("discards a superseded size when a retained panel becomes visible again", async () => {
    const { firstPanel, secondPanel } = await openMenu();
    const pending = deferMeasurements();

    await press("second");
    expect(secondPanel).toBeVisible();
    expect(firstPanel).not.toBeVisible();
    expect(pending).toHaveLength(1);

    await press("first");
    expect(firstPanel).toBeVisible();
    expect(secondPanel).not.toBeVisible();
    expect(pending).toHaveLength(2);
    await act(() => pending[1](165, 230, first.width, first.height));
    await act(() => pending[0](165, 230, second.width, second.height));
    expect(placement()).toMatchObject({ left: 165, top: 230 });
  });

  it("preserves inline placement through an empty measurement and prefers newer layout", async () => {
    await openMenu(true);
    const pending = deferMeasurements();

    await press("second");
    expect(pending).toHaveLength(1);
    await act(() => pending[0](0, 0, 0, 0));
    expect(placement()).toMatchObject({ left: 165, top: 230 });
    await layout(second);
    await waitFor(() => expect(placement()).toMatchObject({ left: 165, top: 150 }));

    await press("first");
    expect(pending).toHaveLength(2);
    await layout(first);
    await waitFor(() => expect(placement()).toMatchObject({ left: 165, top: 230 }));
    await act(() => pending[1](165, 150, second.width, second.height));
    expect(placement()).toMatchObject({ left: 165, top: 230 });
  });
});
