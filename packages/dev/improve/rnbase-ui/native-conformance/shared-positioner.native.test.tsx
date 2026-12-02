import { Combobox } from "@rnbase-ui/rn/combobox";
import { DirectionProvider } from "@rnbase-ui/rn/direction-provider";
import { Menu } from "@rnbase-ui/rn/menu";
import { Popover } from "@rnbase-ui/rn/popover";
import { PreviewCard } from "@rnbase-ui/rn/preview-card";
import { Select } from "@rnbase-ui/rn/select";
import { Tooltip } from "@rnbase-ui/rn/tooltip";
import { registerSharedHelper } from "#shared-upstream";

const helper = "positionerConformanceTests";
registerSharedHelper("src/combobox/positioner/ComboboxPositioner.test.tsx", helper, {
  Combobox,
  DirectionProvider,
});
registerSharedHelper("src/menu/positioner/MenuPositioner.test.tsx", helper, {
  Menu,
  DirectionProvider,
  Trigger: Menu.Trigger,
});
registerSharedHelper("src/popover/positioner/PopoverPositioner.test.tsx", helper, {
  Popover,
  DirectionProvider,
  Trigger: Popover.Trigger,
});
registerSharedHelper("src/preview-card/positioner/PreviewCardPositioner.test.tsx", helper, {
  PreviewCard,
  DirectionProvider,
  Trigger: PreviewCard.Trigger,
});
registerSharedHelper("src/select/positioner/SelectPositioner.test.tsx", helper, {
  Select,
  DirectionProvider,
  Trigger: Select.Trigger,
});
registerSharedHelper("src/tooltip/positioner/TooltipPositioner.test.tsx", helper, {
  Tooltip,
  DirectionProvider,
  Trigger: Tooltip.Trigger,
});
