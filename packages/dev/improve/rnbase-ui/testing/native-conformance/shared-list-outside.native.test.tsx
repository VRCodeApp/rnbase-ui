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

function outsideSurface(modal: boolean) {
  const hidden = { includeHiddenElements: true };
  if (!modal) return screen.getByTestId("outside-surface", hidden);
  const popup = screen.getByTestId("popup", hidden);
  let positioner: typeof popup | null = popup;
  while (positioner && !internalBackdropBeside(positioner)) positioner = positioner.parent;
  if (!positioner) throw new Error("The open modal list has no mounted backdrop");
  return internalBackdropPressTarget(positioner);
}

async function pressListOutside(modal: boolean) {
  const surface = outsideSurface(modal);
  const mouse = { pointerId: 3, pointerType: "mouse", button: 0, isPrimary: true };
  await deliverPressEvent(surface, "PointerDown", { ...mouse, type: "pointerdown", buttons: 1 });
  await deliverPressEvent(surface, "PointerUp", { ...mouse, type: "pointerup", buttons: 0 });
  if (modal) {
    await fireEvent.press(surface, { nativeEvent: { ...mouse, buttons: 0 } });
  } else {
    await deliverPressEvent(surface, "Click", { ...mouse, type: "click", buttons: 0 });
  }
}

const components = { Combobox, Menu, Select };
for (const name of ["Combobox", "Menu", "Select"] as const) {
  registerSharedHelper(
    `src/${name.toLowerCase()}/root/${name}Root.test.tsx`,
    "popupListConformanceTests",
    {
      [name]: components[name],
      pressListOutside,
      wrapList: (node: React.ReactNode) => <PortalHost testID="outside-surface">{node}</PortalHost>,
    },
    {
      nativeFile: "shared-list-outside.native.test.tsx",
    },
  );
}
