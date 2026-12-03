import { Autocomplete } from "@rnbase-ui/react/autocomplete";
import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { PortalHost } from "@rnbase-ui/react/host";
import { Input } from "@rnbase-ui/react/input";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

const { queryNativeRole, renderFixture } = require("#fixture");
const { collectionKeyEvent } = require("#collection-fixture");
const { nativeBubble, nativeOutsidePress, nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  comboboxKeyboard,
  expectComboboxHostFocus,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

function input() {
  return screen.getByTestId("input");
}

function trigger() {
  return screen.getByTestId("trigger", { includeHiddenElements: true });
}

function Popup({
  editor,
  options,
  onBlur,
}: {
  editor?: ReactNode;
  options: (string | { value: string; label: string })[];
  onBlur?: Combobox.Popup.Props["onBlur"];
}) {
  return (
    <Combobox.Portal>
      <Combobox.Positioner testID="positioner">
        <Combobox.Popup testID="popup" ref={comboboxEditingRef("popup", false)} onBlur={onBlur}>
          {editor}
          <Combobox.List>
            {options.map((option) => {
              const value = typeof option === "string" ? option : option.value;
              return (
                <Combobox.Item key={value} value={value}>
                  {typeof option === "string" ? option : option.label}
                </Combobox.Item>
              );
            })}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}

function FixtureTrigger({ onBlur }: { onBlur?: Combobox.Trigger.Props["onBlur"] }) {
  return (
    <Combobox.Trigger testID="trigger" ref={comboboxEditingRef("trigger", false)} onBlur={onBlur}>
      <Combobox.Value>{(value) => <Text>{value}</Text>}</Combobox.Value>
    </Combobox.Trigger>
  );
}

function Submit() {
  return (
    <Button testID="submit" ref={comboboxEditingRef("submit", false)} type="submit">
      Submit
    </Button>
  );
}

function fieldAwareEditor() {
  return (
    <Combobox.Input ref={comboboxEditingRef("input", true)} render={<Input testID="input" />} />
  );
}

async function renderTriggerField(cancelFocusOut = false) {
  const validate = jest.fn(() => "error");
  const onTriggerBlur = jest.fn();
  const onPopupBlur = jest.fn();
  const onOpenChange = jest.fn<
    void,
    Parameters<NonNullable<Combobox.Root.Props<string>["onOpenChange"]>>
  >((open, details) => {
    if (!open && cancelFocusOut) details.cancel();
  });
  await renderComboboxEditing(
    renderFixture,
    <>
      <Field.Root validationMode="onBlur" validate={validate}>
        <Combobox.Root onOpenChange={onOpenChange}>
          <FixtureTrigger onBlur={onTriggerBlur} />
          <Popup options={[{ value: "1", label: "Option 1" }]} onBlur={onPopupBlur} />
        </Combobox.Root>
      </Field.Root>
      <Button testID="outside" ref={comboboxEditingRef("outside", false)}>
        Outside
      </Button>
    </>,
  );
  await focusComboboxHost(trigger());
  await fireEvent.press(trigger());
  const popup = await screen.findByTestId("popup");
  expect(popup).toHaveProp("role", "dialog");
  // Supply Fabric contains() using the renderer's current committed host tree.
  const positioner = screen.getByTestId("positioner");
  Object.defineProperty(nativePublicHost(positioner), "contains", {
    configurable: true,
    value(target: unknown) {
      const related = screen.container
        .queryAll(() => true)
        .find((candidate) => nativePublicHost(candidate) === target);
      for (let node = related; node; node = node.parent ?? undefined) {
        if (node === positioner) return true;
      }
      return false;
    },
  });
  expect(onTriggerBlur).not.toHaveBeenCalled();
  await focusComboboxHost(popup);
  expectComboboxHostFocus(popup, true);
  expect(
    onTriggerBlur.mock.lastCall?.[0].nativeEvent.relatedTarget === nativePublicHost(popup),
  ).toBe(true);
  return { validate, onOpenChange, onPopupBlur };
}

describe("<Combobox.Root />", () => {
  describe("Form", () => {
    it("focuses trigger and surfaces errors when input is inside popup", async () => {
      const onFormSubmit = jest.fn();
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root name="combobox">
            <Combobox.Root required>
              <FixtureTrigger />
              <Popup editor={fieldAwareEditor()} options={["a", "b"]} />
            </Combobox.Root>
            <Field.Error match="valueMissing" testID="error">
              required
            </Field.Error>
          </Field.Root>
          <Submit />
        </Form>,
      );
      expect(screen.queryByTestId("error")).toBeNull();

      await user.press(screen.getByRole("button", { name: "Submit" }));

      expect(onFormSubmit).not.toHaveBeenCalled();
      await waitFor(() => expectComboboxHostFocus(trigger(), true));
      expect(trigger()).toHaveProp("data-invalid", "");
      expect(screen.getByTestId("error")).toHaveTextContent("required");

      await user.press(trigger());
      expect(await screen.findByTestId("input")).not.toHaveProp("data-invalid");
    });

    async function submitFieldAwareInput(inside: boolean) {
      const onFormSubmit = jest.fn();
      const options = ["France", "Germany"];
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root name="country">
            <Combobox.Root items={options} required>
              {inside ? <FixtureTrigger /> : fieldAwareEditor()}
              <Popup editor={inside ? fieldAwareEditor() : undefined} options={options} />
            </Combobox.Root>
          </Field.Root>
          <Submit />
        </Form>,
      );
      if (inside) {
        await user.press(trigger());
        expect(await screen.findByTestId("input")).not.toHaveProp("name");
      } else {
        expect(input().type).toBe("TextInput");
        await user.press(input());
      }
      await user.press(await screen.findByRole("option", { name: "France" }));
      if (inside) {
        await waitFor(() => expect(screen.queryByTestId("input")).toBeNull());
        expect(trigger()).toHaveTextContent("France");
      } else {
        expect(input()).toHaveDisplayValue("France");
      }
      await user.press(screen.getByRole("button", { name: "Submit" }));
      expect(onFormSubmit).toHaveBeenCalledTimes(1);
      expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ country: "France" });
    }

    it("submits when input renders a field-aware input", () => submitFieldAwareInput(false));

    it("submits when input inside popup renders a field-aware input", () =>
      submitFieldAwareInput(true));
  });

  describe("Field", () => {
    it("does not mark as touched when focus moves into the popup", async () => {
      const { validate, onOpenChange } = await renderTriggerField();

      expect(validate).not.toHaveBeenCalled();
      expect(trigger()).toHaveProp("data-focused", "");
      expect(trigger()).not.toHaveProp("data-touched");
      expect(trigger()).not.toHaveProp("aria-invalid");
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    });

    it("validates when the popup is blurred", async () => {
      const { validate, onOpenChange, onPopupBlur } = await renderTriggerField();
      expect(validate).not.toHaveBeenCalled();
      const outside = screen.getByTestId("outside", { includeHiddenElements: true });

      await focusComboboxHost(outside);

      await waitFor(() => expect(validate).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(trigger()).toHaveProp("data-touched", ""));
      expect(trigger()).not.toHaveProp("data-focused");
      expect(trigger()).toHaveProp("aria-invalid", true);
      expectComboboxHostFocus(outside, true);
      expect(onPopupBlur).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledTimes(2);
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "focus-out" }),
      );
      expect(
        onOpenChange.mock.lastCall?.[1].event === onPopupBlur.mock.lastCall?.[0].nativeEvent,
      ).toBe(true);
    });

    it("prop: validationMode=onSubmit", async () => {
      const validate = jest.fn((value) => (value === "a" ? "error" : null));
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Form>
          <Field.Root validate={validate}>
            <Combobox.Root required>
              <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
              <Combobox.Clear testID="clear" keepMounted />
              <Popup options={["a", "b"]} />
            </Combobox.Root>
          </Field.Root>
          <Submit />
        </Form>,
      );
      expect(input()).not.toHaveProp("aria-invalid");
      expect(validate).not.toHaveBeenCalled();

      await user.press(screen.getByRole("button", { name: "Submit" }));
      await waitFor(() => expect(input()).toHaveProp("aria-invalid", true));
      await user.press(input());
      await comboboxKeyboard("{ArrowDown}{ArrowDown}{Enter}");

      expect(input()).toHaveDisplayValue("b");
      expect(input()).not.toHaveProp("aria-invalid");
      await user.press(screen.getByTestId("clear"));
      expectComboboxHostFocus(input(), true);
      const tab = await comboboxKeyDown(input(), { key: "Tab" });
      expect(tab.defaultPrevented).toBe(false);
      await focusComboboxHost(screen.getByTestId("submit"));

      expect(input()).toHaveProp("aria-invalid", true);
    });
  });

  describe("coverage edge cases", () => {
    it("does not request form submission when requestSubmit is unavailable", async () => {
      const onFormSubmit = jest.fn();
      const onInputValueChange = jest.fn();
      const onItemClick = jest.fn();
      function Fixture({ connect }: { connect: boolean }) {
        return (
          <>
            <Form id="fruit-form" onFormSubmit={onFormSubmit} />
            <View testID="raw-form" role="form" accessibilityLabel="search">
              <Autocomplete.Root
                key={String(connect)}
                name="fruit"
                form={connect ? "fruit-form" : undefined}
                defaultOpen
                submitOnItemClick
                onValueChange={onInputValueChange}
              >
                <Autocomplete.Input />
                <Autocomplete.Portal>
                  <Autocomplete.Positioner>
                    <Autocomplete.Popup>
                      <Autocomplete.List>
                        <Autocomplete.Item value="apple" onClick={onItemClick}>
                          apple
                        </Autocomplete.Item>
                      </Autocomplete.List>
                    </Autocomplete.Popup>
                  </Autocomplete.Positioner>
                </Autocomplete.Portal>
              </Autocomplete.Root>
            </View>
          </>
        );
      }
      const { setProps } = await renderFixture(<Fixture connect={false} />);
      const unregistered = screen.getByTestId("raw-form");
      expect(unregistered).toHaveProp("role", "form");
      expect(unregistered).toHaveProp("accessibilityLabel", "search");
      expect(nativePublicHost(unregistered).requestSubmit).toBeUndefined();

      async function chooseApple() {
        const option = screen.getByRole("option", { name: "apple" });
        const event = collectionKeyEvent({ target: nativePublicHost(option) });
        event.type = event.nativeEvent.type = "press";
        await fireEvent(option, "press", event);
        expect(screen.getByRole("combobox")).toHaveDisplayValue("apple");
        expect(onItemClick.mock.lastCall?.[0].nativeEvent === event.nativeEvent).toBe(true);
        const [value, details] =
          onInputValueChange.mock.calls.find(
            ([, change]) => change.reason === "item-press" && change.event === event.nativeEvent,
          ) ?? [];
        expect(value).toBe("apple");
        expect(details?.event === event.nativeEvent).toBe(true);
      }

      await chooseApple();
      expect(onFormSubmit).not.toHaveBeenCalled();

      await setProps({ connect: true });
      await chooseApple();
      expect(onFormSubmit).toHaveBeenCalledTimes(1);
      expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ fruit: "apple" });
    });

    it("validates the autocomplete input when focus leaves its popup", async () => {
      const validate = jest.fn();
      const onOpenChange = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <PortalHost>
          <Field.Root validationMode="onBlur" validate={validate}>
            <Autocomplete.Root defaultOpen defaultValue="query" onOpenChange={onOpenChange}>
              <Autocomplete.Trigger>Open</Autocomplete.Trigger>
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup testID="popup">
                    <Autocomplete.Input testID="input" ref={comboboxEditingRef("input", true)} />
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
          <Button testID="outside">Outside</Button>
        </PortalHost>,
      );
      expect(input()).toHaveDisplayValue("query");
      expect(validate).not.toHaveBeenCalled();
      await nativeOutsidePress(screen.getByTestId("outside", { includeHiddenElements: true }));
      await waitFor(() => expect(validate).toHaveBeenCalledWith("query", expect.anything()));
      expect(validate).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "outside-press" }),
      );
      expect(queryNativeRole("queryByRole", "dialog")).toBeNull();
    });
  });
});

it("waits for native popup focus movement when blur omits the related target", async () => {
  const { validate, onOpenChange } = await renderTriggerField();
  const popup = screen.getByTestId("popup");
  const host = nativePublicHost(popup);
  function blur() {
    const event = collectionKeyEvent({ target: host, currentTarget: host });
    event.type = event.nativeEvent.type = "blur";
    return event;
  }
  jest.useFakeTimers();
  try {
    const unattributedBlur = collectionKeyEvent({});
    unattributedBlur.type = unattributedBlur.nativeEvent.type = "blur";
    await fireEvent(popup, "blur", unattributedBlur);
    await act(() => jest.advanceTimersByTime(34));
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
    expect(validate).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledTimes(1);

    await fireEvent(popup, "blur", blur());
    await nativeBubble(screen.getByRole("option", { name: "Option 1" }), "onFocus", {
      nativeEvent: {},
    });
    await act(() => jest.advanceTimersByTime(34));
    expect(validate).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(trigger()).not.toHaveProp("data-touched");

    const exit = blur();
    await fireEvent(popup, "blur", exit);
    await act(() => jest.advanceTimersByTime(34));
    expect(validate).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange.mock.lastCall?.[1].reason).toBe("focus-out");
    expect(onOpenChange.mock.lastCall?.[1].event === exit.nativeEvent).toBe(true);
  } finally {
    jest.useRealTimers();
  }
});

it("keeps the Field untouched when the popup focus-out close is canceled", async () => {
  const { validate, onOpenChange, onPopupBlur } = await renderTriggerField(true);
  await focusComboboxHost(screen.getByTestId("outside", { includeHiddenElements: true }));
  expect(screen.getByTestId("popup")).toBeOnTheScreen();
  expect(validate).not.toHaveBeenCalled();
  expect(onOpenChange).toHaveBeenCalledTimes(2);
  expect(onOpenChange.mock.lastCall?.[1]).toMatchObject({ reason: "focus-out", isCanceled: true });
  expect(onOpenChange.mock.lastCall?.[1].event === onPopupBlur.mock.lastCall?.[0].nativeEvent).toBe(
    true,
  );
  expect(trigger()).not.toHaveProp("data-touched");
});

it("keeps the popup open when its focus moves to the registered editor", async () => {
  const onOpenChange = jest.fn();
  const onPopupBlur = jest.fn();
  const { user } = await renderComboboxEditing(
    renderFixture,
    <Combobox.Root onOpenChange={onOpenChange}>
      <FixtureTrigger />
      <Popup
        options={["Apple", "Banana"]}
        editor={<Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />}
        onBlur={onPopupBlur}
      />
    </Combobox.Root>,
  );
  await user.press(trigger());
  const popup = await screen.findByTestId("popup");
  await focusComboboxHost(popup);
  expectComboboxHostFocus(popup, true);

  const editor = input();
  await user.type(editor, "ap", { skipBlur: true });

  expect(onPopupBlur).toHaveBeenCalledTimes(1);
  expect(onPopupBlur.mock.lastCall?.[0].target === nativePublicHost(popup)).toBe(true);
  expect(
    onPopupBlur.mock.lastCall?.[0].nativeEvent.relatedTarget === nativePublicHost(editor),
  ).toBe(true);
  expectComboboxHostFocus(editor, true);
  expect(editor).toHaveDisplayValue("ap");
  expect(screen.getByRole("option", { name: "Apple" })).toBeOnTheScreen();
  expect(onOpenChange).toHaveBeenCalledTimes(1);
  expect(onOpenChange).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({ reason: "trigger-press" }),
  );
});
