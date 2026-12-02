import * as React from "react";
import { Pressable, TextInput } from "react-native";
import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { registerSharedHelper } from "#shared-upstream";

type ButtonHost = React.ComponentRef<typeof Pressable>;
const externalButtons = new Map<string, { host: ButtonHost; presses: number; hasFocus: boolean }>();

function ExternalButton({
  onPress,
  onFocus,
  onBlur,
  ...props
}: React.ComponentPropsWithoutRef<typeof Pressable>) {
  const id = React.useId();
  const register = React.useCallback(
    (host: ButtonHost | null) => {
      if (host) {
        externalButtons.set(id, { host, presses: 0, hasFocus: false });
      } else {
        externalButtons.delete(id);
      }
    },
    [id],
  );

  return (
    <Pressable
      {...props}
      ref={register}
      testID={id}
      focusable
      onFocus={(event) => {
        externalButtons.get(id)!.hasFocus = true;
        onFocus?.(event);
      }}
      onBlur={(event) => {
        externalButtons.get(id)!.hasFocus = false;
        onBlur?.(event);
      }}
      onPress={(event) => {
        externalButtons.get(id)!.presses += 1;
        onPress?.(event);
      }}
    />
  );
}

const externalFocus = {
  Pressable: ExternalButton,
  expectNativeFocus(node: { props: { testID: string } }, originalExpectation: boolean) {
    const { host, presses, hasFocus } = externalButtons.get(node.props.testID)!;
    // RN touch activation of a stock Pressable leaves keyboard focus alone.
    // Keep the original opener and assert the supported native outcome.
    expect(originalExpectation).toBe(true);
    expect(presses).toBe(1);
    expect(hasFocus).toBe(false);
    expect(TextInput.State.currentlyFocusedInput()).not.toBe(host);
  },
};

registerSharedHelper(
  "src/alert-dialog/root/AlertDialogRoot.test.tsx",
  "detachedTriggersConformanceTests",
  { AlertDialog, ...externalFocus },
);
registerSharedHelper(
  "src/dialog/root/DialogRoot.detached-triggers.test.tsx",
  "detachedTriggersConformanceTests",
  { Dialog, ...externalFocus },
);
registerSharedHelper(
  "src/menu/root/MenuRoot.detached-triggers.test.tsx",
  "detachedTriggersConformanceTests",
  { Menu },
);
registerSharedHelper(
  "src/popover/root/PopoverRoot.detached-triggers.test.tsx",
  "detachedTriggersConformanceTests",
  { Popover, ...externalFocus },
);
registerSharedHelper(
  "src/preview-card/root/PreviewCardRoot.detached-triggers.test.tsx",
  "detachedTriggersConformanceTests",
  { PreviewCard },
);
registerSharedHelper(
  "src/tooltip/root/TooltipRoot.detached-triggers.test.tsx",
  "detachedTriggersConformanceTests",
  { Tooltip },
);
