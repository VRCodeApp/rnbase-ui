import { Dialog } from "@rnbase-ui/react/dialog";
import { Button } from "@rnbase-ui/react/button";
import { Form } from "@rnbase-ui/react/form";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { registerSharedHelper } from "#shared-upstream";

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
