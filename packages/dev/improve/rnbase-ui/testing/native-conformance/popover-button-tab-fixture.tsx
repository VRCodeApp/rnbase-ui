import { Button } from "@rnbase-ui/react/button";
import { PortalHost } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";

export type PopupTabContent = "empty" | "enabled" | "disabled";

export function PopoverButtonTabFixture({
  onOpenChange,
  content,
}: Pick<Popover.Root.Props, "onOpenChange"> & { content?: PopupTabContent }) {
  return (
    <PortalHost>
      <Popover.Root
        modal={false}
        open={content === undefined ? undefined : true}
        onOpenChange={onOpenChange}
      >
        <Popover.Trigger testID="trigger">Toggle</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner testID="popup-positioner">
            <Popover.Popup testID="popup" initialFocus={content === undefined ? undefined : false}>
              {content !== "empty" && (
                <Button testID="inner" disabled={content === "disabled"}>
                  Inner
                </Button>
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </PortalHost>
  );
}
