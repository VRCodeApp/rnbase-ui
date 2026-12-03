// Install the Android view-manager boundary before loading the public package.
import {
  focusMenuHost,
  observeMenuHost,
  pressMenuKeys,
  pressMenuPointer,
  renderMenuKeyboard,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { Menu } from "@rnbase-ui/react/menu";
import { render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Animated, type ViewProps } from "react-native";
import { nativeClock } from "#overlay-fixture";

const hidden = { includeHiddenElements: true };
const parentId = "menu-popup";
const childId = "submenu-popup";
const entryMs = 300;
type Sample = { starting: boolean; instant: Menu.Popup.State["instant"] };
type Enter = (complete: () => void) => void | (() => void);

function recordEntry() {
  const opacity = new Animated.Value(1);
  const committed: Sample[] = [];
  const ended = jest.fn();
  const complete = jest.fn();
  const enter = jest.fn<ReturnType<Enter>, Parameters<Enter>>((finish) => {
    opacity.setValue(0);
    const motion = Animated.timing(opacity, {
      toValue: 1,
      duration: entryMs,
      useNativeDriver: false,
    });
    motion.start(({ finished }) => {
      ended(finished);
      if (finished) finish();
    });
    return () => motion.stop();
  });
  let lastOpacity = 1;
  opacity.addListener(({ value }) => (lastOpacity = value));
  return { enter, ended, complete, committed, opacity, currentOpacity: () => lastOpacity };
}

type Entry = ReturnType<typeof recordEntry>;

type EntryHostProps = ViewProps & {
  "data-starting-style"?: "";
  "data-instant"?: Menu.Popup.State["instant"];
};

function AnimatedPopup({ entry, style, ...props }: EntryHostProps & { entry: Entry }) {
  const starting = props["data-starting-style"] !== undefined;
  const instant = props["data-instant"];
  React.useLayoutEffect(() => {
    entry.committed.push({ starting, instant });
  }, [entry, instant, starting]);

  return <Animated.View {...props} style={[style, { opacity: entry.opacity }]} />;
}

function Popup({
  entry,
  testID,
  children,
}: Pick<Menu.Popup.Props, "testID" | "children"> & {
  entry: Entry;
}) {
  return (
    <Menu.Popup
      onEnter={entry.enter}
      testID={testID}
      render={(props) => <AnimatedPopup {...(props as EntryHostProps)} entry={entry} />}
    >
      {children}
    </Menu.Popup>
  );
}

function Fixture({
  parent,
  child,
  defaultOpen,
  keepMounted,
  submenuDefaultOpen,
  submenuOpen,
  showSubmenu = true,
  showPopup = true,
  showItem = true,
}: {
  parent: Entry;
  child: Entry;
  defaultOpen?: boolean;
  keepMounted?: boolean;
  submenuDefaultOpen?: boolean;
  submenuOpen?: boolean;
  showSubmenu?: boolean;
  showPopup?: boolean;
  showItem?: boolean;
}) {
  return (
    <Menu.Root defaultOpen={defaultOpen} onOpenChangeComplete={parent.complete}>
      <Menu.Trigger ref={observeMenuHost("trigger")} data-test-menu-host="trigger">
        Trigger
      </Menu.Trigger>
      <Menu.Portal keepMounted={keepMounted}>
        <Menu.Positioner>
          <Popup entry={parent} testID={parentId}>
            {showItem && <Menu.Item>Item</Menu.Item>}
            {showSubmenu && (
              <Menu.SubmenuRoot
                defaultOpen={submenuDefaultOpen}
                open={submenuOpen}
                onOpenChangeComplete={child.complete}
              >
                <Menu.SubmenuTrigger ref={observeMenuHost("submenu")} data-test-menu-host="submenu">
                  Submenu
                </Menu.SubmenuTrigger>
                {showPopup && (
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Popup entry={child} testID={childId}>
                        <Menu.Item>Sub item</Menu.Item>
                      </Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                )}
              </Menu.SubmenuRoot>
            )}
          </Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

async function renderEntry(
  props: Omit<React.ComponentProps<typeof Fixture>, "parent" | "child"> = {},
) {
  const parent = recordEntry();
  const child = recordEntry();
  const renderProps = { ...props, parent, child };
  const fixture = await renderMenuKeyboard(render, <Fixture {...renderProps} />, {
    deliverFocusTransitions: true,
  });
  return {
    parent,
    child,
    async setProps(updated: Partial<typeof props>) {
      Object.assign(renderProps, updated);
      await fixture.rerender(<Fixture {...renderProps} />);
    },
    async mouseOpen() {
      await pressMenuPointer(screen.getByRole("button", { name: "Trigger" }));
      await fixture.layoutNewPositioners();
    },
    async keyboardOpen() {
      await focusMenuHost(screen.getByRole("button", { name: "Trigger" }));
      await pressMenuKeys("[Enter]");
    },
    async pressSubmenu() {
      await userEvent.setup().press(screen.getByRole("menuitem", { name: "Submenu" }));
      await fixture.layoutNewPositioners();
    },
  };
}

function expectStarting(entry: Entry) {
  expect(entry.committed.some((sample) => sample.starting)).toBe(true);
}

function expectNoEntry(entry: Entry) {
  expect(entry.committed.some((sample) => sample.starting)).toBe(false);
  expect(entry.enter).not.toHaveBeenCalled();
}

async function expectEntry(entry: Entry) {
  expectStarting(entry);
  expect(entry.enter).toHaveBeenCalledTimes(1);
  expect(entry.complete).not.toHaveBeenCalled();
  await nativeClock.tickAsync(80);
  expect(entry.currentOpacity()).toBeGreaterThan(0);
  expect(entry.currentOpacity()).toBeLessThan(1);
  expect(entry.ended).not.toHaveBeenCalled();
  expect(entry.complete).not.toHaveBeenCalled();
  await nativeClock.tickAsync(entryMs);
  expect(entry.currentOpacity()).toBe(1);
  expect(entry.ended.mock.calls).toEqual([[true]]);
  expect(entry.complete.mock.calls).toEqual([[true]]);
}

function expectInheritedInstant(entry: Entry) {
  expect(screen.getByTestId(parentId, hidden)).toHaveProp("data-instant", "click");
  expect(entry.committed.some((sample) => sample.starting && sample.instant === "click")).toBe(
    true,
  );
}

describe("Menu enter transition", () => {
  nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

  it("plays the enter transition for a submenu that is open when its parent opens", async () => {
    const fixture = await renderEntry({ submenuDefaultOpen: true });
    await fixture.mouseOpen();
    expect(screen.getByTestId(childId, hidden)).toBeOnTheScreen();
    await expectEntry(fixture.child);
  });

  it("plays the enter transition for a controlled-open submenu when its parent opens", async () => {
    const fixture = await renderEntry({ submenuOpen: true });
    await fixture.mouseOpen();
    expect(screen.getByTestId(childId, hidden)).toBeOnTheScreen();
    await expectEntry(fixture.child);
  });

  it("does not play the enter transition for a menu that is open on the first render", async () => {
    const fixture = await renderEntry({ defaultOpen: true, showSubmenu: false });
    expect(screen.getByTestId(parentId, hidden)).toBeOnTheScreen();
    await nativeClock.tickAsync(100);
    expectNoEntry(fixture.parent);
  });

  it("does not play the enter transition for a submenu inside a menu that is open on the first render", async () => {
    const fixture = await renderEntry({ defaultOpen: true, submenuDefaultOpen: true });
    expect(screen.getByTestId(childId, hidden)).toBeOnTheScreen();
    await nativeClock.tickAsync(100);
    expectNoEntry(fixture.parent);
    expectNoEntry(fixture.child);
  });

  it("does not play the enter transition for a submenu when the parent popup is kept mounted", async () => {
    const fixture = await renderEntry({ keepMounted: true, submenuDefaultOpen: true });
    await fixture.mouseOpen();
    await waitFor(() => expect(screen.getByTestId(parentId)).toBeVisible());
    await nativeClock.tickAsync(100);
    expectNoEntry(fixture.child);
  });

  it("plays the enter transition for a submenu opened by the user", async () => {
    const fixture = await renderEntry({ defaultOpen: true, showItem: false });
    await fixture.pressSubmenu();
    expect(screen.getByTestId(childId, hidden)).toBeOnTheScreen();
    await expectEntry(fixture.child);
  });

  it("plays the enter transition for a submenu whose parent opened instantly", async () => {
    const fixture = await renderEntry({ submenuDefaultOpen: true });
    await fixture.keyboardOpen();
    expect(screen.getByTestId(childId, hidden)).toBeOnTheScreen();
    expectStarting(fixture.parent);
    await expectEntry(fixture.child);
    expect(fixture.parent.enter).toHaveBeenCalledTimes(1);
    expect(fixture.parent.complete.mock.calls).toEqual([[true]]);
  });

  it("marks an initially open submenu as instant when its parent opened instantly", async () => {
    const fixture = await renderEntry({ submenuDefaultOpen: true });
    await fixture.keyboardOpen();
    expect(screen.getByTestId(childId, hidden)).toBeOnTheScreen();
    expectInheritedInstant(fixture.child);
    await nativeClock.tickAsync(80);
    expect(screen.getByTestId(childId, hidden)).toHaveProp("data-instant", "click");
    await nativeClock.tickAsync(entryMs);
    expect(screen.getByTestId(childId, hidden)).not.toHaveProp("data-instant");
  });

  it("marks a submenu that mounts with `open` set as instant when its parent opened instantly", async () => {
    const fixture = await renderEntry({ submenuOpen: true });
    await fixture.keyboardOpen();
    expect(screen.getByTestId(childId, hidden)).toBeOnTheScreen();
    expectInheritedInstant(fixture.child);
    await nativeClock.tickAsync(80);
    expect(screen.getByTestId(childId, hidden)).toHaveProp("data-instant", "click");
    await nativeClock.tickAsync(entryMs);
    expect(screen.getByTestId(childId, hidden)).not.toHaveProp("data-instant");
  });

  it("clears the inherited instant type after the initial open", async () => {
    const fixture = await renderEntry({ submenuOpen: true });
    await fixture.keyboardOpen();
    expect(screen.getByTestId(childId, hidden)).toBeOnTheScreen();
    expectInheritedInstant(fixture.child);
    await nativeClock.tickAsync(entryMs + 32);
    expect(screen.getByTestId(childId, hidden)).not.toHaveProp("data-instant");

    await fixture.setProps({ submenuOpen: false });
    expect(screen.queryByTestId(childId, hidden)).toBeNull();
    await fixture.setProps({ submenuOpen: true });
    expect(screen.getByTestId(childId, hidden)).not.toHaveProp("data-instant");
  });

  it("clears the inherited instant type when a controlled close interrupts the entry", async () => {
    const fixture = await renderEntry({ submenuOpen: true });
    await fixture.keyboardOpen();
    expect(screen.getByTestId(childId, hidden)).toBeOnTheScreen();
    expectInheritedInstant(fixture.child);
    await nativeClock.tickAsync(80);
    expect(fixture.child.currentOpacity()).toBeGreaterThan(0);
    expect(fixture.child.currentOpacity()).toBeLessThan(1);
    expect(fixture.child.ended).not.toHaveBeenCalled();

    await fixture.setProps({ submenuOpen: false });
    expect(screen.queryByTestId(childId, hidden)).toBeNull();
    expect(fixture.child.ended.mock.calls).toEqual([[false]]);
    expect(fixture.child.complete.mock.calls).toEqual([[false]]);

    await fixture.setProps({ submenuOpen: true });
    expect(screen.getByTestId(childId, hidden)).not.toHaveProp("data-instant");
    await nativeClock.tickAsync(entryMs + 32);
    expect(fixture.child.ended.mock.calls).toEqual([[false], [true]]);
    expect(fixture.child.complete.mock.calls).toEqual([[false], [true]]);
  });

  it("clears the inherited instant type when the popup is not initially rendered", async () => {
    const fixture = await renderEntry({ submenuDefaultOpen: true, showPopup: false });
    await fixture.keyboardOpen();
    expect(screen.getByTestId(parentId, hidden)).toHaveProp("data-instant", "click");
    await nativeClock.tickAsync(100);

    await fixture.setProps({ showPopup: true });
    expect(screen.getByTestId(childId, hidden)).not.toHaveProp("data-instant");
    expectNoEntry(fixture.child);
  });

  it("does not mark a closed submenu as instant when it is later opened programmatically", async () => {
    const fixture = await renderEntry({ submenuOpen: false, submenuDefaultOpen: true });
    await fixture.keyboardOpen();
    expect(screen.getByTestId(parentId, hidden)).toHaveProp("data-instant", "click");
    await fixture.setProps({ submenuOpen: true });
    expect(screen.getByTestId(childId, hidden)).not.toHaveProp("data-instant");
  });
});
