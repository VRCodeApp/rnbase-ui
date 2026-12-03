import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Menu } from "@rnbase-ui/react/menu";
import { TextInput, View } from "react-native";
import {
  expectMenuFocus,
  focusMenuHost,
  hoverMenuPointer,
  observeMenuHost,
  pressMenuKeys,
  pressMenuPointer,
  pressMenuPointerType,
  renderMenuKeyboard,
  sendMenuPointer,
  waitMenuFrame,
} from "#menu-keyboard-fixture";

type Node = ReturnType<typeof screen.getByTestId>;
type Change = NonNullable<Menu.Root.Props["onOpenChange"]>;
const { dispatchMenuHostKey, menuCallbackHost } = require("#menu-keyboard-fixture") as {
  menuCallbackHost: (node: Node) => object;
  dispatchMenuHostKey: (
    node: Node,
    event: { key: string; shiftKey?: boolean; ctrlKey?: boolean },
    phase: "keyDown",
  ) => Promise<boolean>;
};
const { collectionKeyEvent, waitForNativeTimer } = require("#collection-fixture") as {
  collectionKeyEvent: (props: object) => { type: string; isDefaultPrevented(): boolean };
  waitForNativeTimer: (duration: number) => Promise<void>;
};

const node = (id: string) => screen.getByTestId(id);
const observed = (id: string, input = false) => ({
  testID: id,
  "data-test-menu-host": id,
  ref: input ? observeMenuHost(id, true) : observeMenuHost(id),
});
const measured = { "data-test-collection-positioner": "" };
const focusOptions = {
  observeContainment: true,
  observeOrder: true,
  deliverFocusTransitions: true,
};
const mount = (element: React.ReactElement) => renderMenuKeyboard(render, element, focusOptions);
const expectActive = (input: string, item: string) => {
  expect(node(input)).toHaveProp("aria-activedescendant", node(item).props.nativeID);
  expect(node(item).props.nativeID).toEqual(expect.any(String));
};

function Popup({
  scope = "parent",
  children,
  input = true,
  ...props
}: Menu.Popup.Props & {
  scope?: string;
  input?: boolean;
}) {
  return (
    <Menu.Portal>
      <Menu.Positioner {...observed(`${scope}-positioner`)} {...measured}>
        <Menu.Popup {...observed(`${scope}-popup`)} {...props}>
          {input && <Menu.Input {...observed(`${scope}-input`, true)} />}
          {children}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

function More({ children, ...triggerProps }: Menu.SubmenuTrigger.Props) {
  return (
    <Menu.FilterProvider>
      <Menu.SubmenuRoot>
        <Menu.SubmenuTrigger {...observed("more")} {...triggerProps}>
          Share
        </Menu.SubmenuTrigger>
        <Popup scope="child">
          <Menu.List>{children ?? <Menu.Item>Email</Menu.Item>}</Menu.List>
        </Popup>
      </Menu.SubmenuRoot>
    </Menu.FilterProvider>
  );
}

function FilterMenu({
  children,
  defaultValue,
  open = true,
  modal,
  triggerProps,
  onOpenChange,
  actionsRef,
  highlightItemOnHover,
  showBefore = false,
  insideBeforeTrigger = false,
  withinPopup,
}: Pick<Menu.Root.Props, "modal" | "onOpenChange" | "highlightItemOnHover" | "actionsRef"> & {
  children?: React.ReactNode;
  open?: boolean;
  defaultValue?: string;
  triggerProps?: Menu.Trigger.Props;
  showBefore?: boolean;
  insideBeforeTrigger?: boolean;
  withinPopup?: React.ReactNode;
}) {
  return (
    <View>
      {showBefore && <TextInput {...observed("before", true)} />}
      <Menu.FilterProvider defaultValue={defaultValue}>
        <Menu.Root
          defaultOpen={open}
          modal={modal}
          onOpenChange={onOpenChange}
          actionsRef={actionsRef}
          highlightItemOnHover={highlightItemOnHover}
        >
          {insideBeforeTrigger && <TextInput {...observed("before-trigger", true)} />}
          <Menu.Trigger {...observed("trigger")} {...triggerProps}>
            Actions
          </Menu.Trigger>
          <Popup>
            {children ?? (
              <Menu.List>
                <Menu.Item {...observed("rename")}>Rename</Menu.Item>
              </Menu.List>
            )}
            {withinPopup}
          </Popup>
        </Menu.Root>
      </Menu.FilterProvider>
      <TextInput {...observed("after", true)} />
    </View>
  );
}

async function waitForFocus(id: string) {
  await waitFor(() => expectMenuFocus(node(id)));
}

async function tabOutFrom(id: string) {
  expectMenuFocus(node(id));
  // The renderer delivers the key, then the native responder's focus move.
  expect(await dispatchMenuHostKey(node(id), { key: "Tab" }, "keyDown")).toBe(true);
  await focusMenuHost(node("after"));
  await waitForFocus("after");
}

describe("<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider>", () => {
  it("keeps input focus after a delayed native checkbox press", async () => {
    const change = jest.fn();
    await mount(
      <FilterMenu open={false} highlightItemOnHover={false}>
        <Menu.List>
          <Menu.Item>One</Menu.Item>
          <Menu.CheckboxItem {...observed("two")} onCheckedChange={change}>
            Two
          </Menu.CheckboxItem>
        </Menu.List>
      </FilterMenu>,
    );
    await pressMenuPointer(node("trigger"));
    await waitForFocus("parent-input");
    expect(node("two")).toHaveProp(
      "accessibilityState",
      expect.objectContaining({ checked: false }),
    );
    await waitForNativeTimer(200);
    await pressMenuPointerType(node("two"), "mouse");
    expect(change).toHaveBeenCalledTimes(1);
    expect(change.mock.calls[0][0]).toBe(true);
    expect(node("two")).toHaveProp(
      "accessibilityState",
      expect.objectContaining({ checked: true }),
    );
    expectMenuFocus(node("parent-input"));
  });

  describe("filtering", () => {
    it("does not highlight the first item while closing from the trigger with a pointer", async () => {
      const close = jest.fn<void, Parameters<Change>>((open, details) => {
        if (!open) details.preventUnmountOnClose();
      });
      await mount(<FilterMenu open={false} onOpenChange={close} />);
      await pressMenuPointer(node("trigger"));
      await waitForFocus("parent-input");
      expect(node("rename")).not.toHaveProp("data-highlighted");
      await focusMenuHost(node("trigger"));
      expect(node("rename")).not.toHaveProp("data-highlighted");
      await pressMenuPointer(node("trigger"));
      await waitFor(() =>
        expect(screen.getByTestId("parent-popup", { includeHiddenElements: true })).toHaveProp(
          "data-ending-style",
          "",
        ),
      );
      for (let frame = 0; frame < 2; frame += 1) {
        expect(screen.getByTestId("parent-input", { includeHiddenElements: true })).not.toHaveProp(
          "aria-activedescendant",
        );
        expect(screen.getByTestId("rename", { includeHiddenElements: true })).not.toHaveProp(
          "data-highlighted",
        );
        await waitMenuFrame();
      }
      expect(close.mock.calls.map(([open]) => open)).toEqual([true, false]);
    });

    it("moves focus past the menu when tabbing from the input", async () => {
      await mount(
        <FilterMenu modal={false}>
          <Menu.List testID="short-list" style={{ height: 1 }}>
            <Menu.Item style={{ height: 10 }}>Rename</Menu.Item>
            <Menu.Item style={{ height: 10 }}>Duplicate</Menu.Item>
          </Menu.List>
        </FilterMenu>,
      );
      await waitForFocus("parent-input");
      expect(node("short-list").type).toBe("RCTScrollView");
      expect(node("short-list")).toHaveStyle({ height: 1 });
      await tabOutFrom("parent-input");
      await waitFor(() => expect(screen.queryByTestId("parent-input")).toBeNull());
    });

    async function leaveSubmenuByTab(pointer: boolean) {
      const actions: NonNullable<Menu.Root.Props["actionsRef"]> = { current: null };
      const close: Change = (open, details) => {
        if (!open && pointer) details.preventUnmountOnClose();
      };
      await mount(
        <FilterMenu
          modal={false}
          open={!pointer}
          showBefore
          onOpenChange={close}
          actionsRef={actions}
        >
          <Menu.List>
            <More openOnHover={pointer ? false : undefined} />
          </Menu.List>
        </FilterMenu>,
      );
      if (pointer) await pressMenuPointer(node("trigger"));
      await waitForFocus("parent-input");
      if (pointer) await pressMenuPointer(node("more"));
      else await pressMenuKeys("[ArrowDown][ArrowRight]");
      await waitForFocus("child-input");
      await tabOutFrom("child-input");
      if (pointer) {
        await waitFor(() =>
          expect(screen.getByTestId("parent-popup", { includeHiddenElements: true })).toHaveProp(
            "data-ending-style",
            "",
          ),
        );
        expectMenuFocus(node("after"));
        await act(() => actions.current?.unmount());
        expect(screen.queryByTestId("parent-popup", { includeHiddenElements: true })).toBeNull();
      }
      await waitFor(() => expect(screen.queryByTestId("parent-input")).toBeNull());
      expect(screen.queryByTestId("child-input")).toBeNull();
      expectMenuFocus(node("after"));
    }

    it("closes a filterable submenu and moves focus to the next element when tabbing forward", async () => {
      await leaveSubmenuByTab(false);
    });

    it("closes a pointer-opened filterable submenu and moves focus forward when tabbing", async () => {
      await leaveSubmenuByTab(true);
    });

    it("focuses the input when a filterable submenu opens with the keyboard", async () => {
      await mount(
        <Menu.Root defaultOpen>
          <Menu.Trigger {...observed("trigger")}>Actions</Menu.Trigger>
          <Popup input={false}>
            <Menu.Item {...observed("rename")}>Rename</Menu.Item>
            <More delay={0}>
              <Menu.Item {...observed("documents")}>Documents</Menu.Item>
              <Menu.Item {...observed("downloads")}>Downloads</Menu.Item>
            </More>
          </Popup>
        </Menu.Root>,
      );
      await waitForFocus("parent-popup");
      await pressMenuKeys("[ArrowDown][ArrowDown][ArrowRight]");
      await waitForFocus("child-input");
      expect(node("child-input")).not.toHaveProp("data-highlighted");
      expectActive("child-input", "documents");
      await hoverMenuPointer(node("documents"));
      expectActive("child-input", "documents");
      expect(node("child-input")).toHaveProp("data-highlighted", "");
      await sendMenuPointer(node("documents"), "pointerLeave", {});
      await hoverMenuPointer(node("child-input"));
      expect(node("child-input")).not.toHaveProp("aria-activedescendant");
      expect(node("child-input")).toHaveProp("data-highlighted", "");
      await pressMenuKeys("[ArrowDown]");
      expect(node("child-input")).not.toHaveProp("data-highlighted");
      await pressMenuKeys("[ArrowUp]");
      expect(node("child-input")).not.toHaveProp("aria-activedescendant");
      expect(node("child-input")).toHaveProp("data-highlighted", "");
    });
  });

  it("preserves input focus on item presses", async () => {
    await mount(<FilterMenu />);
    await waitForFocus("parent-input");
    await sendMenuPointer(node("rename"), "pointerDown", {
      pointerType: "mouse",
      button: 0,
      buttons: 1,
    });
    const target = menuCallbackHost(node("rename"));
    const down = collectionKeyEvent({ target, currentTarget: target });
    down.type = "mousedown";
    await fireEvent(node("rename"), "mouseDown", down);
    expect(down.isDefaultPrevented()).toBe(true);
    expectMenuFocus(node("parent-input"));
    expectMenuFocus(node("rename"), true);
  });

  it("preserves modifiers when the input activates a link item", async () => {
    const click = jest.fn<void, Parameters<NonNullable<Menu.LinkItem.Props["onClick"]>>>((event) =>
      event.preventDefault(),
    );
    await mount(
      <FilterMenu>
        <Menu.List>
          <Menu.LinkItem {...observed("docs")} href="#docs" onClick={click}>
            Docs
          </Menu.LinkItem>
        </Menu.List>
      </FilterMenu>,
    );
    await waitForFocus("parent-input");
    await pressMenuKeys("[ArrowDown]");
    expectActive("parent-input", "docs");
    await dispatchMenuHostKey(node("parent-input"), { key: "Enter", ctrlKey: true }, "keyDown");
    expect(click).toHaveBeenCalledTimes(1);
    expect(click.mock.calls[0][0]).toHaveProperty("ctrlKey", true);
    expect(click.mock.calls[0][0].isDefaultPrevented()).toBe(true);
  });

  describe("server-side rendering", () => {
    it("shows the empty state after hydration when no items are rendered", async () => {
      const menu = (
        <Menu.FilterProvider>
          <Menu.Root open>
            <Popup>
              <Menu.Empty testID="empty">No actions found</Menu.Empty>
              <Menu.List />
            </Popup>
          </Menu.Root>
        </Menu.FilterProvider>
      );
      const markup = renderToStaticMarkup(<>Server menu{menu}</>);
      expect(markup).toContain("Server menu");
      expect(markup).toContain('testID="parent-input"');
      expect(markup).not.toContain("No actions found");
      await mount(menu);
      await waitFor(() => expect(node("empty")).toHaveTextContent("No actions found"));
      expect(screen.queryByRole("menuitem")).toBeNull();
    });
  });

  describe("accessible names", () => {
    it("points aria-controls at the id of a server-created render element", async () => {
      const serverElement = {
        $$typeof: Symbol.for("react.lazy"),
        _payload: <View id="filtered-actions" />,
        _init: (payload: unknown) => payload,
      } as unknown as React.ReactElement;
      await mount(
        <FilterMenu>
          <Menu.List render={serverElement}>
            <Menu.Item>Rename</Menu.Item>
          </Menu.List>
        </FilterMenu>,
      );
      expect(screen.getByRole("menu")).toHaveProp("nativeID", "filtered-actions");
      await waitFor(() =>
        expect(node("parent-input")).toHaveProp("aria-controls", "filtered-actions"),
      );
    });
  });

  describe("leaving the menu", () => {
    it("closes and returns focus to the trigger on Shift+Tab from the input", async () => {
      await mount(<FilterMenu defaultValue="re" />);
      await waitForFocus("parent-input");
      await dispatchMenuHostKey(node("parent-input"), { key: "Tab", shiftKey: true }, "keyDown");
      await waitFor(() => expect(screen.queryByTestId("parent-input")).toBeNull());
      await waitForFocus("trigger");
    });
  });
});

describe("independent menu focus inside a filterable menu", () => {
  it("returns to its own trigger on Shift+Tab", async () => {
    await mount(
      <FilterMenu
        withinPopup={
          <Menu.Root defaultOpen>
            <Menu.Trigger {...observed("independent-trigger")}>Independent</Menu.Trigger>
            <Popup scope="independent" input={false}>
              <Menu.Item {...observed("independent-item")}>Independent action</Menu.Item>
            </Popup>
          </Menu.Root>
        }
      />,
    );
    await focusMenuHost(node("independent-item"));
    await dispatchMenuHostKey(node("independent-item"), { key: "Tab", shiftKey: true }, "keyDown");
    await waitFor(() => expect(screen.queryByTestId("independent-item")).toBeNull());
    await waitForFocus("independent-trigger");
    expect(node("parent-input")).toBeOnTheScreen();
  });

  describe("focus navigation", () => {
    it("does not trap a hover-opened popup", async () => {
      const change = jest.fn();
      await mount(
        <FilterMenu open={false} triggerProps={{ openOnHover: true }} onOpenChange={change} />,
      );
      await hoverMenuPointer(node("trigger"));
      expect(await screen.findByTestId("parent-popup")).toBeOnTheScreen();
      expect(change.mock.calls[0][1].reason).toBe("trigger-hover");
      expect(node("after")).toBeVisible();
      expectMenuFocus(node("parent-input"), true);
    });

    it("does not trap a popup opened by an assistive technology click", async () => {
      await mount(<FilterMenu open={false} />);
      const trigger = node("trigger");
      const target = menuCallbackHost(trigger);
      await sendMenuPointer(trigger, "pointerDown", { pointerType: "" });
      await fireEvent(trigger, "click", {
        ...collectionKeyEvent({ target, currentTarget: target, detail: 1 }),
        type: "click",
      });
      await waitMenuFrame();
      expect(await screen.findByTestId("parent-popup")).toBeOnTheScreen();
      expect(node("after")).toBeVisible();
    });

    it("lets Tab leave a modal filterable popup and closes it", async () => {
      const change = jest.fn();
      await mount(<FilterMenu onOpenChange={change} />);
      await waitForFocus("parent-input");
      expect(node("after")).toBeVisible();
      await tabOutFrom("parent-input");
      await waitFor(() => expect(screen.queryByTestId("parent-popup")).toBeNull());
      expect(change.mock.calls[0]).toMatchObject([false, { reason: "focus-out" }]);
      expectMenuFocus(node("after"));
    });

    it("skips Clear when tabbing out of the popup", async () => {
      await mount(
        <FilterMenu defaultValue="re">
          <Menu.Clear {...observed("clear")} />
          <Menu.List>
            <Menu.Item>Rename</Menu.Item>
            <Menu.Item>Delete</Menu.Item>
          </Menu.List>
        </FilterMenu>,
      );
      await waitForFocus("parent-input");
      expect(screen.getByTestId("clear", { includeHiddenElements: true })).toHaveProp(
        "focusable",
        false,
      );
      await tabOutFrom("parent-input");
      await waitFor(() => expect(screen.queryByTestId("parent-popup")).toBeNull());
      expectMenuFocus(node("after"));
    });

    it("lets Tab leave the popup with modal={false}", async () => {
      await mount(<FilterMenu modal={false} />);
      await waitForFocus("parent-input");
      expect(node("after")).toBeVisible();
      await tabOutFrom("parent-input");
    });

    it("does not trap a menu opened by touch", async () => {
      await mount(<FilterMenu open={false} insideBeforeTrigger />);
      await pressMenuPointerType(node("trigger"), "touch");
      expect(await screen.findByTestId("parent-popup")).toBeOnTheScreen();
      expect(node("before-trigger")).toBeVisible();
      expectMenuFocus(node("parent-input"), true);
    });
  });
});

it("filters the native query on the committed Japanese edit", async () => {
  const change = jest.fn();
  await mount(
    <Menu.FilterProvider onValueChange={change}>
      <Menu.Root open>
        <Popup>
          <Menu.Empty testID="no-match">No actions found.</Menu.Empty>
          <Menu.List>
            <Menu.Item>日本語</Menu.Item>
            <Menu.Item>Rename</Menu.Item>
          </Menu.List>
        </Popup>
      </Menu.Root>
    </Menu.FilterProvider>,
  );
  expect(screen.getByText("Rename")).toBeVisible();
  expect(screen.getByText("日本語")).toBeVisible();
  expect(change).not.toHaveBeenCalled();
  await fireEvent(node("parent-input"), "change", { nativeEvent: { text: "日本", eventCount: 1 } });
  await waitFor(() => expect(screen.queryByText("Rename")).toBeNull());
  expect(screen.getByText("日本語")).toBeVisible();
  expect(node("parent-input")).toHaveProp("value", "日本");
  expect(screen.queryByTestId("no-match")).toBeNull();
  expect(change).toHaveBeenCalledTimes(1);
  expect(change.mock.calls[0][0]).toBe("日本");
});

it("keeps the filtered tree open when focus-out closure is canceled", async () => {
  const change = jest.fn<void, Parameters<Change>>((open, details) => {
    if (!open) details.cancel();
  });
  await mount(
    <FilterMenu modal={false} onOpenChange={change}>
      <Menu.List>
        <More />
      </Menu.List>
    </FilterMenu>,
  );
  await waitForFocus("parent-input");
  await pressMenuKeys("[ArrowDown][ArrowRight]");
  await waitForFocus("child-input");
  expect(change).not.toHaveBeenCalled();
  await tabOutFrom("child-input");
  expect(change).toHaveBeenCalledTimes(1);
  expect(change.mock.calls[0]).toMatchObject([false, { reason: "focus-out" }]);
  expect(node("parent-input")).toBeVisible();
  expect(node("child-input")).toBeVisible();
  expectMenuFocus(node("after"));
});
