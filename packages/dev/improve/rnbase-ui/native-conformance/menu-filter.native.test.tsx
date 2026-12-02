import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { type ComponentRef, type ReactNode } from "react";
import { findNodeHandle, Platform, TextInput, View } from "react-native";

type Input = ComponentRef<typeof TextInput>;
type Trigger = ComponentRef<typeof View>;
type Node = ReturnType<typeof screen.getByTestId>;

const anchor = {
  measureInWindow(receive: (x: number, y: number, width: number, height: number) => void) {
    receive(40, 80, 100, 36);
  },
};

// The RN renderer does not perform focus. Observe the requests on public forwarded refs
// and expose the resulting input to the same RN focus API that the popup uses on-device.
function trackFocus() {
  const focus = {
    input: undefined as Input | undefined,
    trigger: undefined as Trigger | undefined,
    current: undefined as Input | Trigger | undefined,
  };
  jest
    .spyOn(TextInput.State, "currentlyFocusedInput")
    .mockImplementation(() => (focus.current === focus.input ? focus.input : undefined));
  function observeFocus(node: Input | Trigger) {
    // The RN preset installs the same focus mock on both host prototypes.
    Object.defineProperty(node, "focus", {
      configurable: true,
      value: jest.fn(() => {
        focus.current = node;
      }),
    });
  }
  return {
    focus,
    input(node: Input | null) {
      if (!node || node === focus.input) {
        return;
      }
      focus.input = node;
      observeFocus(node);
    },
    trigger(node: Trigger | null) {
      if (!node || node === focus.trigger) {
        return;
      }
      focus.trigger = node;
      Object.defineProperty(node, "measureInWindow", {
        configurable: true,
        value: anchor.measureInWindow,
      });
      observeFocus(node);
    },
  };
}

async function key(
  target: Node,
  value: string,
  modifiers: { shiftKey?: boolean; which?: number } = {},
) {
  let prevented = false;
  const event = {
    type: "keydown",
    get key() {
      return target.type === "TextInput" ? undefined : value;
    },
    get which() {
      return undefined;
    },
    target,
    currentTarget: target,
    nativeEvent: { key: value, type: "keydown", text: target.props.value, ...modifiers },
    preventDefault: () => {
      prevented = true;
    },
    isDefaultPrevented: () => prevented,
    stopPropagation: jest.fn(),
    persist: jest.fn(),
  };
  const handler =
    target.type === "TextInput" ? (value === "Enter" ? "submitEditing" : "keyPress") : "keyDown";
  await fireEvent(target, handler, event);
  return event.nativeEvent;
}

async function showMenu() {
  const positioner = screen.getByTestId("filter-positioner");
  await fireEvent.layout(positioner, { x: 0, y: 0, width: 164, height: 120 });
}

async function androidDefaultClick(element: Node, host: Trigger | undefined) {
  expect(host).toBeDefined();
  const nativeEvent = { target: findNodeHandle(host!) ?? 1, timeStamp: 100 };
  await fireEvent(element, "click", {
    type: "click",
    nativeEvent,
    target: host,
    currentTarget: host,
  });
  return nativeEvent;
}

function MenuContents({
  tracked,
  children,
  keepMounted,
  useDefaultAnchor,
  inputProps,
}: {
  tracked: ReturnType<typeof trackFocus>;
  children?: ReactNode;
  keepMounted?: boolean;
  useDefaultAnchor?: boolean;
  inputProps?: Menu.Input.Props;
}) {
  return (
    <Menu.Portal keepMounted={keepMounted}>
      <Menu.Positioner anchor={useDefaultAnchor ? undefined : anchor} testID="filter-positioner">
        <Menu.Popup testID="filter-popup">
          <Menu.Input
            aria-label="Filter actions"
            testID="filter"
            {...inputProps}
            ref={tracked.input}
          />
          <Menu.List testID="filter-list">
            {children ?? (
              <>
                <Menu.Item>Rename</Menu.Item>
                <Menu.Item>Delete</Menu.Item>
              </>
            )}
          </Menu.List>
          <Menu.Empty>No results</Menu.Empty>
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

function TestMenu({
  tracked,
  rootProps,
  autoHighlight,
  ...props
}: Omit<Parameters<typeof MenuContents>[0], "tracked"> & {
  tracked: ReturnType<typeof trackFocus>;
  rootProps?: Menu.Root.Props;
  autoHighlight?: Menu.FilterProvider.Props["autoHighlight"];
}) {
  return (
    <PortalHost>
      <Menu.FilterProvider autoHighlight={autoHighlight}>
        <Menu.Root {...rootProps}>
          <Menu.Trigger ref={tracked.trigger} testID="trigger">
            Actions
          </Menu.Trigger>
          <MenuContents tracked={tracked} {...props} />
        </Menu.Root>
      </Menu.FilterProvider>
    </PortalHost>
  );
}

async function movePointer(autoHighlight: boolean | "always") {
  const tracked = trackFocus();
  const onPress = jest.fn();
  let item: Trigger | null = null;
  await render(
    <TestMenu tracked={tracked} autoHighlight={autoHighlight} rootProps={{ defaultOpen: true }}>
      <Menu.Item>Rename</Menu.Item>
      <Menu.Item
        ref={(node) => {
          item = node;
        }}
        onClick={onPress}
      >
        Delete
      </Menu.Item>
    </TestMenu>,
  );
  await showMenu();
  const input = screen.getByTestId("filter");
  const target = screen.getByRole("menuitem", { name: "Delete" });
  expect(item).not.toBeNull();
  const pointer = (pointerType: "touch" | "mouse", type: string) => ({
    currentTarget: item,
    target: item,
    nativeEvent: { pointerType, type },
  });
  await fireEvent(target, "pointerMove", pointer("touch", "pointermove"));
  expect(target.props["data-highlighted"]).toBeUndefined();

  await fireEvent(target, "pointerMove", pointer("mouse", "pointermove"));
  expect(target).toHaveProp("data-highlighted", "");
  expect(input).toHaveProp("aria-activedescendant", target.props.nativeID);
  expect(onPress).not.toHaveBeenCalled();

  await fireEvent(target, "pointerLeave", pointer("mouse", "pointerleave"));
  return target;
}

describe("native Android Menu activation", () => {
  it("reports the original default View click when an enabled item closes the menu", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const tracked = trackFocus();
    const onOpenChange = jest.fn<void, [boolean, Menu.Root.ChangeEventDetails]>();
    const onDisabledClick = jest.fn();
    const onItemClick = jest.fn<
      ReturnType<NonNullable<Menu.Item.Props["onClick"]>>,
      [Parameters<NonNullable<Menu.Item.Props["onClick"]>>[0]]
    >();
    let disabledHost: Trigger | undefined;
    let enabledHost: Trigger | undefined;
    await render(
      <PortalHost>
        <Menu.Root onOpenChange={onOpenChange}>
          <Menu.Trigger ref={(node) => tracked.trigger(node)}>Actions</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner testID="filter-positioner">
              <Menu.Popup>
                <Menu.Item
                  ref={(node) => {
                    disabledHost = node ?? undefined;
                  }}
                  disabled
                  onClick={onDisabledClick}
                >
                  Unavailable
                </Menu.Item>
                <Menu.Item
                  ref={(node) => {
                    enabledHost = node ?? undefined;
                  }}
                  onClick={onItemClick}
                >
                  Rename
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </PortalHost>,
    );

    const trigger = screen.getByRole("button", { name: "Actions" });
    await act(async () => tracked.focus.trigger?.focus());
    const openEvent = await androidDefaultClick(trigger, tracked.focus.trigger);
    await showMenu();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange.mock.lastCall?.[0]).toBe(true);
    expect(onOpenChange.mock.lastCall?.[1].reason).toBe("trigger-press");
    expect(onOpenChange.mock.lastCall?.[1].event).toBe(openEvent);
    expect(onOpenChange.mock.lastCall?.[1].trigger).toBe(tracked.focus.trigger);

    await androidDefaultClick(screen.getByRole("menuitem", { name: "Unavailable" }), disabledHost);
    expect(onDisabledClick).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledTimes(1);

    const closeEvent = await androidDefaultClick(
      screen.getByRole("menuitem", { name: "Rename" }),
      enabledHost,
    );
    expect(onItemClick).toHaveBeenCalledTimes(1);
    expect(onItemClick.mock.lastCall?.[0].nativeEvent).toBe(closeEvent);
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange.mock.lastCall?.[0]).toBe(false);
    expect(onOpenChange.mock.lastCall?.[1].reason).toBe("item-press");
    expect(onOpenChange.mock.lastCall?.[1].event).toBe(closeEvent);
    expect(onOpenChange.mock.lastCall?.[1].event).not.toHaveProperty("detail");
  });
});

describe("<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider>", () => {
  describe("filtering", () => {
    it("highlights the first item while keeping input focus when opened with the keyboard", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const tracked = trackFocus();
      await render(<TestMenu tracked={tracked} />);
      const trigger = screen.getByTestId("trigger");
      await act(async () => tracked.focus.trigger?.focus());
      await androidDefaultClick(trigger, tracked.focus.trigger);
      await showMenu();
      const input = screen.getByTestId("filter");
      const first = screen.getByRole("menuitem", { name: "Rename" });
      await waitFor(() => expect(tracked.focus.current === tracked.focus.input).toBe(true));
      expect(input.props["data-highlighted"]).toBeUndefined();
      expect(input).toHaveProp("aria-activedescendant", first.props.nativeID);
    });

    describe("prop: autoHighlight", () => {
      it('preserves a pointer highlight when autoHighlight is "always"', async () => {
        const target = await movePointer("always");
        expect(target).toHaveProp("data-highlighted", "");
      });

      it('keeps the highlight when an item\'s text changes with autoHighlight="always"', async () => {
        const tracked = trackFocus();
        function InboxMenu({ count }: { count: number }) {
          return (
            <TestMenu tracked={tracked} autoHighlight="always" rootProps={{ open: true }}>
              <Menu.Item>Inbox ({count})</Menu.Item>
              <Menu.Item>Archive</Menu.Item>
              <Menu.Item>Delete</Menu.Item>
            </TestMenu>
          );
        }
        const view = await render(<InboxMenu count={1} />);
        await showMenu();
        const input = screen.getByTestId("filter");
        await act(async () => tracked.focus.input?.focus());
        await key(input, "ArrowDown");
        await key(input, "ArrowDown");
        const remove = screen.getByRole("menuitem", { name: "Delete" });
        expect(remove).toHaveProp("data-highlighted", "");

        await view.rerender(<InboxMenu count={2} />);
        expect(screen.getByRole("menuitem", { name: "Inbox (2)" })).toBeVisible();
        expect(remove).toHaveProp("data-highlighted", "");
        expect(input).toHaveProp("aria-activedescendant", remove.props.nativeID);
      });
    });
  });

  describe("prop: autoHighlight", () => {
    it("clears a pointer highlight on pointer leave by default", async () => {
      const target = await movePointer(false);
      expect(target.props["data-highlighted"]).toBeUndefined();
    });
  });

  it("filters items by text and shows the empty state", async () => {
    const tracked = trackFocus();
    await render(<TestMenu tracked={tracked} rootProps={{ defaultOpen: true }} />);
    await showMenu();
    const input = screen.getByTestId("filter");
    await fireEvent(input, "change", { nativeEvent: { text: "del" } });
    expect(screen.queryByRole("menuitem", { name: "Rename" })).toBeNull();
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "Delete" })).toBeVisible());
    expect(screen.queryByText("No results")).toBeNull();
    await fireEvent(input, "change", { nativeEvent: { text: "" } });
    await fireEvent(input, "change", { nativeEvent: { text: "zzz" } });
    expect(screen.queryAllByRole("menuitem")).toHaveLength(0);
    expect(screen.getByText("No results")).toBeVisible();
  });

  it("navigates the list from the input with aria-activedescendant", async () => {
    const tracked = trackFocus();
    const rename = jest.fn();
    const remove = jest.fn();
    await render(
      <TestMenu tracked={tracked} rootProps={{ defaultOpen: true }}>
        <Menu.Item onClick={rename}>Rename</Menu.Item>
        <Menu.Item disabled onClick={remove}>
          Delete
        </Menu.Item>
      </TestMenu>,
    );
    await showMenu();
    const input = screen.getByTestId("filter");
    await waitFor(() => expect(tracked.focus.current === tracked.focus.input).toBe(true));
    const disabled = screen.getByRole("menuitem", { name: "Delete" });
    expect(disabled).toBeDisabled();
    await userEvent.setup().press(disabled);
    expect(remove).not.toHaveBeenCalled();
    await key(input, "ArrowDown");
    const first = screen.getByRole("menuitem", { name: "Rename" });
    expect(input).toHaveProp("aria-activedescendant", first.props.nativeID);
    expect(tracked.focus.current === tracked.focus.input).toBe(true);
    await key(input, "Enter");
    expect(rename).toHaveBeenCalledTimes(1);
  });

  it("does not extend to a plain submenu inside the filterable menu", async () => {
    const tracked = trackFocus();
    await render(
      <TestMenu tracked={tracked} rootProps={{ defaultOpen: true }}>
        <Menu.Item>Rename</Menu.Item>
        <Menu.SubmenuRoot>
          <Menu.SubmenuTrigger>Move to</Menu.SubmenuTrigger>
          <Menu.Portal>
            <Menu.Positioner anchor={anchor} testID="plain-submenu-positioner">
              <Menu.Popup testID="plain-submenu">
                <Menu.Item>Projects</Menu.Item>
                <Menu.Item>Archive</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.SubmenuRoot>
      </TestMenu>,
    );
    await showMenu();
    const trigger = screen.getByRole("menuitem", { name: "Move to" });
    expect(trigger).toHaveProp("aria-haspopup", "menu");
    await userEvent.setup().press(trigger);
    await fireEvent.layout(screen.getByTestId("plain-submenu-positioner"), {
      x: 0,
      y: 0,
      width: 144,
      height: 92,
    });
    const popup = screen.getByTestId("plain-submenu");
    await waitFor(() => expect(popup).toBeVisible());
    expect(popup).toHaveProp("role", "menu");
    expect(popup.props.accessibilityLabelledBy).toContain(trigger.props.nativeID);
    expect(screen.getAllByRole("searchbox")).toHaveLength(1);
    await fireEvent(screen.getByTestId("filter"), "change", { nativeEvent: { text: "ren" } });
    expect(screen.queryByRole("menuitem", { name: "Move to" })).toBeNull();
  });

  describe("consumer props", () => {
    it("lets a consumer key handler on the input opt out of list navigation and activation", async () => {
      const tracked = trackFocus();
      const pressed = jest.fn();
      const onKeyDown: NonNullable<Menu.Input.Props["onKeyDown"]> = (event) => {
        if ("key" in event && (event.key === "ArrowUp" || event.key === "Enter")) {
          event.preventBaseUIHandler();
        }
      };
      await render(
        <TestMenu tracked={tracked} rootProps={{ defaultOpen: true }} inputProps={{ onKeyDown }}>
          <Menu.Item onClick={pressed}>Rename</Menu.Item>
          <Menu.Item>Delete</Menu.Item>
        </TestMenu>,
      );
      await showMenu();
      const input = screen.getByTestId("filter");
      await waitFor(() => expect(tracked.focus.current === tracked.focus.input).toBe(true));
      const rename = screen.getByRole("menuitem", { name: "Rename" });
      await key(input, "ArrowDown");
      expect(input).toHaveProp("aria-activedescendant", rename.props.nativeID);
      await key(input, "ArrowUp");
      await key(input, "Enter");
      expect(input).toHaveProp("aria-activedescendant", rename.props.nativeID);
      expect(pressed).not.toHaveBeenCalled();
    });
  });

  describe("leaving the menu", () => {
    it("closes on Escape even with a query typed", async () => {
      const tracked = trackFocus();
      const onOpenChange = jest.fn();
      await render(
        <TestMenu
          tracked={tracked}
          useDefaultAnchor
          rootProps={{ defaultOpen: true, onOpenChange }}
        />,
      );
      await showMenu();
      const input = screen.getByTestId("filter");
      await fireEvent(input, "change", { nativeEvent: { text: "ren" } });
      expect(input).toHaveProp("value", "ren");
      await waitFor(() => expect(tracked.focus.current === tracked.focus.input).toBe(true));
      await key(input, "Escape");
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "escape-key" }),
      );
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      expect(await screen.findByTestId("trigger")).toBeOnTheScreen();
      await waitFor(() => expect(tracked.focus.current === tracked.focus.trigger).toBe(true));
    });

    it("keeps input focus when a Shift+Tab close is canceled", async () => {
      const tracked = trackFocus();
      const onOpenChange = jest.fn((open: boolean, details: Menu.Root.ChangeEventDetails) => {
        if (!open) details.cancel();
      });
      await render(<TestMenu tracked={tracked} rootProps={{ defaultOpen: true, onOpenChange }} />);
      await showMenu();
      const input = screen.getByTestId("filter");
      await waitFor(() => expect(tracked.focus.current === tracked.focus.input).toBe(true));
      await key(input, "Tab", { shiftKey: true });
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({
          reason: "focus-out",
          isCanceled: true,
        }),
      );
      expect(tracked.focus.current === tracked.focus.input).toBe(true);
      expect(screen.getByTestId("filter-list")).toBeOnTheScreen();
      await fireEvent(input, "change", { nativeEvent: { text: "r" } });
      expect(input).toHaveProp("value", "r");
    });
  });

  it("announces a dialog from a detached trigger attached to a filterable root", async () => {
    const tracked = trackFocus();
    const handle = Menu.createHandle();
    await render(
      <PortalHost>
        <Menu.Trigger handle={handle} ref={tracked.trigger} testID="detached">
          Actions
        </Menu.Trigger>
        <Menu.FilterProvider>
          <Menu.Root handle={handle}>
            <MenuContents tracked={tracked} />
          </Menu.Root>
        </Menu.FilterProvider>
      </PortalHost>,
    );
    const trigger = screen.getByTestId("detached");
    expect(trigger).toHaveProp("aria-haspopup", "dialog");
    await fireEvent(trigger, "pointerDown", {
      nativeEvent: { type: "pointerdown", pointerType: "mouse" },
    });
    await fireEvent.press(trigger, { nativeEvent: { type: "click", pointerType: "mouse" } });
    await showMenu();
    const popup = screen.getByTestId("filter-popup");
    expect(popup).toHaveProp("role", "dialog");
    expect(trigger).toHaveProp("aria-controls", popup.props.nativeID);
    await waitFor(() => expect(tracked.focus.current === tracked.focus.input).toBe(true));
  });

  describe("prop: onItemHighlighted", () => {
    it("reports the auto-highlighted item as a programmatic change", async () => {
      const tracked = trackFocus();
      const onItemHighlighted = jest.fn();
      let duplicate: Trigger | null = null;
      await render(
        <TestMenu
          tracked={tracked}
          autoHighlight
          rootProps={{ defaultOpen: true, onItemHighlighted }}
        >
          <Menu.Item>Rename</Menu.Item>
          <Menu.Item
            ref={(node) => {
              duplicate = node;
            }}
          >
            Duplicate
          </Menu.Item>
        </TestMenu>,
      );
      await showMenu();
      const input = screen.getByTestId("filter");
      await waitFor(() => expect(tracked.focus.current === tracked.focus.input).toBe(true));
      await fireEvent(input, "change", { nativeEvent: { text: "dup" } });
      expect(onItemHighlighted).toHaveBeenCalledTimes(1);
      const [[highlighted, details]] = onItemHighlighted.mock.calls;
      expect(highlighted === duplicate).toBe(true);
      expect(details).toEqual({ reason: "none", label: "Duplicate", event: expect.any(Event) });
      await fireEvent(input, "change", { nativeEvent: { text: "dupzzz" } });
      expect(onItemHighlighted).toHaveBeenCalledTimes(2);
      expect(onItemHighlighted).toHaveBeenLastCalledWith(undefined, {
        reason: "none",
        label: undefined,
        event: expect.any(Event),
      });
    });

    it("reports keyboard highlights while the input keeps focus", async () => {
      const tracked = trackFocus();
      const onItemHighlighted = jest.fn();
      let deleteRef: Trigger | null = null;
      await render(
        <TestMenu tracked={tracked} rootProps={{ defaultOpen: true, onItemHighlighted }}>
          <Menu.Item>Rename</Menu.Item>
          <Menu.Item
            label="Remove"
            ref={(node) => {
              deleteRef = node;
            }}
          >
            Delete
          </Menu.Item>
        </TestMenu>,
      );
      await showMenu();
      const input = screen.getByTestId("filter");
      await waitFor(() => expect(tracked.focus.current === tracked.focus.input).toBe(true));
      await key(input, "ArrowDown");
      const event = await key(input, "ArrowDown");
      expect(tracked.focus.current === tracked.focus.input).toBe(true);
      expect(deleteRef).not.toBeNull();
      expect(onItemHighlighted).toHaveBeenCalledTimes(2);
      const [item, details] = onItemHighlighted.mock.lastCall ?? [];
      expect(item === deleteRef).toBe(true);
      expect(details).toEqual({ reason: "keyboard", label: "Remove", event });
    });
  });
});
