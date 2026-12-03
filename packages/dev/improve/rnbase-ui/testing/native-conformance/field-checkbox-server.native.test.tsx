import * as React from "react";
import { Pressable, Text, type PressableProps } from "react-native";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { CheckboxGroup } from "@rnbase-ui/react/checkbox-group";
import { Field } from "@rnbase-ui/react/field";
import { Select } from "@rnbase-ui/react/select";

type HostProps = {
  children?: PressableProps["children"];
  nativeID?: string;
  accessibilityLabelledBy?: string | string[];
};

function renderChildren({ children }: HostProps) {
  return <>{typeof children === "function" ? children({ pressed: false }) : children}</>;
}

// The public render callback receives the prepared native props during the server render.
function serverHost() {
  return jest.fn(renderChildren);
}

type ServerHost = ReturnType<typeof serverHost>;

function readServerHost(host: ServerHost, testID: string, role?: "checkbox" | "combobox") {
  expect(host).toHaveBeenCalledTimes(1);
  expect(host).toHaveBeenCalledWith(
    expect.objectContaining(role ? { testID, role } : { testID }),
    expect.any(Object),
  );
  return host.mock.calls[0][0];
}

function SelectControl({ serverTrigger }: { serverTrigger?: ServerHost }) {
  return (
    <Select.Root>
      <Select.Trigger testID="trigger" render={serverTrigger}>
        <Select.Value placeholder="Pick one" render={serverTrigger && renderChildren} />
      </Select.Trigger>
    </Select.Root>
  );
}

describe("<Select.Root /> › server-side rendering", () => {
  it("does not link Select.Label before hydration", async () => {
    function LabeledSelect({ server }: { server?: { label: ServerHost; trigger: ServerHost } }) {
      return (
        <Select.Root>
          <Select.Label testID="label" render={server?.label}>
            Font
          </Select.Label>
          <Select.Trigger testID="trigger" render={server?.trigger}>
            <Select.Value render={server && renderChildren} />
          </Select.Trigger>
        </Select.Root>
      );
    }

    const server = { label: serverHost(), trigger: serverHost() };
    expect(renderToStaticMarkup(<LabeledSelect server={server} />)).toBe("Font");
    const label = readServerHost(server.label, "label");
    const trigger = readServerHost(server.trigger, "trigger", "combobox");
    expect(label.nativeID).toEqual(expect.stringMatching(/\S/));
    expect(trigger.nativeID).toEqual(expect.stringMatching(/\S/));
    expect(label.nativeID).not.toBe(trigger.nativeID);
    expect(trigger.accessibilityLabelledBy).toBeUndefined();

    await render(<LabeledSelect />);
    const mountedLabelId = screen.getByTestId("label").props.nativeID;
    expect(mountedLabelId).toEqual(expect.stringMatching(/\S/));
    expect(screen.getByRole("combobox", { name: "Font" })).toHaveProp("accessibilityLabelledBy", [
      mountedLabelId,
    ]);
  });
});

function ToggleControl({
  server,
}: {
  server?: { label: ServerHost; checkbox: ServerHost; trigger: ServerHost };
}) {
  const [showSelect, setShowSelect] = React.useState(false);
  return (
    <>
      <Field.Root render={server && renderChildren}>
        <Field.Label nativeLabel={false} render={server?.label ?? <Text />} testID="label">
          Label
        </Field.Label>
        {showSelect ? (
          <SelectControl serverTrigger={server?.trigger} />
        ) : (
          <Checkbox.Root testID="checkbox" render={server?.checkbox} />
        )}
      </Field.Root>
      <Button render={server && renderChildren} onPress={() => setShowSelect((prev) => !prev)}>
        Toggle
      </Button>
    </>
  );
}

function RemoveLabel({ server }: { server?: { label: ServerHost; trigger: ServerHost } }) {
  const [showLabel, setShowLabel] = React.useState(true);
  return (
    <>
      <Field.Root render={server && renderChildren}>
        {showLabel && (
          <Field.Label nativeLabel={false} render={server?.label ?? <Text />} testID="label">
            Label
          </Field.Label>
        )}
        <SelectControl serverTrigger={server?.trigger} />
      </Field.Root>
      <Button render={server && renderChildren} onPress={() => setShowLabel(false)}>
        Remove Label
      </Button>
    </>
  );
}

describe("<Field.Root />", () => {
  it("does not set `aria-labelledby` during SSR when Field.Label is absent", async () => {
    const trigger = serverHost();
    expect(
      renderToStaticMarkup(
        <Field.Root render={renderChildren}>
          <SelectControl serverTrigger={trigger} />
        </Field.Root>,
      ),
    ).toBe("Pick one");
    expect(readServerHost(trigger, "trigger", "combobox").accessibilityLabelledBy).toBeUndefined();

    await render(
      <Field.Root>
        <SelectControl />
      </Field.Root>,
    );
    expect(screen.getByTestId("trigger")).not.toHaveProp("accessibilityLabelledBy");
  });

  it("keeps `aria-labelledby` valid when toggling from Checkbox.Root to Select.Root after hydration", async () => {
    const server = { label: serverHost(), checkbox: serverHost(), trigger: serverHost() };
    expect(renderToStaticMarkup(<ToggleControl server={server} />)).toContain("Label");
    expect(readServerHost(server.label, "label").nativeID).toEqual(expect.stringMatching(/\S/));
    expect(
      readServerHost(server.checkbox, "checkbox", "checkbox").accessibilityLabelledBy,
    ).toBeUndefined();
    expect(server.trigger).not.toHaveBeenCalled();

    await render(<ToggleControl />);
    const user = userEvent.setup();
    const label = screen.getByTestId("label");
    const labelId = label.props.nativeID;
    expect(labelId).toEqual(expect.stringMatching(/\S/));
    expect(screen.getByTestId("checkbox")).toHaveProp("accessibilityLabelledBy", [labelId]);
    expect(screen.queryByTestId("trigger")).toBeNull();

    await user.press(screen.getByRole("button", { name: "Toggle" }));
    expect(screen.queryByTestId("checkbox")).toBeNull();
    expect(screen.getByTestId("label")).toBe(label);
    expect(screen.getByTestId("trigger")).toHaveProp("accessibilityLabelledBy", [labelId]);

    await user.press(screen.getByRole("button", { name: "Toggle" }));
    expect(screen.queryByTestId("trigger")).toBeNull();
    expect(screen.getByTestId("label")).toBe(label);
    expect(screen.getByTestId("checkbox")).toHaveProp("accessibilityLabelledBy", [labelId]);
  });

  it("removes `aria-labelledby` when Field.Label is removed after hydration", async () => {
    const server = { label: serverHost(), trigger: serverHost() };
    expect(renderToStaticMarkup(<RemoveLabel server={server} />)).toContain("Pick one");
    expect(readServerHost(server.label, "label").nativeID).toEqual(expect.stringMatching(/\S/));
    expect(
      readServerHost(server.trigger, "trigger", "combobox").accessibilityLabelledBy,
    ).toBeUndefined();

    await render(<RemoveLabel />);
    const labelId = screen.getByTestId("label").props.nativeID;
    const trigger = screen.getByTestId("trigger");
    expect(labelId).toEqual(expect.stringMatching(/\S/));
    expect(trigger).toHaveProp("accessibilityLabelledBy", [labelId]);
    expect(trigger).toHaveAccessibleName("Label");

    await userEvent.setup().press(screen.getByRole("button", { name: "Remove Label" }));

    expect(screen.queryByTestId("label")).toBeNull();
    expect(screen.getByTestId("trigger")).toBe(trigger);
    expect(trigger).not.toHaveProp("accessibilityLabelledBy");
    expect(trigger).not.toHaveAccessibleName("Label");
  });
});

describe("<CheckboxGroup /> › Field.Label", () => {
  it.each([false, true])(
    "keeps checkbox ids unique in a shared Field.Root during SSR (nativeButton=%s)",
    (nativeButton) => {
      const field = serverHost();
      const group = serverHost();
      const label = serverHost();
      const parent = serverHost();
      const fuji = serverHost();
      const gala = serverHost();
      expect(
        renderToStaticMarkup(
          <Field.Root name="apples" testID="field" render={field}>
            <Field.Label testID="label" render={label}>
              Apples
            </Field.Label>
            <CheckboxGroup allValues={["fuji", "gala"]} testID="group" render={group}>
              <Checkbox.Root parent nativeButton={nativeButton} testID="parent" render={parent} />
              <Checkbox.Root value="fuji" nativeButton={nativeButton} testID="fuji" render={fuji} />
              <Checkbox.Root value="gala" nativeButton={nativeButton} testID="gala" render={gala} />
            </CheckboxGroup>
          </Field.Root>,
        ),
      ).toBe("Apples");

      expect(readServerHost(field, "field").nativeID).toBeUndefined();
      expect(readServerHost(group, "group").nativeID).toBeUndefined();
      const ids = [
        readServerHost(label, "label"),
        readServerHost(parent, "parent", "checkbox"),
        readServerHost(fuji, "fuji", "checkbox"),
        readServerHost(gala, "gala", "checkbox"),
      ].map((host) => host.nativeID);
      for (const id of ids) expect(id).toEqual(expect.stringMatching(/\S/));
      expect(new Set(ids).size).toBe(4);
    },
  );
});

describe("<Checkbox.Root />", () => {
  describe("id", () => {
    function ExplicitCheckbox({
      nativeButton,
      server,
    }: {
      nativeButton: boolean;
      server?: { label: ServerHost; checkbox: ServerHost };
    }) {
      return (
        <Field.Root render={server && renderChildren}>
          <Field.Label testID="label" render={server?.label}>
            Label
          </Field.Label>
          <Checkbox.Root
            id="explicit"
            testID="checkbox"
            nativeButton={nativeButton}
            render={server?.checkbox ?? (nativeButton ? <Pressable /> : undefined)}
          />
        </Field.Root>
      );
    }

    it.each([false, true])(
      "defers an explicit id until hydration but keeps Field.Label associated during SSR (nativeButton=%s)",
      async (nativeButton) => {
        const server = { label: serverHost(), checkbox: serverHost() };
        expect(
          renderToStaticMarkup(<ExplicitCheckbox nativeButton={nativeButton} server={server} />),
        ).toBe("Label");
        const labelProps = readServerHost(server.label, "label");
        const checkboxProps = readServerHost(server.checkbox, "checkbox", "checkbox");
        expect(labelProps.nativeID).toEqual(expect.stringMatching(/\S/));
        expect(checkboxProps.nativeID).toEqual(expect.stringMatching(/\S/));
        expect(checkboxProps.nativeID).not.toBe("explicit");
        expect(checkboxProps.nativeID).not.toBe(labelProps.nativeID);
        // Field.Label registers its ID in a layout effect on the mounted tree.
        expect(checkboxProps.accessibilityLabelledBy).toBeUndefined();

        await render(<ExplicitCheckbox nativeButton={nativeButton} />);
        const checkbox = screen.getByRole("checkbox");
        const label = screen.getByTestId("label");
        expect(checkbox).toHaveProp("nativeID", "explicit");
        expect(label.props.nativeID).toEqual(expect.stringMatching(/\S/));
        expect(checkbox).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
        expect(checkbox).toHaveAccessibleName("Label");
        expect(checkbox).not.toBeChecked();
        await userEvent.setup().press(label);
        expect(checkbox).toBeChecked();
      },
    );
  });
});
