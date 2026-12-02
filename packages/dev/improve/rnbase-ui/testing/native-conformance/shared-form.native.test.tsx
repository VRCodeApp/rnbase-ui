import { Combobox } from "@rnbase-ui/react/combobox";
import { Select } from "@rnbase-ui/react/select";
import { registerSharedHelper } from "#shared-upstream";

registerSharedHelper("src/combobox/root/ComboboxRoot.test.tsx", "hiddenInputTypeTests", {
  Combobox,
});
registerSharedHelper("src/select/root/SelectRoot.test.tsx", "hiddenInputTypeTests", { Select });
