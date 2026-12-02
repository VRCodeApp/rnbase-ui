import { Combobox } from "@rnbase-ui/react/combobox";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Select } from "@rnbase-ui/react/select";
import { Tooltip } from "@rnbase-ui/react/tooltip";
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
