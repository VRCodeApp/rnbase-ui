import { Combobox } from "@rnbase-ui/rn/combobox";
import { Menu } from "@rnbase-ui/rn/menu";
import { Select } from "@rnbase-ui/rn/select";
import { registerSharedHelper } from "#shared-upstream";

registerSharedHelper("src/combobox/root/ComboboxRoot.test.tsx", "popupListConformanceTests", {
  Combobox,
});
registerSharedHelper("src/menu/root/MenuRoot.test.tsx", "popupListConformanceTests", { Menu });
registerSharedHelper("src/select/root/SelectRoot.test.tsx", "popupListConformanceTests", {
  Select,
});
