import { AlertDialog } from "@rnbase-ui/rn/alert-dialog";
import { Dialog } from "@rnbase-ui/rn/dialog";
import { registerSharedHelper } from "#shared-upstream";

registerSharedHelper("src/alert-dialog/root/AlertDialogRoot.test.tsx", "dialogRootSharedTests", {
  AlertDialog,
});
registerSharedHelper("src/dialog/root/DialogRoot.test.tsx", "dialogRootSharedTests", { Dialog });
