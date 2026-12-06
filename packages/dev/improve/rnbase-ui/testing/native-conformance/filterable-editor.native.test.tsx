import { deliverEditorKey, editorScopes } from "#android-editor-hardware-fixture";
import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { findNodeHandle } from "react-native";
import { PortalHost } from "@rnbase-ui/react/host";
import { deliverPressEvent, nativePublicHost } from "#overlay-fixture";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { registerSharedHelper } from "#shared-upstream";

async function pressFilterKeys(sequence: string) {
  const editor = screen.getByLabelText("Filter");
  for (const key of sequence.match(/\[ArrowDown\]|./g) ?? []) {
    const nativeKey = key === "[ArrowDown]" ? "ArrowDown" : key;
    const value: string = editor.props.value ?? "";
    const scopes = editorScopes(editor);
    expect(scopes.length).toBeLessThanOrEqual(1);
    const owner = scopes.find(
      ({ props }) =>
        props.keyBindings.includes(nativeKey) ||
        (nativeKey === " " && value === "" && props.keyBindings.includes("EmptyEditor+Space")),
    );
    if (owner) {
      await deliverEditorKey(owner, editor, nativeKey);
    } else if (nativeKey.length === 1) {
      await fireEvent(editor, "change", {
        nativeEvent: { text: value + nativeKey, target: findNodeHandle(nativePublicHost(editor)) },
      });
    }
  }
}

for (const [name, component] of Object.entries({ Menu, Select })) {
  registerSharedHelper(
    `src/${name.toLowerCase()}/filter-root/${name}FilterRoot.test.tsx`,
    "filterablePopupConformanceTests",
    { [name]: component, pressFilterKeys },
    {
      nativeFile: "filterable-editor.native.test.tsx",
      registerNative({
        createComponent,
      }: {
        createComponent: (props: object) => React.ReactElement;
      }) {
        it.each(["Android default click", "activate action", "accessibility tap"] as const)(
          "requests editor focus for the %s",
          async (route) => {
            const onOpenChange = jest.fn();
            await render(
              <PortalHost>{createComponent({ rootProps: { onOpenChange } })}</PortalHost>,
            );
            const trigger = screen.getByTestId("trigger");
            let sample;
            if (route === "Android default click") {
              sample = { target: findNodeHandle(nativePublicHost(trigger)), timeStamp: 100 };
              expect(typeof sample.target).toBe("number");
              await deliverPressEvent(trigger, "Click", sample);
            } else if (route === "activate action") {
              sample = { actionName: "activate" };
              await fireEvent(trigger, "accessibilityAction", { nativeEvent: sample });
            } else {
              await fireEvent(trigger, "accessibilityTap");
            }
            expect(onOpenChange).toHaveBeenCalledTimes(1);
            const [[open, details]] = onOpenChange.mock.calls;
            expect(open).toBe(true);
            if (sample) expect(details.event).toBe(sample);
            else expect(details.event).toMatchObject({ actionName: "activate" });
            const input = await screen.findByLabelText("Filter");
            const host = nativePublicHost(input);
            await waitFor(() =>
              expect(jest.mocked(host.focus).mock.contexts.includes(host)).toBe(true),
            );
          },
        );
      },
    },
  );
}

it("binds traversal and editing keys for the open Select filter and preserves the public ref", async () => {
  const ref = React.createRef<React.ComponentRef<typeof Select.Input>>();
  function filter({ open = true, disabled = false, readOnly = false, editable = true } = {}) {
    return (
      <Select.FilterProvider>
        <Select.Root open={open} disabled={disabled} readOnly={readOnly}>
          <Select.Input testID="filter" ref={ref} editable={editable} />
        </Select.Root>
      </Select.FilterProvider>
    );
  }
  const tree = await render(filter());
  const editor = screen.getByTestId("filter");
  expect(ref.current).toBe(nativePublicHost(editor));
  expect(editorScopes(editor)).toHaveLength(1);
  expect(editorScopes(editor)[0]).toHaveProp("keyBindings", [
    "Shift+Tab",
    "ArrowUp",
    "ArrowDown",
    "EmptyEditor+Space",
  ]);
  for (const props of [
    { open: false },
    { disabled: true },
    { readOnly: true },
    { editable: false },
  ]) {
    await tree.rerender(filter(props));
    expect(ref.current).toBe(nativePublicHost(editor));
    await waitFor(() =>
      expect(editorScopes(editor).map((owner) => owner.props.keyBindings)).toEqual(
        props.readOnly || props.editable === false ? [["Shift+Tab"]] : [],
      ),
    );
  }
  await tree.rerender(filter());
  await waitFor(() => expect(editorScopes(editor)).toHaveLength(1));
});
