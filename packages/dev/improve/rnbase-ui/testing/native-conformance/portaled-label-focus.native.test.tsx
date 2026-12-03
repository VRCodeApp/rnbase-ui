import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Field } from "@rnbase-ui/react/field";
import { PortalHost } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";
import { Select } from "@rnbase-ui/react/select";
import { render, userEvent, within } from "@testing-library/react-native";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

const { nativePublicHost } = require("#overlay-fixture");

type Rendered = Awaited<ReturnType<typeof render>>;
type Host = ReturnType<Rendered["getByTestId"]>;
type Destination = React.RefObject<React.ComponentRef<typeof PortalHost> | null>;

function observeFocus() {
  const focus = jest.fn();
  const ref = (node: object | null) => {
    if (node) Object.defineProperty(node, "focus", { configurable: true, value: focus });
  };
  return { focus, ref };
}

function expectFocusOn(target: Host, observer: ReturnType<typeof observeFocus>) {
  expect(observer.focus).toHaveBeenCalledTimes(1);
  expect(observer.focus.mock.contexts[0]).toBe(nativePublicHost(target));
}

function expectClosed(trigger: Host, onOpenChange: jest.Mock) {
  expect(trigger).toHaveProp("accessibilityState", expect.objectContaining({ expanded: false }));
  expect(onOpenChange).not.toHaveBeenCalled();
}

function ComboboxOptions() {
  return (
    <Combobox.Portal>
      <Combobox.Positioner>
        <Combobox.Popup testID="choice-popup">
          <Combobox.Input aria-label="Search countries" />
          <Combobox.List>
            <Combobox.Item value="fr">France</Combobox.Item>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}

function SelectOptions() {
  return (
    <Select.Portal>
      <Select.Positioner>
        <Select.Popup testID="choice-popup">
          <Select.List>
            <Select.Item value="fr">
              <Select.ItemText>France</Select.ItemText>
            </Select.Item>
          </Select.List>
        </Select.Popup>
      </Select.Positioner>
    </Select.Portal>
  );
}

function MountedDestination({
  container,
  children,
}: {
  container: Destination;
  children: React.ReactNode;
}) {
  return (
    <Popover.Root open modal={false}>
      <Popover.Portal container={container}>{children}</Popover.Portal>
    </Popover.Root>
  );
}

function ComboboxDestination({
  container,
  testID,
  children,
}: {
  container: Destination;
  testID: string;
  children: React.ReactNode;
}) {
  return (
    <Combobox.Portal
      container={container}
      keepMounted
      testID={testID}
      // This surface carries the label or trigger. The options have their own closed portal.
      render={(props) => (
        <View {...props} pointerEvents="box-none" style={StyleSheet.absoluteFill} />
      )}
    >
      {children}
    </Combobox.Portal>
  );
}

async function checkPortalToTrigger(portaledTrigger: boolean) {
  const outer = React.createRef<React.ComponentRef<typeof PortalHost>>();
  const inner = React.createRef<React.ComponentRef<typeof PortalHost>>();
  const initial = observeFocus();
  const replacement = observeFocus();
  const unrelated = observeFocus();
  const onOpenChange = jest.fn();

  function tree(target: "initial" | "replacement" | "absent") {
    const trigger =
      target === "absent" ? null : (
        <Combobox.Trigger
          key={target}
          id="country"
          render={<Pressable />}
          ref={target === "initial" ? initial.ref : replacement.ref}
          testID="trigger"
        >
          Choose a country
        </Combobox.Trigger>
      );
    return (
      <PortalHost ref={outer} testID="outer">
        <PortalHost ref={inner} testID="inner" />
        <Combobox.Root modal={false} onOpenChange={onOpenChange}>
          {portaledTrigger ? (
            <ComboboxDestination container={outer} testID="trigger-surface">
              {trigger}
            </ComboboxDestination>
          ) : (
            <View testID="trigger-surface">{trigger}</View>
          )}
          <ComboboxDestination container={inner} testID="label-surface">
            <Combobox.Label render={<Pressable />} testID="label">
              Country
            </Combobox.Label>
          </ComboboxDestination>
          <ComboboxOptions />
        </Combobox.Root>
        <MountedDestination container={inner}>
          <TextInput id="country" testID="unrelated" ref={unrelated.ref} />
        </MountedDestination>
      </PortalHost>
    );
  }

  const result = await render(tree("initial"));
  const outerHost = within(result.getByTestId("outer"));
  const innerHost = within(result.getByTestId("inner"));
  expect(innerHost.getByTestId("unrelated")).toHaveProp("id", "country");
  const label = within(innerHost.getByTestId("label-surface")).getByTestId("label");
  const triggerSurface = outerHost.getByTestId("trigger-surface");
  expect(triggerSurface.props.role).toBe(portaledTrigger ? "presentation" : undefined);
  const trigger = within(triggerSurface).getByRole("combobox", { name: "Country" });
  const initialHost = nativePublicHost(trigger);
  expect(innerHost.queryByTestId("trigger")).toBeNull();
  expect(trigger).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
  const user = userEvent.setup();
  await user.press(label);
  expectFocusOn(trigger, initial);
  expectClosed(trigger, onOpenChange);

  await result.rerender(tree("absent"));
  expect(result.queryByTestId("trigger")).toBeNull();
  await user.press(label);
  expect(initial.focus).toHaveBeenCalledTimes(1);
  expect(replacement.focus).not.toHaveBeenCalled();

  await result.rerender(tree("replacement"));
  const next = outerHost.getByRole("combobox", { name: "Country" });
  expect(nativePublicHost(next)).not.toBe(initialHost);
  await user.press(label);
  expectFocusOn(next, replacement);
  expectClosed(next, onOpenChange);
  expect(initial.focus).toHaveBeenCalledTimes(1);
  expect(unrelated.focus).not.toHaveBeenCalled();
  expect(result.queryByTestId("choice-popup")).toBeNull();
}

describe("native useLabel", () => {
  describe.each(["Select.Label", "Combobox.Label", "Field.Label"] as const)("%s", (labelType) => {
    it.each([false, true])(
      "focuses the host in the mounted destination without opening (outer matching ID: %s)",
      async (outerMatchingId) => {
        const destination = React.createRef<React.ComponentRef<typeof PortalHost>>();
        const target = observeFocus();
        const unrelated = observeFocus();
        const onOpenChange = jest.fn();
        const result = await render(
          <PortalHost>
            {outerMatchingId && <TextInput id="country" ref={unrelated.ref} testID="unrelated" />}
            <PortalHost ref={destination} testID="destination" />
            <MountedDestination container={destination}>
              <Field.Root name="country">
                {labelType === "Field.Label" && (
                  <Field.Label nativeLabel={false} render={<Pressable />} testID="label">
                    Country
                  </Field.Label>
                )}
                {labelType === "Combobox.Label" ? (
                  <Combobox.Root onOpenChange={onOpenChange}>
                    <Combobox.Label render={<Pressable />} testID="label">
                      Country
                    </Combobox.Label>
                    <Combobox.Trigger id="country" render={<Pressable />} ref={target.ref}>
                      Choose a country
                    </Combobox.Trigger>
                    <ComboboxOptions />
                  </Combobox.Root>
                ) : (
                  <Select.Root onOpenChange={onOpenChange}>
                    {labelType === "Select.Label" && (
                      <Select.Label render={<Pressable />} testID="label">
                        Country
                      </Select.Label>
                    )}
                    <Select.Trigger id="country" render={<Pressable />} ref={target.ref}>
                      Choose a country
                    </Select.Trigger>
                    <SelectOptions />
                  </Select.Root>
                )}
              </Field.Root>
            </MountedDestination>
          </PortalHost>,
        );
        const mounted = within(result.getByTestId("destination"));
        const label = mounted.getByTestId("label");
        const trigger = mounted.getByRole("combobox", { name: "Country" });
        expect(trigger).toHaveProp("nativeID", "country");
        expect(trigger).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
        expect(mounted.queryByTestId("unrelated")).toBeNull();
        if (outerMatchingId) {
          expect(result.getByTestId("unrelated")).toHaveProp("id", "country");
        } else {
          expect(result.queryByTestId("unrelated")).toBeNull();
        }
        await userEvent.setup().press(label);
        expectFocusOn(trigger, target);
        expect(unrelated.focus).not.toHaveBeenCalled();
        expectClosed(trigger, onOpenChange);
        expect(result.queryByTestId("choice-popup")).toBeNull();
      },
    );
  });

  it("focuses the stock text editor from its default Field.Label in a mounted destination", async () => {
    const destination = React.createRef<React.ComponentRef<typeof PortalHost>>();
    const target = observeFocus();
    const result = await render(
      <PortalHost>
        <PortalHost ref={destination} testID="destination" />
        <MountedDestination container={destination}>
          <Field.Root>
            <Field.Label testID="label">Name</Field.Label>
            <Field.Control ref={target.ref} render={<TextInput />} testID="control" />
          </Field.Root>
        </MountedDestination>
      </PortalHost>,
    );
    const mounted = within(result.getByTestId("destination"));
    const label = mounted.getByTestId("label");
    const control = mounted.getByTestId("control");
    expect(control).toHaveAccessibleName("Name");
    expect(control).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
    await userEvent.setup().press(label);
    expectFocusOn(control, target);
  });

  it("focuses the inline Combobox trigger from a mounted portal without opening", () =>
    checkPortalToTrigger(false));

  it("focuses the Combobox trigger in the outer destination from the nested portal without opening", () =>
    checkPortalToTrigger(true));

  it("focuses only the current Select trigger in an independent native render root", async () => {
    const other = observeFocus();
    const unrelated = await render(<TextInput id="country" ref={other.ref} />);
    const first = observeFocus();
    const next = observeFocus();
    const onOpenChange = jest.fn();
    function tree(target: "first" | "next" | "absent") {
      return (
        <Field.Root>
          <Field.Label nativeLabel={false} render={<Pressable />} testID="label">
            Country
          </Field.Label>
          <Select.Root onOpenChange={onOpenChange}>
            {target !== "absent" && (
              <Select.Trigger
                key={target}
                id="country"
                ref={target === "first" ? first.ref : next.ref}
                render={<Pressable />}
              >
                Choose a country
              </Select.Trigger>
            )}
            <SelectOptions />
          </Select.Root>
        </Field.Root>
      );
    }
    const independent = await render(tree("first"));
    expect(independent.container).not.toBe(unrelated.container);
    const user = userEvent.setup();
    const pressLabel = () => user.press(independent.getByTestId("label"));
    const firstControl = independent.getByRole("combobox", { name: "Country" });
    const firstHost = nativePublicHost(firstControl);
    await pressLabel();
    expectFocusOn(firstControl, first);
    expectClosed(firstControl, onOpenChange);

    await independent.rerender(tree("absent"));
    expect(independent.queryByRole("combobox")).toBeNull();
    await pressLabel();
    expect(first.focus).toHaveBeenCalledTimes(1);

    await independent.rerender(tree("next"));
    const nextControl = independent.getByRole("combobox", { name: "Country" });
    expect(nativePublicHost(nextControl)).not.toBe(firstHost);
    await pressLabel();
    expectFocusOn(nextControl, next);
    expectClosed(nextControl, onOpenChange);
    expect(first.focus).toHaveBeenCalledTimes(1);
    expect(other.focus).not.toHaveBeenCalled();
    expect(independent.queryByTestId("choice-popup")).toBeNull();
  });

  it("dispatches a nested button press only to the button", async () => {
    const target = observeFocus();
    const onLabelPress = jest.fn();
    const onAction = jest.fn();
    const result = await render(
      <Field.Root>
        <Field.Label
          nativeLabel={false}
          render={<Pressable onPress={onLabelPress} />}
          testID="label"
        >
          <Text>Label</Text>
          <Button onPress={onAction} render={<Pressable />}>
            <Text testID="action-content">Action</Text>
          </Button>
        </Field.Label>
        <Field.Control id="control" ref={target.ref} render={<TextInput />} testID="control" />
      </Field.Root>,
    );
    const label = within(result.getByTestId("label"));
    const action = within(label.getByRole("button", { name: "Action" }));
    const user = userEvent.setup();
    await user.press(action.getByTestId("action-content"));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onLabelPress).not.toHaveBeenCalled();
    expect(target.focus).not.toHaveBeenCalled();

    await user.press(label.getByText("Label"));
    expect(onLabelPress).toHaveBeenCalledTimes(1);
    expectFocusOn(result.getByTestId("control"), target);
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
