import { Combobox } from "@rnbase-ui/rn/combobox";
import { Select } from "@rnbase-ui/rn/select";
import { registerSharedHelper } from "#shared-upstream";

registerSharedHelper("src/combobox/root/ComboboxRoot.test.tsx", "hiddenInputTypeTests", {
  Combobox,
});
registerSharedHelper("src/select/root/SelectRoot.test.tsx", "hiddenInputTypeTests", { Select });
