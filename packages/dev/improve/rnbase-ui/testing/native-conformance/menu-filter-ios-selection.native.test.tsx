import * as React from "react";
import { Menu } from "@rnbase-ui/react/menu";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { TextInput } from "react-native";
import {
  deliverAcceptedNativeFocus,
  focusFixtureInput,
  nativeBubble,
  nativePointer,
  nativePublicHost,
  renderUnderPortalHost,
} from "#overlay-fixture";

type Host = ReturnType<typeof screen.getByTestId>;
const search = (name = "Filter actions") => screen.getByRole("searchbox", { name });
const item = (name: string) => screen.getByRole("menuitem", { name });
const selected = (node: Host) => node.props.accessibilityState?.selected;

function Submenu({ label, filter, editor }: { label: string; filter?: boolean; editor?: boolean }) {
  const submenu = (
    <Menu.SubmenuRoot>
      <Menu.SubmenuTrigger>{label}</Menu.SubmenuTrigger>
      <Menu.Portal>
        <Menu.Positioner testID="child-positioner">
          <Menu.Popup>
            {editor ? <Menu.Input aria-label="Filter more actions" /> : null}
            <Menu.List>
              <Menu.Item>{filter ? "Share" : "Copy"}</Menu.Item>
            </Menu.List>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.SubmenuRoot>
  );
  return filter ? <Menu.FilterProvider>{submenu}</Menu.FilterProvider> : submenu;
}

interface Options {
  autoFocus?: boolean;
  inputKey?: string;
  showInput?: boolean;
  close?: boolean;
  children?: React.ReactNode;
  popupAccessible?: boolean;
}

function FilterMenu({
  autoFocus,
  inputKey,
  showInput = true,
  close,
  children,
  popupAccessible,
}: Options) {
  const [open, setOpen] = React.useState(true);
  React.useEffect(() => {
    if (close) setOpen(false);
  }, [close]);
  return (
    <Menu.FilterProvider autoHighlight={close === undefined ? undefined : "always"}>
      <Menu.Root
        {...(close === undefined ? { defaultOpen: true } : { open, onOpenChange: setOpen })}
      >
        <Menu.Trigger openOnHover={close !== undefined} delay={0}>
          Actions
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner testID="parent-positioner">
            <Menu.Popup
              testID="filter-popup"
              {...(popupAccessible === undefined ? {} : { accessible: popupAccessible })}
            >
              {showInput && (
                <Menu.Input key={inputKey} aria-label="Filter actions" autoFocus={autoFocus} />
              )}
              <Menu.List>
                {children ?? (
                  <>
                    <Menu.Item>Apple</Menu.Item>
                    <Menu.Item>Banana</Menu.Item>
                  </>
                )}
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </Menu.FilterProvider>
  );
}

async function layout(id = "parent-positioner") {
  await fireEvent.layout(await screen.findByTestId(id, { includeHiddenElements: true }), {
    x: 0,
    y: 0,
    width: 160,
    height: 124,
  });
}

async function acceptFocus(editor: Host) {
  const blur = await focusFixtureInput(editor);
  await deliverAcceptedNativeFocus(editor);
  expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(editor)).toBe(true);
  return async () => {
    await blur();
    await nativeBubble(editor, "onBlur", { nativeEvent: {} });
  };
}

async function key(editor: Host, name: string) {
  expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(editor)).toBe(true);
  await fireEvent(editor, "keyPress", {
    nativeEvent: { key: name },
    persist() {},
    preventDefault() {},
    stopPropagation() {},
  });
}

function active(editor: Host, node: Host) {
  expect(node).toHaveProp("data-highlighted", "");
  expect(node.props.nativeID).toEqual(expect.any(String));
  expect(editor).toHaveProp("aria-activedescendant", node.props.nativeID);
  expect(selected(node)).toBe(true);
}

describe("<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> (WebKit)", () => {
  it("marks only the highlighted item while its input is focused in WebKit", async () => {
    await renderUnderPortalHost(<FilterMenu />);
    await layout();
    const editor = search();
    const blur = await acceptFocus(editor);
    const apple = item("Apple");
    const banana = item("Banana");
    expect(selected(apple)).toBeUndefined();
    await key(editor, "ArrowDown");
    active(editor, apple);
    expect(selected(banana)).toBeUndefined();
    await key(editor, "ArrowDown");
    active(editor, banana);
    expect(selected(apple)).toBeUndefined();
    await blur();
    expect(selected(banana)).toBeUndefined();
    await acceptFocus(editor);
    active(editor, banana);
  });

  it("keeps selection state for an auto-focused input in Strict Mode", async () => {
    await renderUnderPortalHost(
      <React.StrictMode>
        <FilterMenu autoFocus />
      </React.StrictMode>,
    );
    await layout();
    const editor = search();
    expect(editor).toHaveProp("autoFocus", true);
    await acceptFocus(editor);
    await key(editor, "ArrowDown");
    active(editor, item("Apple"));
  });

  it("keeps selection state when a focused input is replaced", async () => {
    const result = await renderUnderPortalHost(<FilterMenu autoFocus inputKey="first" />);
    await layout();
    const first = search();
    await acceptFocus(first);
    await result.setProps({ inputKey: "second" });
    const replacement = search();
    expect(replacement === first).toBe(false);
    expect(replacement).toHaveProp("autoFocus", true);
    await acceptFocus(replacement);
    await key(replacement, "ArrowDown");
    active(replacement, item("Apple"));
  });

  it("keeps selection in sync when a focused input is replaced without autofocus", async () => {
    const result = await renderUnderPortalHost(<FilterMenu autoFocus inputKey="first" />);
    await layout();
    const editor = search();
    await acceptFocus(editor);
    await key(editor, "ArrowDown");
    const apple = item("Apple");
    active(editor, apple);
    await result.setProps({ inputKey: "second", autoFocus: false });
    const replacement = search();
    expect(replacement === editor).toBe(false);
    expect(selected(apple)).toBe(
      TextInput.State.currentlyFocusedInput() === nativePublicHost(replacement) ? true : undefined,
    );
    await acceptFocus(replacement);
    active(replacement, apple);
  });

  it("clears selection when the focused input unmounts while the menu stays open", async () => {
    const result = await renderUnderPortalHost(<FilterMenu autoFocus />);
    await layout();
    const editor = search();
    await acceptFocus(editor);
    await key(editor, "ArrowDown");
    const apple = item("Apple");
    active(editor, apple);
    await result.setProps({ showInput: false });
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(item("Apple")).toBe(apple);
    expect(selected(apple)).toBeUndefined();
  });

  it("does not restore selection after a focused input unmounts and the menu reopens on hover", async () => {
    const result = await renderUnderPortalHost(
      <FilterMenu close={false}>
        <Menu.Item>Apple</Menu.Item>
      </FilterMenu>,
    );
    await layout();
    const editor = search();
    await acceptFocus(editor);
    active(editor, item("Apple"));
    await result.setProps({ close: true });
    await waitFor(() => expect(screen.queryByRole("searchbox")).toBeNull());
    const trigger = screen.getByRole("button", { name: "Actions" });
    await nativePointer(trigger, "pointerEnter", {
      pointerType: "mouse",
      clientX: 32,
      clientY: 24,
    });
    await layout();
    const reopened = search();
    expect(reopened === editor).toBe(false);
    expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(reopened)).toBe(false);
    expect(selected(item("Apple"))).toBeUndefined();
  });

  it("marks highlighted links and submenu triggers while their input is focused in WebKit", async () => {
    await renderUnderPortalHost(
      <FilterMenu>
        <Menu.LinkItem href="#docs">Documentation</Menu.LinkItem>
        <Submenu label="More actions" filter />
        <Submenu label="Plain submenu" />
      </FilterMenu>,
    );
    await layout();
    const editor = search();
    await acceptFocus(editor);
    const rows = ["Documentation", "More actions", "Plain submenu"].map(item);
    for (const row of rows) {
      await key(editor, "ArrowDown");
      active(editor, row);
      for (const other of rows.filter((candidate) => candidate !== row))
        expect(selected(other)).toBeUndefined();
    }
  });

  it("marks items inside an opened submenu while its input is focused", async () => {
    await renderUnderPortalHost(
      <FilterMenu>
        <Submenu label="More actions" filter editor />
      </FilterMenu>,
    );
    await layout();
    const parent = search();
    await acceptFocus(parent);
    await key(parent, "ArrowDown");
    active(parent, item("More actions"));
    await key(parent, "ArrowRight");
    await layout("child-positioner");
    const child = search("Filter more actions");
    await nativeBubble(parent, "onBlur", {
      nativeEvent: { relatedTarget: nativePublicHost(child) },
    });
    await acceptFocus(child);
    const share = item("Share");
    expect(selected(item("More actions"))).toBeUndefined();
    active(child, share);
    await key(child, "ArrowUp");
    expect(selected(share)).toBeUndefined();
    await key(child, "ArrowDown");
    active(child, share);
  });
});

it("keeps checked traits as the focused iOS editor moves selection between choice items", async () => {
  await renderUnderPortalHost(
    <FilterMenu>
      <Menu.CheckboxItem defaultChecked>Details</Menu.CheckboxItem>
      <Menu.RadioGroup defaultValue="date">
        <Menu.RadioItem value="date">Date</Menu.RadioItem>
      </Menu.RadioGroup>
    </FilterMenu>,
  );
  await layout();
  const editor = search();
  const blur = await acceptFocus(editor);
  const checkbox = screen.getByRole("checkbox", { name: "Details" });
  const radio = screen.getByRole("radio", { name: "Date" });
  for (const [current, other] of [
    [checkbox, radio],
    [radio, checkbox],
  ]) {
    await key(editor, "ArrowDown");
    active(editor, current);
    expect(selected(other)).toBeUndefined();
    expect(checkbox.props.accessibilityState?.checked).toBe(true);
    expect(radio.props.accessibilityState?.checked).toBe(true);
  }
  await blur();
  expect(selected(radio)).toBeUndefined();
  expect(radio.props.accessibilityState?.checked).toBe(true);
});

it("exposes the editor and results as separate iOS accessibility elements by default", async () => {
  const result = await renderUnderPortalHost(<FilterMenu />);
  await layout();
  const popup = screen.getByTestId("filter-popup");
  expect(popup).toHaveProp("accessible", false);
  expect(popup).toHaveProp("role", "dialog");
  expect(search()).toBeTruthy();
  expect(item("Apple")).toBeTruthy();
  await result.setProps({ popupAccessible: true });
  expect(popup).toHaveProp("accessible", true);
});
