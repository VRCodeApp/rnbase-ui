import { Dialog } from "@rnbase-ui/rn/dialog";
import { Menu } from "@rnbase-ui/rn/menu";
import { Popover } from "@rnbase-ui/rn/popover";
import { Select } from "@rnbase-ui/rn/select";
import { registerSharedHelper } from "#shared-upstream";

for (const mode of ["modal", "non-modal"]) {
  registerSharedHelper(
    "src/dialog/popup/DialogPopup.test.tsx",
    "popupFocusPropsTests",
    { Dialog },
    {
      fixtureTitle: `<Dialog.Popup /> › ${mode}`,
    },
  );
}
registerSharedHelper("src/menu/popup/MenuPopup.test.tsx", "popupFocusPropsTests", { Menu });
registerSharedHelper("src/popover/popup/PopoverPopup.test.tsx", "popupFocusPropsTests", {
  Popover,
});
registerSharedHelper("src/select/popup/SelectPopup.test.tsx", "popupFocusPropsTests", { Select });
