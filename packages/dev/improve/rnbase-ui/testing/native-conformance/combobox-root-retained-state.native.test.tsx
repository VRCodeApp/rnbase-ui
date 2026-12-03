import { Combobox } from "@rnbase-ui/react/combobox";
import { screen, waitFor } from "@testing-library/react-native";
import { dirname, resolve } from "node:path";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, Text } from "react-native";

const { queryNativeRole, renderFixture } = require("#fixture");
const {
  comboboxEditingRef,
  comboboxKeyboard,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");
const {
  useComboboxRootContext,
}: {
  useComboboxRootContext: () => {
    useState: <T extends "selectedIndex" | "mounted">(
      key: T,
    ) => T extends "mounted" ? boolean : number | null;
    context: {
      events: {
        on(name: "openChange", listener: () => void): void;
        off(name: "openChange", listener: () => void): void;
      };
    };
  };
} = require(
  resolve(
    dirname(require.resolve("@rnbase-ui/react/combobox")),
    "../../combobox/root/ComboboxRootContext.js",
  ),
);

const items = ["apple", "banana", "cherry"];

function SelectedIndex() {
  const store = useComboboxRootContext();
  return <Text testID="selected-index">{String(store.useState("selectedIndex"))}</Text>;
}

function expectSelectedIndex(index: number | null) {
  expect(screen.getByTestId("selected-index")).toHaveTextContent(new RegExp(`^${index}$`));
}

function Editor() {
  return <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />;
}

function PopupList({
  children,
  keepMounted = false,
}: {
  children: ReactNode | ((item: string) => ReactNode);
  keepMounted?: boolean;
}) {
  return (
    <Combobox.Portal keepMounted={keepMounted}>
      <Combobox.Positioner>
        <Combobox.Popup>
          <Combobox.List testID="retained-list">{children}</Combobox.List>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}

function renderedOption(item: string) {
  return (
    <Combobox.Item key={item} value={item}>
      {item}
    </Combobox.Item>
  );
}

function listRole(action = "queryByRole") {
  return queryNativeRole(action, "list");
}

describe("<Combobox.Root />", () => {
  describe("selection behavior", () => {
    describe("single", () => {
      it("registers selectedIndex before opening with a keepMounted portal (no items prop)", async () => {
        await renderComboboxEditing(
          renderFixture,
          <Combobox.Root defaultValue="banana">
            <Editor />
            <SelectedIndex />
            <PopupList keepMounted>{items.map(renderedOption)}</PopupList>
          </Combobox.Root>,
        );

        expect(
          screen.getByTestId("retained-list", { includeHiddenElements: true }),
        ).toBeOnTheScreen();
        expect(listRole()).toBeNull();
        await waitFor(() => expectSelectedIndex(1));
      });
    });

    describe("multiple", () => {
      it("moves the anchor when the anchor item value changes", async () => {
        function App({ replaceApple = false }: { replaceApple?: boolean }) {
          return (
            <Combobox.Root multiple defaultValue={["apple", "cherry"]}>
              <Editor />
              <SelectedIndex />
              <PopupList keepMounted>
                <Combobox.Item value={replaceApple ? "date" : "apple"}>
                  {replaceApple ? "date" : "apple"}
                </Combobox.Item>
                <Combobox.Item value="banana">banana</Combobox.Item>
                <Combobox.Item value="cherry">cherry</Combobox.Item>
              </PopupList>
            </Combobox.Root>
          );
        }
        const { setProps } = await renderComboboxEditing(renderFixture, <App />);
        await waitFor(() => expectSelectedIndex(0));

        await setProps({ replaceApple: true });

        await waitFor(() => expectSelectedIndex(2));
        expect(listRole()).toBeNull();
      });

      it("moves the anchor to the next selected item when the anchor item leaves the list", async () => {
        function App({ hideApple = false }: { hideApple?: boolean }) {
          return (
            <Combobox.Root multiple defaultValue={["apple", "cherry"]}>
              <Editor />
              <SelectedIndex />
              <PopupList keepMounted>
                {(hideApple ? items.slice(1) : items).map(renderedOption)}
              </PopupList>
            </Combobox.Root>
          );
        }
        const { setProps } = await renderComboboxEditing(renderFixture, <App />);
        await waitFor(() => expectSelectedIndex(0));

        await setProps({ hideApple: true });

        await waitFor(() => expectSelectedIndex(1));
        expect(listRole()).toBeNull();
      });

      it("resets selectedIndex when clearing all selections while open", async () => {
        function App() {
          const [value, setValue] = useState(items.slice(0, 2));
          return (
            <Combobox.Root items={items} multiple value={value} onValueChange={setValue}>
              <Editor />
              <SelectedIndex />
              <Pressable
                role="button"
                testID="clear"
                ref={comboboxEditingRef("clear", false)}
                onPress={() => setValue([])}
              >
                <Text>Clear</Text>
              </Pressable>
              <PopupList>{renderedOption}</PopupList>
            </Combobox.Root>
          );
        }
        const { user } = await renderComboboxEditing(renderFixture, <App />);
        expect(listRole()).toBeNull();
        await user.press(screen.getByTestId("input"));
        expect(await listRole("findByRole")).toBeOnTheScreen();
        expectSelectedIndex(0);

        const clear = screen.getByTestId("clear", { includeHiddenElements: true });
        await focusComboboxHost(clear);
        await user.press(clear);

        await waitFor(() => expectSelectedIndex(null));
      });

      it("re-syncs selectedIndex after an external controlled update when closing", async () => {
        function App() {
          const [value, setValue] = useState([items[0]]);
          return (
            <Combobox.Root items={items} multiple value={value} onValueChange={setValue}>
              <Editor />
              <SelectedIndex />
              <Pressable
                role="button"
                testID="set-external"
                ref={comboboxEditingRef("set-external", false)}
                onPress={() => setValue([items[2]])}
              >
                <Text>Set external</Text>
              </Pressable>
              <PopupList>{renderedOption}</PopupList>
            </Combobox.Root>
          );
        }
        const { user } = await renderComboboxEditing(renderFixture, <App />);
        await user.press(screen.getByTestId("input"));
        expect(await listRole("findByRole")).toBeOnTheScreen();
        await waitFor(() => expectSelectedIndex(0));

        const control = screen.getByTestId("set-external", { includeHiddenElements: true });
        await focusComboboxHost(control);
        await user.press(control);

        await waitFor(() => expectSelectedIndex(2));
        await waitFor(() => expect(listRole()).toBeNull());
        await user.press(screen.getByTestId("input"));
        expect(await listRole("findByRole")).toBeOnTheScreen();
        await waitFor(() => expectSelectedIndex(2));
      });

      it("clears selectedIndex when all values are removed externally while closed (no items prop)", async () => {
        function App() {
          const [value, setValue] = useState(items.slice(0, 2));
          return (
            <Combobox.Root multiple value={value} onValueChange={setValue}>
              <Editor />
              <SelectedIndex />
              <Pressable role="button" testID="external-clear" onPress={() => setValue([])}>
                <Text>Clear</Text>
              </Pressable>
              <PopupList>{items.map(renderedOption)}</PopupList>
            </Combobox.Root>
          );
        }
        const { user } = await renderComboboxEditing(renderFixture, <App />);
        await user.press(screen.getByTestId("input"));
        expect(await listRole("findByRole")).toBeOnTheScreen();
        await waitFor(() => expectSelectedIndex(0));
        await comboboxKeyboard("{Escape}");
        await waitFor(() => expect(listRole()).toBeNull());

        await user.press(screen.getByTestId("external-clear"));

        await waitFor(() => expectSelectedIndex(null));
        await user.press(screen.getByTestId("input"));
        expect(await listRole("findByRole")).toBeOnTheScreen();
        expect(screen.getByRole("option", { name: "banana" })).not.toHaveProp("data-highlighted");
      });
    });
  });

  describe("prop: defaultOpen", () => {
    it("mounts the popup on the first render", async () => {
      const mountedOnRender: boolean[] = [];
      function MountedProbe() {
        const store = useComboboxRootContext();
        mountedOnRender.push(store.useState("mounted"));
        return null;
      }
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root defaultOpen>
          <Editor />
          <MountedProbe />
          <PopupList>{renderedOption("a")}</PopupList>
        </Combobox.Root>,
      );

      expect(mountedOnRender[0]).toBe(true);
      expect(await listRole("findByRole")).toBeOnTheScreen();
    });
  });

  describe("coverage edge cases", () => {
    it("normalizes a controlled null value while closed in multiple mode", async () => {
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root multiple value={null as never} items={["apple"]}>
          <Editor />
          <SelectedIndex />
        </Combobox.Root>,
      );
      expectSelectedIndex(null);
      expect(listRole()).toBeNull();
    });

    it("does not seed an initial highlight for an unmatched inline value", async () => {
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root inline open defaultValue="missing" items={["apple"]}>
          <Editor />
          <SelectedIndex />
          <Combobox.List>{renderedOption}</Combobox.List>
        </Combobox.Root>,
      );
      expectSelectedIndex(null);
      expect(screen.getByRole("option", { name: "apple" })).not.toHaveProp("data-highlighted");
    });

    it("seeds the initial highlight for a matched inline value", async () => {
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root inline open defaultValue="apple" items={["apple"]}>
          <Editor />
          <SelectedIndex />
          <Combobox.List>{renderedOption}</Combobox.List>
        </Combobox.Root>,
      );
      expectSelectedIndex(0);
      expect(screen.getByRole("option", { name: "apple" })).toHaveProp(
        "accessibilityState",
        expect.objectContaining({ selected: true }),
      );
    });
  });

  describe("prop: onOpenChange", () => {
    it("ignores a request to open an open popup before anything is notified", async () => {
      const onOpenChange = jest.fn();
      const handleInteractionOpenChange = jest.fn();
      function InteractionOpenChangeListener() {
        const {
          context: { events },
        } = useComboboxRootContext();
        useEffect(() => {
          events.on("openChange", handleInteractionOpenChange);
          return () => events.off("openChange", handleInteractionOpenChange);
        }, [events]);
        return null;
      }
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Combobox.Root onOpenChange={onOpenChange}>
          <Editor />
          <InteractionOpenChangeListener />
          <PopupList>{["apple", "apricot"].map(renderedOption)}</PopupList>
        </Combobox.Root>,
      );
      const input = screen.getByTestId("input");
      await focusComboboxHost(input);
      await comboboxKeyboard("a");
      expect(await listRole("findByRole")).toBeOnTheScreen();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(handleInteractionOpenChange).toHaveBeenCalledTimes(1);

      await comboboxKeyboard("p");
      await user.press(input);

      expect(input).toHaveDisplayValue("ap");
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(handleInteractionOpenChange).toHaveBeenCalledTimes(1);
    });
  });
});
