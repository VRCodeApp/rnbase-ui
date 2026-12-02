import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Select } from "@rnbase-ui/react/select";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { registerSharedHelper } from "#shared-upstream";

registerSharedHelper("src/alert-dialog/root/AlertDialogRoot.test.tsx", "popupConformanceTests", {
  AlertDialog,
});
registerSharedHelper("src/combobox/root/ComboboxRoot.test.tsx", "popupConformanceTests", {
  Combobox,
});
registerSharedHelper("src/dialog/root/DialogRoot.test.tsx", "popupConformanceTests", { Dialog });
registerSharedHelper("src/menu/root/MenuRoot.test.tsx", "popupConformanceTests", { Menu });
registerSharedHelper("src/popover/root/PopoverRoot.test.tsx", "popupConformanceTests", { Popover });
registerSharedHelper("src/preview-card/root/PreviewCardRoot.test.tsx", "popupConformanceTests", {
  PreviewCard,
});
registerSharedHelper("src/select/root/SelectRoot.test.tsx", "popupConformanceTests", { Select });
registerSharedHelper("src/tooltip/root/TooltipRoot.test.tsx", "popupConformanceTests", { Tooltip });
