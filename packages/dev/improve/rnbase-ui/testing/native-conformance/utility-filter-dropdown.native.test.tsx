import * as React from "react";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { TextInput, View } from "react-native";
import {
  deliverAcceptedNativeFocus,
  deliverPressEvent,
  focusFixtureInput,
  nativeBubble,
} from "#overlay-fixture";

const includeHidden = { includeHiddenElements: true };

type InputHost = React.ComponentRef<typeof TextInput>;
type PopupHost = React.ComponentRef<typeof View>;

const focusRegistry: { focusInput(host: InputHost): void; blurInput(host: InputHost): void } =
  require("react-native/Libraries/Components/TextInput/TextInputState").default;

async function focusBeforeInteraction(host: InputHost) {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  focusRegistry.focusInput(host);
  expect(TextInput.State.currentlyFocusedInput() === host).toBe(true);
}

// The RN preset shares a mock focus method between hosts. Keep each command receiver observable.
function observeFocus(host: InputHost) {
  const focus = jest.fn(host.focus.bind(host));
  host.focus = focus;
  return focus;
}

function focusRefs() {
  return { input: React.createRef<InputHost>(), popup: React.createRef<PopupHost>() };
}

describe("native filter input focus", () => {
  it.each(["Select", "Menu"] as const)(
    "%s returns from the first item to the editor on ArrowUp",
    async (name) => {
      const Filter = name === "Menu" ? Menu : Select;
      const Root: React.ComponentType<React.PropsWithChildren<{ defaultOpen: boolean }>> =
        Filter.Root;
      const input = React.createRef<InputHost>();
      let requestedFocus: InputHost | PopupHost | undefined;
      const record = (host: InputHost | PopupHost) => {
        const focus = host.focus.bind(host);
        host.focus = () => {
          requestedFocus = host;
          focus();
        };
      };
      await render(
        <PortalHost>
          <Filter.FilterProvider>
            <Root defaultOpen>
              <Filter.Trigger>Actions</Filter.Trigger>
              <Filter.Portal>
                <Filter.Positioner testID="positioner">
                  <Filter.Popup
                    ref={(host) => {
                      if (host) record(host);
                    }}
                  >
                    <Filter.Input
                      ref={(host) => {
                        input.current = host;
                        if (host) record(host);
                      }}
                      accessibilityLabel="Filter"
                    />
                    <Filter.List>
                      {["Apple", "Banana"].map((label) =>
                        name === "Menu" ? (
                          <Menu.Item key={label} testID={label}>
                            {label}
                          </Menu.Item>
                        ) : (
                          <Select.Item key={label} testID={label} value={label.toLowerCase()}>
                            {label}
                          </Select.Item>
                        ),
                      )}
                    </Filter.List>
                  </Filter.Popup>
                </Filter.Positioner>
              </Filter.Portal>
            </Root>
          </Filter.FilterProvider>
        </PortalHost>,
      );
      await fireEvent.layout(screen.getByTestId("positioner"), {
        x: 0,
        y: 0,
        width: 180,
        height: 120,
      });
      const editor = screen.getByLabelText("Filter");
      await waitFor(() => expect(requestedFocus).toBe(input.current));
      const blur = await focusFixtureInput(editor);
      try {
        await deliverAcceptedNativeFocus(editor);
        expect(editor.props["aria-activedescendant"]).toBeUndefined();
        const arrow = (key: string) =>
          nativeBubble(editor, "onKeyPress", { type: "keydown", nativeEvent: { key } });
        await arrow("ArrowDown");
        const apple = screen.getByTestId("Apple");
        expect(apple.props.nativeID).toEqual(expect.any(String));
        expect(editor).toHaveProp("aria-activedescendant", apple.props.nativeID);
        expect(apple).toHaveProp("data-highlighted", "");
        await arrow("ArrowUp");
        expect(editor.props["aria-activedescendant"]).toBeUndefined();
        expect(screen.getByTestId("Apple").props["data-highlighted"]).toBeUndefined();
        expect(requestedFocus).toBe(input.current);
        expect(TextInput.State.currentlyFocusedInput()).toBe(input.current);
        await fireEvent(editor, "change", { nativeEvent: { text: "b", eventCount: 1 } });
        expect(editor).toHaveDisplayValue("b");
      } finally {
        await blur();
      }
    },
  );
});

function FocusPopup({
  name,
  hosts,
  portal = false,
  children,
}: React.PropsWithChildren<{
  name: string;
  hosts: ReturnType<typeof focusRefs>;
  portal?: boolean;
}>) {
  const contents = (
    <Menu.Positioner>
      <Menu.Popup ref={hosts.popup} testID={name + "-popup"}>
        <Menu.Input ref={hosts.input} accessibilityLabel={name} testID={name + "-input"} />
        <Menu.List testID={name + "-list"} />
        {children}
      </Menu.Popup>
    </Menu.Positioner>
  );
  return (
    <Menu.FilterProvider>
      <Menu.Root defaultOpen>
        <Menu.Trigger>{name}</Menu.Trigger>
        {portal ? <Menu.Portal>{contents}</Menu.Portal> : contents}
      </Menu.Root>
    </Menu.FilterProvider>
  );
}

function FilterPopup({
  initialValue = "",
  onValueChange,
  inputRef,
  popupId,
  listId,
  labelled,
  children,
}: React.PropsWithChildren<{
  initialValue?: string;
  onValueChange?: React.ComponentProps<typeof Menu.FilterProvider>["onValueChange"];
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
  popupId?: string;
  listId?: string;
  labelled?: boolean;
}>) {
  const [value, setValue] = React.useState(initialValue);
  return (
    <PortalHost>
      <Menu.FilterProvider
        value={value}
        onValueChange={(nextValue, eventDetails) => {
          onValueChange?.(nextValue, eventDetails);
          setValue(nextValue);
        }}
      >
        <Menu.Root defaultOpen>
          <Menu.Trigger id={labelled ? "host-trigger" : undefined}>Actions</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup id={popupId} testID="filter-popup">
                <Menu.Input ref={inputRef} accessibilityLabel="Filter countries" />
                {children}
                {labelled && <Menu.List id={listId} testID="filter-list" />}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </Menu.FilterProvider>
    </PortalHost>
  );
}

describe("<FilterDropdown.Clear />", () => {
  it("does not render when the filter value is empty", async () => {
    await render(
      <FilterPopup>
        <Menu.Clear testID="clear" />
      </FilterPopup>,
    );

    expect(screen.queryByTestId("clear", includeHidden)).toBe(null);
  });

  it("clears the filter value and focuses the input when clicked", async () => {
    const onValueChange = jest.fn();
    const focus = jest.fn();
    await render(
      <FilterPopup
        initialValue="can"
        onValueChange={onValueChange}
        inputRef={(input) => {
          if (input) jest.spyOn(input, "focus").mockImplementation(focus);
        }}
      >
        <Menu.Clear accessibilityLabel="Clear filter" />
      </FilterPopup>,
    );
    const input = screen.getByLabelText("Filter countries");
    focus.mockClear();
    await userEvent.setup().press(screen.getByLabelText("Clear filter", includeHidden));

    expect(input).toHaveDisplayValue("");
    expect(focus).toHaveBeenCalled();
    expect(screen.queryByLabelText("Clear filter", includeHidden)).toBe(null);
    expect(onValueChange).toHaveBeenLastCalledWith(
      "",
      expect.objectContaining({ reason: "clear-press" }),
    );
  });

  it("does nothing when disabled", async () => {
    await render(
      <FilterPopup initialValue="can">
        <Menu.Clear accessibilityLabel="Clear filter" disabled />
      </FilterPopup>,
    );
    const clear = screen.getByLabelText("Clear filter", includeHidden);
    expect(clear).toBeDisabled();

    await userEvent.setup().press(clear);

    expect(screen.getByLabelText("Filter countries")).toHaveDisplayValue("can");
  });

  it("ignores a click on a disabled non-native button", async () => {
    const onValueChange = jest.fn();
    await render(
      <FilterPopup initialValue="can" onValueChange={onValueChange}>
        <Menu.Clear
          accessibilityLabel="Clear filter"
          disabled
          nativeButton={false}
          render={<View />}
        />
      </FilterPopup>,
    );

    await userEvent.setup().press(screen.getByLabelText("Clear filter", includeHidden));

    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe("<FilterDropdown.Root />", () => {
  it.each(["pointer cancellation", "focus on a different editor"] as const)(
    "discards the list press after %s",
    async (interruption) => {
      const refs = focusRefs();
      await render(
        <PortalHost>
          <FocusPopup name="Letters" hosts={refs} portal>
            <TextInput testID="another-editor" />
          </FocusPopup>
        </PortalHost>,
      );
      const input = screen.getByTestId("Letters-input");
      const list = screen.getByTestId("Letters-list");
      await focusBeforeInteraction(refs.input.current!);
      try {
        await deliverAcceptedNativeFocus(input);
        const requested = observeFocus(refs.input.current!);
        const contact = { pointerType: "mouse", pointerId: 1, button: 0, buttons: 1 };
        await deliverPressEvent(list, "PointerDown", contact);
        if (interruption === "pointer cancellation") {
          await deliverPressEvent(list, "PointerCancel", { ...contact, buttons: 0 });
        } else {
          const another = screen.getByTestId("another-editor");
          const blur = await focusFixtureInput(another);
          await deliverAcceptedNativeFocus(another);
          await blur();
        }
        await deliverAcceptedNativeFocus(list);
        expect(requested).not.toHaveBeenCalled();
        focusRegistry.focusInput(refs.input.current!);
        await deliverAcceptedNativeFocus(input);
        await deliverPressEvent(list, "PointerDown", contact);
        await deliverAcceptedNativeFocus(list);
        expect(requested).toHaveBeenCalledTimes(1);
      } finally {
        focusRegistry.blurInput(refs.input.current!);
      }
    },
  );
  it("keeps focus on the input when the list or popup background is clicked", async () => {
    const hosts = focusRefs();
    await render(
      <PortalHost>
        <FocusPopup hosts={hosts} name="Filter countries" portal />
      </PortalHost>,
    );
    const host = hosts.input.current!;
    const user = userEvent.setup();
    await user.press(screen.getByTestId("Filter countries-input", includeHidden));
    await focusBeforeInteraction(host);
    try {
      await user.press(screen.getByTestId("Filter countries-list", includeHidden));
      expect(TextInput.State.currentlyFocusedInput() === host).toBe(true);
      await user.press(screen.getByTestId("Filter countries-popup", includeHidden));
      expect(TextInput.State.currentlyFocusedInput() === host).toBe(true);
    } finally {
      focusRegistry.blurInput(host);
    }
  });

  it("focuses the input when the pointer enters or the popup itself receives focus", async () => {
    const hosts = focusRefs();
    const outside = React.createRef<InputHost>();
    await render(
      <PortalHost>
        <TextInput ref={outside} accessibilityLabel="Outside" />
        <FocusPopup hosts={hosts} name="Filter countries" portal />
      </PortalHost>,
    );
    const popup = screen.getByTestId("Filter countries-popup", includeHidden);
    await focusBeforeInteraction(outside.current!);
    const focus = observeFocus(hosts.input.current!);
    for (const pointerType of ["touch", "pen"]) {
      await fireEvent(popup, "pointerOver", {
        target: hosts.popup.current,
        currentTarget: hosts.popup.current,
        nativeEvent: { pointerType },
      });
      expect(focus).not.toHaveBeenCalled();
    }
    await fireEvent(popup, "pointerOver", {
      target: hosts.popup.current,
      currentTarget: hosts.popup.current,
      nativeEvent: { pointerType: "mouse" },
    });
    expect(focus).toHaveBeenCalledTimes(1);

    await focusBeforeInteraction(outside.current!);
    focus.mockClear();
    await fireEvent(popup, "focus", {
      target: hosts.popup.current,
      currentTarget: hosts.popup.current,
      nativeEvent: {},
    });
    expect(focus).toHaveBeenCalledTimes(1);
  });

  async function assertNestedPointerFocus(portal: boolean) {
    const parent = focusRefs();
    const child = focusRefs();
    await render(
      <PortalHost>
        <FocusPopup name="Parent" hosts={parent} portal>
          <FocusPopup name="Child" hosts={child} portal={portal} />
        </FocusPopup>
      </PortalHost>,
    );
    await focusBeforeInteraction(parent.input.current!);
    const parentFocus = observeFocus(parent.input.current!);
    const childFocus = observeFocus(child.input.current!);
    const event = { target: child.popup.current, nativeEvent: { pointerType: "mouse" } };
    // Deliver the same bubbling pointer event to both popup handlers.
    await fireEvent(screen.getByTestId("Child-popup", includeHidden), "pointerOver", {
      ...event,
      currentTarget: child.popup.current,
    });
    await fireEvent(screen.getByTestId("Parent-popup", includeHidden), "pointerOver", {
      ...event,
      currentTarget: parent.popup.current,
    });
    expect(childFocus).toHaveBeenCalledTimes(1);
    expect(parentFocus).not.toHaveBeenCalled();
  }

  it("does not focus a parent input when the pointer enters a portalled nested popup", async () => {
    await assertNestedPointerFocus(true);
  });

  it("does not focus a parent input when the pointer enters an inline nested popup", async () => {
    await assertNestedPointerFocus(false);
  });

  type ItemHost = React.ComponentRef<typeof Menu.Item>;

  function Results({
    items,
    filter,
    autoHighlight,
    focus,
    itemRefs,
  }: {
    items: string[];
    filter?: null;
    autoHighlight?: boolean;
    focus?: () => void;
    itemRefs?: Record<string, React.Ref<ItemHost>>;
  }) {
    return (
      <PortalHost>
        <Menu.FilterProvider filter={filter} autoHighlight={autoHighlight}>
          <Menu.Root defaultOpen>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Input
                    accessibilityLabel="Filter actions"
                    ref={(input) => {
                      if (input && focus) jest.spyOn(input, "focus").mockImplementation(focus);
                    }}
                  />
                  <Menu.List>
                    {items.map((item) => (
                      <Menu.Item key={item} ref={itemRefs?.[item]} testID={item}>
                        {item}
                      </Menu.Item>
                    ))}
                  </Menu.List>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Menu.FilterProvider>
      </PortalHost>
    );
  }

  function changeQuery(input: ReturnType<typeof screen.getByLabelText>, query: string) {
    return fireEvent(input, "change", { nativeEvent: { text: query, eventCount: 1 } });
  }

  async function navigateDown(input: ReturnType<typeof screen.getByLabelText>) {
    // The native input forwards keyPress to the menu's virtual-focus handler.
    await fireEvent(input, "keyPress", {
      type: "keydown",
      key: "ArrowDown",
      nativeEvent: { key: "ArrowDown", type: "keydown" },
      preventDefault() {},
      stopPropagation() {},
    });
  }

  function expectHighlight(item?: string) {
    const input = screen.getByLabelText("Filter actions");
    if (item === undefined) {
      expect(input.props["aria-activedescendant"]).toBeUndefined();
      return;
    }
    const id = screen.getByTestId(item).props.nativeID;
    expect(id).toEqual(expect.any(String));
    expect(input).toHaveProp("aria-activedescendant", id);
  }

  function filterParts() {
    return {
      popup: screen.getByTestId("filter-popup", includeHidden),
      input: screen.getByLabelText("Filter countries", includeHidden),
      list: screen.getByTestId("filter-list", includeHidden),
    };
  }

  it("renders the expected markup and ARIA relationships", async () => {
    await render(<FilterPopup labelled />);
    const { popup, input, list } = filterParts();

    expect(popup).toHaveProp("role", "dialog");
    expect(popup).toHaveProp("accessibilityLabelledBy", ["host-trigger"]);
    expect(input.type).toBe("TextInput");
    expect(input.props.nativeID).toEqual(expect.any(String));
    expect(input).toHaveProp("inputMode", "search");
    expect(input).toHaveProp("autoComplete", "off");
    expect(input).toHaveProp("spellCheck", false);
    expect(input).toHaveProp("autoCorrect", false);
    expect(input).toHaveProp("autoCapitalize", "none");
    expect(input.props.enterKeyHint).toBeUndefined();
    expect(input.props.role).not.toBe("combobox");
    expect(input.props.accessibilityState?.expanded).toBeUndefined();
    expect(list).toHaveProp("role", "menu");
    expect(list.props.nativeID).toEqual(expect.any(String));
    expect(list).toHaveProp("focusable", false);
    expect(input).toHaveProp("aria-controls", list.props.nativeID);
    expect(input.props["aria-activedescendant"]).toBeUndefined();
  });

  it("updates relationships when id props change", async () => {
    const { rerender } = await render(
      <FilterPopup labelled popupId="first-popup" listId="first-list" />,
    );
    expect(filterParts().input).toHaveProp("aria-controls", "first-list");

    await rerender(<FilterPopup labelled popupId="second-popup" listId="second-list" />);
    const { popup, input, list } = filterParts();
    expect(popup).toHaveProp("nativeID", "second-popup");
    expect(input).toHaveProp("aria-controls", "second-list");
    expect(list).toHaveProp("nativeID", "second-list");
  });

  it("releases id overrides when their props are removed", async () => {
    const { rerender } = await render(
      <FilterPopup labelled popupId="custom-popup" listId="custom-list" />,
    );
    await rerender(<FilterPopup labelled />);
    await waitFor(() => {
      const { popup, input, list } = filterParts();
      expect(popup.props.nativeID).toEqual(expect.any(String));
      expect(popup.props.nativeID).not.toBe("");
      expect(popup.props.nativeID).not.toBe("custom-popup");
      expect(list.props.nativeID).not.toBe("custom-list");
      expect(input).toHaveProp("aria-controls", list.props.nativeID);
    });
  });

  it("keeps the live region in sync with a changing Empty message", async () => {
    function LiveFilter() {
      const [query, setQuery] = React.useState("zz");
      return (
        <FilterPopup initialValue={query} onValueChange={setQuery}>
          <Menu.Empty testID="filter-status">No matches for {query}</Menu.Empty>
          <Menu.List />
        </FilterPopup>
      );
    }
    await render(<LiveFilter />);
    const input = screen.getByLabelText("Filter countries", includeHidden);
    const status = screen.getByTestId("filter-status", includeHidden);
    expect(status).toHaveProp("role", "status");
    expect(status).toHaveProp("accessibilityLiveRegion", "polite");
    expect(status).toHaveTextContent("No matches for zz");

    await changeQuery(input, "zzq");
    await waitFor(() => expect(status).toHaveTextContent("No matches for zzq"));
  });

  describe("prop: filter with null", () => {
    it("clears a stale highlight when the item set changes", async () => {
      const focus = jest.fn();
      const { rerender } = await render(
        <Results items={["A", "B", "C"]} filter={null} focus={focus} />,
      );
      const input = screen.getByLabelText("Filter actions");
      await changeQuery(input, "q");
      await waitFor(() => expect(focus).toHaveBeenCalled());
      await fireEvent(input, "focus", { nativeEvent: {} });
      await navigateDown(input);
      await navigateDown(input);
      await navigateDown(input);
      await waitFor(() => expectHighlight("C"));

      await rerender(<Results items={["X", "Y", "Z"]} filter={null} focus={focus} />);
      await waitFor(() => expectHighlight());
    });

    it("keeps autoHighlight seeding the first item", async () => {
      const { rerender } = await render(<Results items={["A", "B"]} filter={null} autoHighlight />);
      await changeQuery(screen.getByLabelText("Filter actions"), "q");
      await waitFor(() => expectHighlight("A"));

      await rerender(<Results items={[]} filter={null} autoHighlight />);
      await waitFor(() => expectHighlight());

      await rerender(<Results items={["X", "Y"]} filter={null} autoHighlight />);
      await waitFor(() => expectHighlight("X"));
    });
  });

  it("clears a stale highlight when items change with an empty query", async () => {
    const focus = jest.fn();
    const itemRefs = { A: React.createRef<ItemHost>(), B: React.createRef<ItemHost>() };
    let items = ["A", "B"];
    const fixture = () => <Results items={items} focus={focus} itemRefs={itemRefs} />;
    const { rerender } = await render(fixture());
    const hosts = new Map([
      [itemRefs.A.current!, "A"],
      [itemRefs.B.current!, "B"],
    ]);
    // Fabric supplies the sibling order on host refs. The Jest renderer lacks native traversal.
    for (const [host, item] of hosts) {
      Object.defineProperty(host, "compareDocumentPosition", {
        configurable: true,
        value(other: ItemHost) {
          if (other === host) return 0;
          const sibling = hosts.get(other);
          if (!sibling) return 1;
          return items.indexOf(item) < items.indexOf(sibling) ? 4 : 2;
        },
      });
    }
    const input = screen.getByLabelText("Filter actions");
    await waitFor(() => expect(focus).toHaveBeenCalled());
    await fireEvent(input, "focus", { nativeEvent: {} });
    await navigateDown(input);
    await navigateDown(input);
    expectHighlight("B");

    items = ["B", "A"];
    await rerender(fixture());
    await waitFor(() => expectHighlight());
  });
});

describe("native filter key delivery", () => {
  // getFilterKeyAction.test.ts, vertical matrix: ArrowDown without a highlight.
  it("moves a Select filter with a query onto the first matching item on ArrowDown", async () => {
    await render(
      <PortalHost>
        <Select.FilterProvider defaultValue="al">
          <Select.Root defaultOpen>
            <Select.Trigger>Letters</Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Input accessibilityLabel="Filter letters" />
                  <Select.List>
                    <Select.Item value="alpha" testID="alpha">
                      Alpha
                    </Select.Item>
                    <Select.Item value="beta" testID="beta">
                      Beta
                    </Select.Item>
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>
      </PortalHost>,
    );
    const input = screen.getByLabelText("Filter letters", includeHidden);
    const alpha = screen.getByTestId("alpha", includeHidden);
    expect(input).toHaveDisplayValue("al");
    expect(input.props["aria-activedescendant"]).toBeUndefined();
    await fireEvent(input, "keyDown", {
      key: "ArrowDown",
      nativeEvent: { key: "ArrowDown" },
      preventDefault() {},
      stopPropagation() {},
    });
    expect(input).toHaveProp("aria-activedescendant", alpha.props.nativeID);
  });
});
