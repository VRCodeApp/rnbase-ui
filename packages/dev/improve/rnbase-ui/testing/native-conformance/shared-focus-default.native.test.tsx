import { Dialog } from "@rnbase-ui/react/dialog";
import { Input } from "@rnbase-ui/react/input";
import { Popover } from "@rnbase-ui/react/popover";
import { registerSharedHelper } from "#shared-upstream";

const nativeFile = "shared-focus-default.native.test.tsx";
for (const mode of ["modal", "non-modal"]) {
  registerSharedHelper(
    "src/dialog/popup/DialogPopup.test.tsx",
    "popupFocusPropsTests",
    { Dialog, TextInput: Input },
    {
      fixtureTitle: `<Dialog.Popup /> › ${mode}`,
      nativeFile,
    },
  );
}
registerSharedHelper(
  "src/popover/popup/PopoverPopup.test.tsx",
  "popupFocusPropsTests",
  { Popover, TextInput: Input },
  { nativeFile },
);
