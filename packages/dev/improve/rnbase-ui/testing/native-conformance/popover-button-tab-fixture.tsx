import { Button } from "@rnbase-ui/react/button";
import { PortalHost } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";

export function PopoverButtonTabFixture({
  onOpenChange,
}: Pick<Popover.Root.Props, "onOpenChange">) {
  return (
    <PortalHost>
      <Popover.Root modal={false} onOpenChange={onOpenChange}>
        <Popover.Trigger testID="trigger">Toggle</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner testID="popup-positioner">
            <Popover.Popup testID="popup">
              <Button testID="inner">Inner</Button>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </PortalHost>
  );
}
