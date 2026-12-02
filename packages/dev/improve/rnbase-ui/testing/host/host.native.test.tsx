import * as React from "react";
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
} from "react-native";
import { expect, jest, test } from "@jest/globals";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { adaptHostRender, host } from "@-/dev.improve.rnbase-ui.host/_native";

const Button = host("button");
const Checkbox = host("span");
const Input = host("input");
const NativeImage = host("img");
const ScrollArea = host("rn-scroll-view");

test("joins adjacent JSX text and preserves keyed styled children and fragment boundaries", async () => {
  const onPress = jest.fn();
  const styledRef = React.createRef<React.ComponentRef<typeof Text>>();

  function Count({ count }: { count: number }) {
    return (
      <Button onClick={onPress}>
        Inbox ({count})
        <Text key="styled" ref={styledRef} testID="styled" style={{ fontWeight: "bold" }}>
          Priority
        </Text>
        <React.Fragment key="fragment">Unread ({count})</React.Fragment>
        End
      </Button>
    );
  }

  const { rerender } = await render(<Count count={0} />);
  const styled = styledRef.current;
  expect(styled).not.toBeNull();
  expect(screen.getByText("Inbox (0)")).toBeVisible();
  expect(screen.getByText("Unread (0)")).toBeVisible();
  expect(screen.getByText("End")).toBeVisible();
  expect(screen.getByRole("button", { name: "Inbox (0) Priority Unread (0) End" })).toBeVisible();

  await rerender(<Count count={2} />);
  expect(screen.queryByText("Inbox (0)")).toBeNull();
  expect(screen.getByText("Inbox (2)")).toBeVisible();
  expect(screen.getByText("Unread (2)")).toBeVisible();
  expect(styledRef.current === styled).toBe(true);
  expect(screen.getByTestId("styled")).toHaveStyle({ fontWeight: "bold" });
  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "Inbox (2) Priority Unread (2) End" }));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test("keeps Android input editability and accessibility state in agreement across updates", async () => {
  const platform = jest.replaceProperty(Platform, "OS", "android");
  try {
    const inputRef = React.createRef<React.ComponentRef<typeof TextInput>>();
    const { rerender } = await render(
      <Input
        ref={inputRef}
        testID="input"
        readOnly
        accessibilityState={{ disabled: false, busy: true }}
      />,
    );
    const original = inputRef.current;
    expect(original).not.toBeNull();

    function expectNativeInput(editable: boolean, disabled: boolean) {
      const input = screen.getByTestId("input");
      expect(input).toHaveProp("editable", editable);
      expect(input.props.accessibilityState).toMatchObject({ disabled, busy: true });
      expect(inputRef.current === original).toBe(true);
    }

    expectNativeInput(false, true);
    await rerender(
      <Input
        ref={inputRef}
        testID="input"
        editable={false}
        readOnly={false}
        accessibilityState={{ disabled: false, busy: true }}
      />,
    );
    expectNativeInput(false, true);
    await rerender(
      <Input
        ref={inputRef}
        testID="input"
        editable
        disabled
        aria-disabled={false}
        accessibilityState={{ disabled: false, busy: true }}
      />,
    );
    expectNativeInput(false, true);
    await rerender(
      <Input
        ref={inputRef}
        testID="input"
        editable
        aria-disabled={false}
        accessibilityState={{ disabled: true, busy: true }}
      />,
    );
    expectNativeInput(true, false);
  } finally {
    platform.restore();
  }
});

test("keeps an aria-disabled control focusable without dispatching activation", async () => {
  const onPress = jest.fn();
  const onClick = jest.fn();
  const onPressIn = jest.fn();
  await render(
    <Button
      aria-disabled="true"
      tabIndex={0}
      onPress={onPress}
      onClick={onClick}
      onPressIn={onPressIn}
    >
      Save
    </Button>,
  );

  const button = screen.getByRole("button", { name: "Save", disabled: true });
  expect(button.props.focusable).toBe(true);
  await userEvent.setup().press(button);
  expect(onPress).not.toHaveBeenCalled();
  expect(onClick).not.toHaveBeenCalled();
  expect(onPressIn).not.toHaveBeenCalled();
});

test("renders controls on native Pressable with native accessibility and refs", async () => {
  expect(host("button")).toBe(Button);
  expect(host("span")).not.toBe(Button);
  const ref = React.createRef<React.ComponentRef<typeof View>>();
  const onPress = jest.fn();
  const onClick = jest.fn();
  const onLayout = jest.fn();

  await render(
    <Checkbox
      ref={ref}
      testID="option"
      id="settings-notifications"
      role="checkbox"
      aria-checked="mixed"
      aria-labelledby="label-a label-b"
      aria-label="Notifications"
      aria-valuemin={0}
      aria-valuemax={10}
      aria-valuenow={5}
      onPress={onPress}
      onClick={onClick}
      onLayout={onLayout}
    >
      <View testID="icon" />
      <>Optional</>
    </Checkbox>,
  );

  const control = screen.getByRole("checkbox", { name: "Notifications", checked: "mixed" });
  expect(control.props.nativeID).toBe("settings-notifications");
  expect(control.props.accessibilityLabelledBy).toEqual(["label-a", "label-b"]);
  expect(control.props.accessibilityValue).toMatchObject({ min: 0, max: 10, now: 5 });
  expect(ref.current).toBeTruthy();
  expect(screen.getByText("Optional")).toBeTruthy();
  expect(screen.getByTestId("icon")).toBeTruthy();
  await userEvent.setup().press(control);
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(onClick.mock.calls[0][0]).toBe(onPress.mock.calls[0][0]);
  await fireEvent(control, "layout", { nativeEvent: { layout: { width: 40 } } });
  expect(onLayout).toHaveBeenCalledTimes(1);
});

test("keeps direct RN render elements interactive and preserves callback cancellation", async () => {
  const click = jest.fn();
  const press = jest.fn((event: GestureResponderEvent) => event.preventDefault());
  const viewRef = React.createRef<React.ComponentRef<typeof View>>();
  const inputRef = React.createRef<React.ComponentRef<typeof TextInput>>();
  const changeText = jest.fn();

  await render(
    <>
      {adaptHostRender(
        React.cloneElement(<Pressable onPress={press} testID="pressable" />, {
          onClick: click,
        } as object),
      )}
      {adaptHostRender(
        React.cloneElement(<View ref={viewRef} testID="view" role="button" />, {
          onClick: click,
        } as object),
      )}
      {adaptHostRender(
        <TextInput ref={inputRef} testID="render-input" onChangeText={changeText} />,
      )}
    </>,
  );

  const user = userEvent.setup();
  await fireEvent.press(screen.getByTestId("pressable"), {
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  });
  expect(press).toHaveBeenCalledTimes(1);
  expect(click).toHaveBeenCalledTimes(0);

  await user.press(screen.getByTestId("view"));
  expect(click).toHaveBeenCalledTimes(1);
  expect(viewRef.current).toBeTruthy();
  expect(typeof inputRef.current?.focus).toBe("function");
  await fireEvent.changeText(screen.getByTestId("render-input"), "Ada");
  expect(changeText).toHaveBeenCalledWith("Ada");
});

test("preserves native TextInput, Image, and ScrollView behavior", async () => {
  const onChange = jest.fn();
  const onChangeText = jest.fn();
  const onSubmitEditing = jest.fn();
  const onScroll = jest.fn();
  const inputRef = React.createRef<React.ComponentRef<typeof TextInput>>();
  const scrollRef = React.createRef<React.ComponentRef<typeof ScrollView>>();
  const imageRef = React.createRef<React.ComponentRef<typeof Image>>();
  await render(
    <>
      <Input
        ref={inputRef}
        testID="input"
        type="password"
        defaultValue="one"
        onChange={onChange}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmitEditing}
      />
      <Input testID="hidden" type="hidden" />
      <NativeImage
        ref={imageRef}
        testID="image"
        src="https://example.test/profile.png"
        alt="Portrait"
      />
      <ScrollArea ref={scrollRef} testID="scroll" onScroll={onScroll} horizontal>
        Scrollable
      </ScrollArea>
    </>,
  );

  const input = screen.getByTestId("input");
  expect(input.props.secureTextEntry).toBe(true);
  expect(typeof inputRef.current?.focus).toBe("function");
  const change = { nativeEvent: { text: "two", eventCount: 1 } };
  await fireEvent(input, "change", change);
  expect(onChange).toHaveBeenCalledWith(change);
  await fireEvent.changeText(input, "two");
  expect(onChangeText).toHaveBeenCalledWith("two");
  await fireEvent(input, "submitEditing", change);
  expect(onSubmitEditing).toHaveBeenCalledWith(change);
  expect(screen.queryByTestId("hidden")).toBeNull();

  const image = screen.getByRole("image", { name: "Portrait" });
  expect(image.props.source).toEqual({ uri: "https://example.test/profile.png" });
  expect(imageRef.current).toBeTruthy();
  expect(typeof scrollRef.current?.scrollTo).toBe("function");
  const scroll = { nativeEvent: { contentOffset: { x: 10, y: 0 } } };
  await fireEvent.scroll(screen.getByTestId("scroll"), scroll);
  expect(onScroll).toHaveBeenCalledWith(
    expect.objectContaining({
      nativeEvent: expect.objectContaining(scroll.nativeEvent),
    }),
  );
});
