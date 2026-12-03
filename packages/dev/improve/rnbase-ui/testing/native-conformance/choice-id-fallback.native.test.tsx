import * as React from "react";
import { Pressable, View } from "react-native";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { CheckboxGroup } from "@rnbase-ui/react/checkbox-group";
import { OTPField } from "@rnbase-ui/react/otp-field";
import { Field } from "@rnbase-ui/react/field";
import { SafeReact } from "@rnbase-ui/utils/safeReact";
import { useId } from "@rnbase-ui/utils/useId";
import { useIsoLayoutEffect } from "@rnbase-ui/utils/useIsoLayoutEffect";

jest.mock("@rnbase-ui/utils/safeReact", () => {
  const actual = jest.requireActual<typeof import("@rnbase-ui/utils/safeReact")>(
    "@rnbase-ui/utils/safeReact",
  );
  return {
    SafeReact: { ...actual.SafeReact, captureOwnerStack: undefined, useId: undefined },
  };
});

beforeAll(() => {
  expect(SafeReact.useId).toBeUndefined();
  expect(SafeReact.captureOwnerStack).toBeUndefined();
  expect(React.useId).toEqual(expect.any(Function));
  expect(jest.isMockFunction(useId)).toBe(false);
});

const fallbackId = /^base-ui-\d+$/;

type Host = ReturnType<typeof screen.getByTestId>;

function expectLabelLink(control: Host, label: Host, name: string) {
  expect(label.props.nativeID).toEqual(expect.stringMatching(fallbackId));
  expect(control).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
  expect(control).toHaveAccessibleName(name);
}

function TestCheckbox({
  checkboxId,
  checkboxKey,
  nativeButton,
}: {
  checkboxId?: string;
  checkboxKey?: React.Key;
  nativeButton: boolean;
}) {
  return (
    <Field.Root>
      <Field.Label testID="label">Label</Field.Label>
      <Checkbox.Root
        id={checkboxId}
        key={checkboxKey}
        nativeButton={nativeButton}
        render={nativeButton ? <Pressable /> : undefined}
      />
    </Field.Root>
  );
}

type ServerProps = { children?: React.ReactNode; nativeID?: string };

function renderChildren({ children }: ServerProps) {
  return <>{children}</>;
}

function GroupedCheckbox({
  nativeButton,
  capture,
}: {
  nativeButton: boolean;
  capture?: (props: ServerProps) => React.ReactElement;
}) {
  return (
    <Field.Root name="apple" render={capture}>
      <CheckboxGroup allValues={["fuji"]} render={capture}>
        <Field.Item render={capture}>
          <Field.Label testID="label" render={capture}>
            Fuji
          </Field.Label>
          <Checkbox.Root
            value="fuji"
            testID="fuji"
            nativeButton={nativeButton}
            render={capture ?? (nativeButton ? <Pressable /> : undefined)}
          />
        </Field.Item>
      </CheckboxGroup>
    </Field.Root>
  );
}

describe("<Checkbox.Root /> with the React 17 id fallback", () => {
  it.each([false, true])(
    "drops an explicit id when the prop is removed (nativeButton=%s)",
    async (nativeButton) => {
      const tree = (checkboxId?: string) => (
        <React.StrictMode>
          <TestCheckbox checkboxId={checkboxId} nativeButton={nativeButton} />
        </React.StrictMode>
      );
      const { rerender } = await render(tree("explicit"));
      const control = screen.getByRole("checkbox");
      const label = screen.getByTestId("label");
      expect(control).toHaveProp("nativeID", "explicit");
      expectLabelLink(control, label, "Label");

      await rerender(tree());

      expect(screen.getByRole("checkbox")).toBe(control);
      expect(control.props.nativeID).toEqual(expect.stringMatching(fallbackId));
      expect(control).not.toHaveProp("nativeID", "explicit");
      expectLabelLink(control, label, "Label");
      await userEvent.setup().press(label);
      expect(control).toBeChecked();
    },
  );

  it.each([false, true])(
    "does not reuse an unmounted Checkbox id for a keyed id-less Checkbox (nativeButton=%s)",
    async (nativeButton) => {
      const { rerender } = await render(
        <TestCheckbox checkboxId="explicit" checkboxKey="explicit" nativeButton={nativeButton} />,
      );
      const original = screen.getByRole("checkbox");
      const label = screen.getByTestId("label");
      expect(original).toHaveProp("nativeID", "explicit");

      await rerender(<TestCheckbox checkboxKey="generated" nativeButton={nativeButton} />);

      const replacement = screen.getByRole("checkbox");
      expect(original).not.toBeOnTheScreen();
      expect(replacement.props.nativeID).toEqual(expect.stringMatching(fallbackId));
      expect(replacement).not.toHaveProp("nativeID", "explicit");
      expectLabelLink(replacement, label, "Label");
      await userEvent.setup().press(label);
      expect(replacement).toBeChecked();
    },
  );

  it.each([false, true])(
    "assigns the label association once the fallback ids arrive (nativeButton=%s)",
    async (nativeButton) => {
      const capture = jest.fn(renderChildren);
      expect(
        renderToStaticMarkup(<GroupedCheckbox nativeButton={nativeButton} capture={capture} />),
      ).toBe("Fuji");
      expect(capture).toHaveBeenCalledTimes(5);
      for (const [props] of capture.mock.calls) {
        expect(props.nativeID).toBeUndefined();
        expect(props).not.toHaveProperty("accessibilityLabelledBy", expect.anything());
      }

      await render(
        <React.StrictMode>
          <GroupedCheckbox nativeButton={nativeButton} />
        </React.StrictMode>,
      );

      const checkbox = screen.getByRole("checkbox");
      expect(checkbox).toBe(screen.getByTestId("fuji"));
      expect(checkbox.props.nativeID).toEqual(expect.stringMatching(fallbackId));
      expectLabelLink(checkbox, screen.getByTestId("label"), "Fuji");
      expect(checkbox.props.nativeID).not.toBe(screen.getByTestId("label").props.nativeID);
    },
  );

  it.each([false, true])(
    "wires parent aria-controls once the fallback ids are assigned (nativeButton=%s)",
    async (nativeButton) => {
      const button = nativeButton ? <Pressable /> : undefined;
      await render(
        <React.StrictMode>
          <Field.Root name="apple">
            <CheckboxGroup allValues={["fuji", "gala"]}>
              <Checkbox.Root parent testID="parent" nativeButton={nativeButton} render={button} />
              <Checkbox.Root
                value="fuji"
                testID="fuji"
                nativeButton={nativeButton}
                render={button}
              />
              <Checkbox.Root
                value="gala"
                testID="gala"
                nativeButton={nativeButton}
                render={button}
              />
            </CheckboxGroup>
          </Field.Root>
        </React.StrictMode>,
      );

      const fuji = screen.getByTestId("fuji");
      const gala = screen.getByTestId("gala");
      expect(fuji.props.nativeID).toEqual(expect.stringMatching(fallbackId));
      expect(gala.props.nativeID).toEqual(expect.stringMatching(fallbackId));
      expect(fuji.props.nativeID).not.toBe(gala.props.nativeID);
      expect(screen.getByTestId("parent")).toHaveProp(
        "aria-controls",
        `${fuji.props.nativeID} ${gala.props.nativeID}`,
      );
    },
  );
});

describe("<Field.Root /> with the React 17 id fallback", () => {
  it("falls back to a generated id when an explicit control id is removed", async () => {
    const controlRef = React.createRef<React.ComponentRef<typeof Field.Control>>();
    function TestCase() {
      const [explicit, setExplicit] = React.useState(true);
      return (
        <>
          <Field.Root>
            <Field.Label testID="label">Label</Field.Label>
            <Field.Control ref={controlRef} id={explicit ? "custom" : undefined} testID="control" />
          </Field.Root>
          <Button onPress={() => setExplicit(false)}>clear</Button>
        </>
      );
    }

    await render(<TestCase />);
    const textbox = screen.getByTestId("control");
    const label = screen.getByTestId("label");
    expect(textbox).toHaveProp("nativeID", "custom");
    expectLabelLink(textbox, label, "Label");

    await userEvent.setup().press(screen.getByRole("button", { name: "clear" }));

    expect(screen.getByTestId("control")).toBe(textbox);
    expect(textbox.props.nativeID).toEqual(expect.stringMatching(fallbackId));
    expect(textbox).not.toHaveProp("nativeID", "custom");
    expectLabelLink(textbox, label, "Label");
    const focus = jest.spyOn(controlRef.current!, "focus");
    focus.mockClear();
    await userEvent.setup().press(label);
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("allows mount-time imperative validation before the fallback id is assigned", async () => {
    const validate = jest.fn((_id: string | undefined) => "Mount-time error");
    const layoutIds: (string | undefined)[] = [];
    const renderedIds: (string | undefined)[] = [];

    function TestCase() {
      const actionsRef = React.useRef<Field.Root.Actions>(null);
      // A real useId call records whether passive fallback ID assignment has run yet.
      const id = useId();
      renderedIds.push(id);

      useIsoLayoutEffect(() => {
        layoutIds.push(id);
        actionsRef.current?.validate();
      }, []);

      return (
        <Field.Root actionsRef={actionsRef} validate={() => validate(id)}>
          <Field.Error />
        </Field.Root>
      );
    }

    await render(
      <React.StrictMode>
        <TestCase />
      </React.StrictMode>,
    );

    expect(layoutIds[0]).toBeUndefined();
    expect(renderedIds.at(-1)).toEqual(expect.stringMatching(fallbackId));
    expect(validate).toHaveBeenCalledWith(undefined);
    expect(await screen.findByText("Mount-time error")).toBeVisible();
  });
});

describe("Field.Label native host contract with owner-stack detection hidden", () => {
  it("accepts a custom native host with the default activating label", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    await render(
      <Field.Root>
        <Field.Label render={<View />} testID="label">
          Label
        </Field.Label>
        <Checkbox.Root />
      </Field.Root>,
    );
    const checkbox = screen.getByRole("checkbox");
    const label = screen.getByTestId("label");
    expectLabelLink(checkbox, label, "Label");
    expect(checkbox).not.toBeChecked();
    await userEvent.setup().press(label);
    expect(checkbox).toBeChecked();
    expect(error).not.toHaveBeenCalledWith(expect.stringContaining("<Field.Label> expected"));
  });

  it("accepts the default native host with a focus-only label", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    const controlRef = React.createRef<React.ComponentRef<typeof Checkbox.Root>>();
    await render(
      <Field.Root>
        <Field.Label nativeLabel={false} testID="label">
          Label
        </Field.Label>
        <Checkbox.Root ref={controlRef} />
      </Field.Root>,
    );
    const checkbox = screen.getByRole("checkbox");
    const label = screen.getByTestId("label");
    const focus = jest.spyOn(controlRef.current!, "focus");
    expectLabelLink(checkbox, label, "Label");
    focus.mockClear();
    await userEvent.setup().press(label);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(checkbox).not.toBeChecked();
    expect(error).not.toHaveBeenCalledWith(expect.stringContaining("<Field.Label> expected"));
  });
});

describe("<OTPField.Root /> with the React 17 id fallback", () => {
  it("omits generated slot ids during SSR until the client fallback is assigned", async () => {
    function serverIds(id?: string) {
      const ids: Array<string | undefined> = [];
      const capture = ({ nativeID }: ServerProps) => {
        ids.push(nativeID);
        return <></>;
      };
      renderToStaticMarkup(
        <OTPField.Root length={2} id={id} render={renderChildren}>
          <OTPField.Input render={capture} />
          <OTPField.Input render={capture} />
        </OTPField.Root>,
      );
      return ids;
    }
    expect(serverIds()).toEqual([undefined, undefined]);
    expect(serverIds("code")).toEqual(["code", "code-2"]);
    await render(
      <OTPField.Root length={2}>
        <OTPField.Input testID="first-slot" />
        <OTPField.Input testID="second-slot" />
      </OTPField.Root>,
    );
    const first = screen.getByTestId("first-slot").props.nativeID;
    expect(first).toEqual(expect.stringMatching(fallbackId));
    expect(screen.getByTestId("second-slot")).toHaveProp("nativeID", first + "-2");
  });
});
