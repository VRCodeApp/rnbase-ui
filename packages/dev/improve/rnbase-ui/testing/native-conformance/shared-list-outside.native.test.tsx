import * as React from "react";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { PortalHost } from "@rnbase-ui/react/host";
import { fireEvent, screen } from "@testing-library/react-native";
import {
  deliverPressEvent,
  internalBackdropBeside,
  internalBackdropPressTarget,
} from "#overlay-fixture";
import { registerSharedHelper } from "#shared-upstream";

function mountedBackdrop() {
  const popup = screen.getByTestId("popup", { includeHiddenElements: true });
  let owner: typeof popup | null = popup;
  while (owner && !internalBackdropBeside(owner)) owner = owner.parent;
  if (!owner || internalBackdropBeside(owner)?.props.pointerEvents === "none") return null;
  return internalBackdropPressTarget(owner);
}

async function pressListOutside(modal: boolean) {
  const surface = modal
    ? mountedBackdrop()
    : screen.getByTestId("outside-surface", { includeHiddenElements: true });
  if (!surface) throw new Error("The open modal list has no mounted backdrop");
  const mouse = { pointerId: 3, pointerType: "mouse", button: 0, isPrimary: true };
  await deliverPressEvent(surface, "PointerDown", { ...mouse, type: "pointerdown", buttons: 1 });
  await deliverPressEvent(surface, "PointerUp", { ...mouse, type: "pointerup", buttons: 0 });
  if (modal) {
    await fireEvent.press(surface, { nativeEvent: { ...mouse, buttons: 0 } });
  } else {
    await deliverPressEvent(surface, "Click", { ...mouse, type: "click", buttons: 0 });
  }
}

type Target = ReturnType<typeof screen.getByTestId>;

async function clickAtButton(button: Target, options: { force: boolean }) {
  expect(options.force).toBe(true);
  const target = mountedBackdrop() ?? button;
  const mouse = { pointerId: 1, pointerType: "mouse", button: 0, isPrimary: true };
  await deliverPressEvent(target, "PointerDown", { ...mouse, type: "pointerdown", buttons: 1 });
  await deliverPressEvent(target, "PointerUp", { ...mouse, type: "pointerup", buttons: 0 });
  await deliverPressEvent(target, "Click", { ...mouse, type: "click", buttons: 0, detail: 1 });
  await fireEvent.press(target, {
    nativeEvent: { ...mouse, type: "responderRelease", buttons: 0 },
  });
}

const components = { Combobox, Menu, Select };
for (const name of ["Combobox", "Menu", "Select"] as const) {
  registerSharedHelper(
    `src/${name.toLowerCase()}/root/${name}Root.test.tsx`,
    "popupListConformanceTests",
    {
      [name]: components[name],
      pressListOutside,
      listPointer: { click: clickAtButton },
      wrapList: (node: React.ReactNode) => <PortalHost testID="outside-surface">{node}</PortalHost>,
    },
    {
      nativeFile: "shared-list-outside.native.test.tsx",
    },
  );
}
