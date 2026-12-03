import * as React from "react";
import { Menu } from "@rnbase-ui/react/menu";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Animated, StyleSheet, type ViewProps } from "react-native";
import {
  flushOverlayCloseFocus,
  measureNestedFixtureAnchor,
  nativeClock,
  renderUnderPortalHost,
} from "#overlay-fixture";

const hidden = { includeHiddenElements: true };
const duration = 256;
type Actions = React.RefObject<Menu.Root.Actions | null>;

function ExitSurface({
  host,
  ending,
  actions,
}: {
  host: ViewProps;
  ending: boolean;
  actions: Actions;
}) {
  const opacity = React.useMemo(() => new Animated.Value(1), []);
  React.useEffect(() => {
    if (!ending) {
      opacity.setValue(1);
      return undefined;
    }
    const animation = Animated.timing(opacity, { toValue: 0, duration, useNativeDriver: false });
    animation.start(({ finished }) => {
      if (finished) actions.current?.unmount();
    });
    return () => animation.stop();
  }, [actions, ending, opacity]);
  return <Animated.View {...host} style={[host.style, { opacity }]} />;
}

function RetainedPopup({ actions, children }: { actions: Actions; children: React.ReactNode }) {
  return (
    <Menu.Positioner testID="retained-positioner">
      <Menu.Popup
        testID="retained-popup"
        render={(host, state) => (
          <ExitSurface host={host} ending={state.transitionStatus === "ending"} actions={actions} />
        )}
      >
        {children}
      </Menu.Popup>
    </Menu.Positioner>
  );
}

function expectExitInProgress() {
  const popup = screen.getByTestId("retained-popup", hidden);
  expect(popup).toHaveProp("data-ending-style", "");
  const opacity = StyleSheet.flatten(popup.props.style)?.opacity;
  expect(opacity).toBeGreaterThan(0);
  expect(opacity).toBeLessThan(1);
}

nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });
afterAll(flushOverlayCloseFocus);

describe("<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering", () => {
  it("keeps submenu filtering updated during the exit transition", async () => {
    const actions = React.createRef<Menu.Root.Actions>();
    const complete = jest.fn();
    let addApricot!: () => void;
    function App() {
      const [open, setOpen] = React.useState(true);
      const [items, setItems] = React.useState(["Apple", "Banana"]);
      addApricot = () => setItems((current) => [...current, "Apricot"]);
      return (
        <Menu.Root defaultOpen>
          <Menu.Trigger testID="actions">Actions</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner testID="outer-positioner">
              <Menu.Popup>
                <Menu.FilterProvider>
                  <Menu.SubmenuRoot
                    actionsRef={actions}
                    open={open}
                    onOpenChange={(next, details) => {
                      if (!next) details.preventUnmountOnClose();
                      setOpen(next);
                    }}
                    onOpenChangeComplete={complete}
                  >
                    <Menu.SubmenuTrigger testID="fruit">Fruit</Menu.SubmenuTrigger>
                    <Menu.Portal>
                      <RetainedPopup actions={actions}>
                        <Menu.Input aria-label="Filter fruit" testID="input" />
                        <Menu.List>
                          {items.map((item) => (
                            <Menu.Item key={item}>{item}</Menu.Item>
                          ))}
                        </Menu.List>
                      </RetainedPopup>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                </Menu.FilterProvider>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }

    await renderUnderPortalHost(<App />);
    const layout = { x: 0, y: 0, width: 160, height: 120 };
    measureNestedFixtureAnchor(screen.getByTestId("actions", hidden));
    measureNestedFixtureAnchor(screen.getByTestId("fruit", hidden));
    await fireEvent.layout(screen.getByTestId("outer-positioner", hidden), layout);
    await fireEvent.layout(screen.getByTestId("retained-positioner", hidden), layout);
    const input = screen.getByTestId("input", hidden);
    expect(screen.getByRole("menuitem", { name: "Apple", ...hidden })).toBeVisible();
    await fireEvent(input, "change", { nativeEvent: { text: "ap", eventCount: 1 } });
    expect(input).toHaveProp("value", "ap");
    await act(() => actions.current!.close());
    await nativeClock.tickAsync(64);
    expectExitInProgress();
    expect(input).toHaveProp("value", "ap");
    await act(() => addApricot());
    expect(screen.getByRole("menuitem", { name: "Apricot", ...hidden })).toBeVisible();
    expect(screen.queryByRole("menuitem", { name: "Banana", ...hidden })).toBeNull();
    expect(complete).not.toHaveBeenCalledWith(false);
    await nativeClock.tickAsync(duration);
    expect(complete).toHaveBeenCalledWith(false);
    expect(screen.queryByTestId("retained-popup", hidden)).toBeNull();
    await fireEvent.press(screen.getByTestId("fruit", hidden));
    await fireEvent.layout(screen.getByTestId("retained-positioner", hidden), layout);
    expect(screen.getByTestId("input", hidden)).toHaveProp("value", "");
    expect(screen.getByRole("menuitem", { name: "Banana", ...hidden })).toBeVisible();
  });
});

describe("<Menu.Root />", () => {
  describe.each([{ name: "contained triggers" }, { name: "detached triggers" }])(
    "when using $name",
    ({ name }) => {
      it("controlled open interactions › keeps the trigger that reopens the menu before its exit animation completes", async () => {
        const handle = Menu.createHandle();
        const actions = React.createRef<Menu.Root.Actions>();
        const complete = jest.fn();
        let deferOpen = false;
        let deferred: boolean | undefined;
        let setOpenExternal!: (next: boolean) => void;
        function App() {
          const [open, setOpen] = React.useState(false);
          setOpenExternal = setOpen;
          const detached = name === "detached triggers";
          const triggers = ["First", "Second"].map((label) => (
            <Menu.Trigger
              key={label}
              id={label}
              testID={label}
              handle={detached ? handle : undefined}
            >
              {label}
            </Menu.Trigger>
          ));
          return (
            <>
              {detached && triggers}
              <Menu.Root
                handle={detached ? handle : undefined}
                actionsRef={actions}
                open={open}
                onOpenChange={(next, details) => {
                  if (!next) details.preventUnmountOnClose();
                  if (deferOpen) deferred = next;
                  else setOpen(next);
                }}
                onOpenChangeComplete={complete}
              >
                {!detached && triggers}
                <Menu.Portal keepMounted>
                  <RetainedPopup actions={actions}>
                    <Menu.Item>Item</Menu.Item>
                  </RetainedPopup>
                </Menu.Portal>
              </Menu.Root>
            </>
          );
        }
        await renderUnderPortalHost(<App />);
        const first = screen.getByTestId("First", hidden);
        const second = screen.getByTestId("Second", hidden);
        await fireEvent.press(first);
        expect(first).toHaveProp("accessibilityState", expect.objectContaining({ expanded: true }));
        await act(() => actions.current!.close());
        expect(screen.getByTestId("retained-popup", hidden)).toHaveProp("data-ending-style", "");
        deferOpen = true;
        await fireEvent.press(second);
        expect(deferred).toBe(true);
        await nativeClock.tickAsync(64);
        expectExitInProgress();
        expect(complete).not.toHaveBeenCalledWith(false);
        await nativeClock.tickAsync(duration);
        expect(complete).toHaveBeenCalledWith(false);
        await act(() => setOpenExternal(true));
        expect(second).toHaveProp(
          "accessibilityState",
          expect.objectContaining({ expanded: true }),
        );
        expect(first).toHaveProp(
          "accessibilityState",
          expect.objectContaining({ expanded: false }),
        );
      });
    },
  );
});
