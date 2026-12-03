import { deliverEditorKey, editorScopes } from "#android-editor-hardware-fixture";
import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { findNodeHandle } from "react-native";
import { nativePublicHost } from "#overlay-fixture";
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
    { nativeFile: "filterable-hardware-space.native.test.tsx" },
  );
}

it("binds hardware keys only to the editable open Select filter and preserves the public ref", async () => {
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
      expect({ props, registrations: editorScopes(editor).length }).toEqual({
        props,
        registrations: 0,
      }),
    );
  }
  await tree.rerender(filter());
  await waitFor(() => expect(editorScopes(editor)).toHaveLength(1));
});
