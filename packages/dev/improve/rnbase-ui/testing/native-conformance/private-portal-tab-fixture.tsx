import * as React from "react";
import { View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { FloatingPortal } from "#private-floating-portal";
import { FloatingFocusManager, useFloatingRootStore } from "#floating-focus-replay-fixture";
import type { Host, OnChange } from "#popup-focus-dismiss-fixture";

export function PrivatePortalPopup({
  hasNeighbors = true,
  keepOpen = false,
  veto = false,
  emptyRef,
  change,
}: {
  hasNeighbors?: boolean;
  keepOpen?: boolean;
  veto?: boolean;
  emptyRef?: "nextFocusableElement" | "previousFocusableElement" | undefined;
  change: OnChange;
}) {
  const outside = React.useRef<Host>(null);
  const [open, setOpen] = React.useState(false);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      if (veto) details.cancel();
      change(next, details);
      if (!details.isCanceled) setOpen(next);
    },
  });
  const reference = React.useCallback(
    (host: Host | null) => store.update({ anchorElement: host }),
    [store],
  );
  const popup = React.useCallback(
    (host: Host | null) => store.update({ positionerElement: host }),
    [store],
  );
  return (
    <>
      {hasNeighbors && <View testID="first" tabIndex={0} />}
      <Button testID="reference" ref={reference} onClick={() => setOpen(true)}>
        Open
      </Button>
      <FloatingPortal>
        {open && (
          <FloatingFocusManager
            store={store}
            modal={false}
            closeOnFocusOut={keepOpen ? false : undefined}
            {...(emptyRef && { [emptyRef]: outside })}
          >
            <View testID="floating" ref={popup} collapsable={false}>
              <View testID="inside" tabIndex={0} />
            </View>
          </FloatingFocusManager>
        )}
      </FloatingPortal>
      {hasNeighbors && <View testID="last" tabIndex={0} />}
    </>
  );
}
