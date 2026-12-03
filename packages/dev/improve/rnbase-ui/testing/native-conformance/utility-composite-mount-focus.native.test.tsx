import * as React from "react";
import { CompositeItem, CompositeRoot } from "@rnbase-ui/react/internals/composite";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Pressable, Text, TextInput } from "react-native";

type InputProps = React.ComponentProps<typeof TextInput>;

function MountingInput({
  onFocus,
  autoFocus,
  ref,
  ...props
}: InputProps & { ref?: React.Ref<React.ComponentRef<typeof TextInput>> }) {
  const instance = React.useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const autoFocused = React.useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const deliverFocus = React.useRef(onFocus);
  deliverFocus.current = onFocus;

  // The renderer records host focus requests without dispatching the focus
  // event. Model that platform response on the real host before list commit.
  const attach: React.RefCallback<React.ComponentRef<typeof TextInput>> = (node) => {
    instance.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
    if (node && autoFocus && node !== autoFocused.current) {
      autoFocused.current = node;
      deliverFocus.current?.({
        target: node,
        currentTarget: node,
        nativeEvent: {},
      } as never);
    }
  };
  React.useLayoutEffect(() => {
    if (!autoFocus && instance.current) {
      instance.current.focus();
      deliverFocus.current?.({
        target: instance.current,
        currentTarget: instance.current,
        nativeEvent: {},
      } as never);
    }
  }, [autoFocus]);

  return <TextInput {...props} onFocus={onFocus} autoFocus={autoFocus} ref={attach} />;
}

function Fixture({ showSecond = true, autoFocus }: { showSecond?: boolean; autoFocus: boolean }) {
  return (
    <>
      <Pressable testID="before">
        <Text>Before</Text>
      </Pressable>
      <CompositeRoot>
        <CompositeItem tag="button" data-testid="first">
          First
        </CompositeItem>
        {showSecond && (
          <CompositeItem
            tag="input"
            render={<MountingInput autoFocus={autoFocus} testID="second" />}
          />
        )}
      </CompositeRoot>
    </>
  );
}

async function expectSecondAsEntryPoint() {
  const second = screen.getByTestId("second");
  expect(second).toHaveProp("data-composite-highlighted", "");
  expect(screen.getByTestId("first")).not.toHaveProp("data-composite-highlighted");
  await fireEvent(second, "blur", { nativeEvent: {} });
  await fireEvent(screen.getByTestId("before"), "focus", { nativeEvent: {} });
  expect(second).toHaveProp("data-composite-highlighted", "");
}

describe("Composite", () => {
  describe("tab stop", () => {
    it.each([
      { name: "in a mount effect", autoFocus: false },
      { name: "with autoFocus", autoFocus: true },
    ])("keeps the tab stop on an item focused $name", async ({ autoFocus }) => {
      await render(<Fixture autoFocus={autoFocus} />);
      await expectSecondAsEntryPoint();
    });

    it("moves the tab stop to an item that mounts later with autoFocus", async () => {
      const { rerender } = await render(<Fixture autoFocus showSecond={false} />);
      expect(screen.getByTestId("first")).toHaveProp("data-composite-highlighted", "");

      await rerender(<Fixture autoFocus />);
      expect(screen.getByTestId("second")).toHaveProp("autoFocus", true);
      await expectSecondAsEntryPoint();
    });
  });
});
