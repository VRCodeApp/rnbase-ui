import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { TextInput } from "react-native";
import { deliverAcceptedNativeFocus, nativeBubble, nativePublicHost } from "#overlay-fixture";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Button } from "@rnbase-ui/react/button";
import { Form } from "@rnbase-ui/react/form";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { registerSharedHelper } from "#shared-upstream";

it("keeps focus on a custom editor after a previously focused Menu item loses hover", async () => {
  await render(
    <Menu.Root defaultOpen>
      <Menu.Trigger>Open</Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner>
          <Menu.Popup testID="popup">
            <TextInput testID="custom-editor" />
            <Menu.Item testID="item">Item</Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>,
  );
  const item = screen.getByTestId("item");
  const editor = screen.getByTestId("custom-editor");
  const popupFocus = jest.spyOn(nativePublicHost(screen.getByTestId("popup")), "focus");
  await nativeBubble(item, "onPointerMove", {
    type: "pointermove",
    nativeEvent: { pointerType: "mouse" },
  });
  expect(item).toHaveProp("data-highlighted", "");
  await deliverAcceptedNativeFocus(item);
  await nativeBubble(item, "onBlur", { nativeEvent: {} });
  await deliverAcceptedNativeFocus(editor);
  popupFocus.mockClear();
  await nativeBubble(item, "onPointerLeave", {
    type: "pointerleave",
    nativeEvent: { pointerType: "mouse" },
  });
  expect(item).not.toHaveProp("data-highlighted", "");
  expect(popupFocus).not.toHaveBeenCalled();
});

registerSharedHelper(
  "src/combobox/root/ComboboxRoot.test.tsx",
  "popupListConformanceTests",
  {
    Combobox,
    Dialog,
    Button,
    Form,
  },
  { nativeFile: "shared-list.native.test.tsx" },
);
registerSharedHelper(
  "src/menu/root/MenuRoot.test.tsx",
  "popupListConformanceTests",
  {
    Menu,
    Dialog,
    Button,
    Form,
  },
  { nativeFile: "shared-list.native.test.tsx" },
);
registerSharedHelper(
  "src/select/root/SelectRoot.test.tsx",
  "popupListConformanceTests",
  {
    Select,
    Dialog,
    Button,
    Form,
  },
  { nativeFile: "shared-list.native.test.tsx" },
);
