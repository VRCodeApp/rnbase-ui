import { Combobox } from "@rnbase-ui/react/combobox";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { registerSharedHelper } from "#shared-upstream";

registerSharedHelper("src/combobox/root/ComboboxRoot.test.tsx", "popupListConformanceTests", {
  Combobox,
});
registerSharedHelper("src/menu/root/MenuRoot.test.tsx", "popupListConformanceTests", { Menu });
registerSharedHelper("src/select/root/SelectRoot.test.tsx", "popupListConformanceTests", {
  Select,
});
