import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { Select } from "@rnbase-ui/react/select";
import { registerSharedHelper } from "#shared-upstream";

for (const mode of ["modal", "non-modal"]) {
  registerSharedHelper(
    "src/dialog/popup/DialogPopup.test.tsx",
    "popupFocusPropsTests",
    { Dialog },
    {
      fixtureTitle: `<Dialog.Popup /> › ${mode}`,
      nativeFile: "shared-focus.native.test.tsx",
    },
  );
}
registerSharedHelper("src/menu/popup/MenuPopup.test.tsx", "popupFocusPropsTests", { Menu });
registerSharedHelper(
  "src/popover/popup/PopoverPopup.test.tsx",
  "popupFocusPropsTests",
  { Popover },
  { nativeFile: "shared-focus.native.test.tsx" },
);
registerSharedHelper("src/select/popup/SelectPopup.test.tsx", "popupFocusPropsTests", { Select });
