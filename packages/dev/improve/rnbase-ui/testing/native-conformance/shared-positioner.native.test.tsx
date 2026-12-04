import * as React from "react";
import { View } from "react-native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { PortalHost, useNativePopupAvailableSize } from "@rnbase-ui/react/host";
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

function SizeProbe({ name }: { name: string }) {
  const space = useNativePopupAvailableSize();
  return <View testID={name} style={{ maxWidth: space?.width, maxHeight: space?.height }} />;
}

it("updates the available popup dimensions when its clipping boundary changes", async () => {
  const anchor = { getBoundingClientRect: () => ({ x: 100, y: 82, width: 50, height: 22 }) };
  function tree(width: number, height: number) {
    return (
      <PortalHost>
        <SizeProbe name="outside" />
        <Popover.Root open>
          <Popover.Portal>
            <Popover.Positioner
              testID="measured-positioner"
              anchor={anchor}
              disableAnchorTracking
              side="bottom"
              sideOffset={3}
              collisionBoundary={{ x: 20, y: 50, width, height }}
              collisionPadding={{ top: 7, bottom: 17, left: 13, right: 21 }}
            >
              <Popover.Popup>
                <SizeProbe name="inside" />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </PortalHost>
    );
  }
  const options = { includeHiddenElements: true };
  const mounted = await render(tree(250, 260));
  await fireEvent.layout(screen.getByTestId("measured-positioner", options), {
    x: 0,
    y: 0,
    width: 90,
    height: 40,
  });
  await waitFor(() =>
    expect(screen.getByTestId("inside", options)).toHaveStyle({ maxWidth: 216, maxHeight: 186 }),
  );
  await mounted.rerender(tree(200, 200));
  await waitFor(() =>
    expect(screen.getByTestId("inside", options)).toHaveStyle({ maxWidth: 166, maxHeight: 126 }),
  );
  await fireEvent.layout(screen.getByTestId("measured-positioner", options), {
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  });
  await waitFor(() =>
    expect(screen.getByTestId("inside", options)).toHaveStyle({ maxWidth: 166, maxHeight: 126 }),
  );
  expect(screen.getByTestId("outside", options)).toHaveStyle({
    maxWidth: undefined,
    maxHeight: undefined,
  });
});
