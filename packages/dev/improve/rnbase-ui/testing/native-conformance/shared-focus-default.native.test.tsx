import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost } from "@rnbase-ui/react/host";
import { Input } from "@rnbase-ui/react/input";
import { Popover } from "@rnbase-ui/react/popover";
import { render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { type ComponentProps, type ComponentRef } from "react";
import { TextInput, View } from "react-native";
import { holdFrames, observeFocusRequests } from "#floating-focus-replay-fixture";
import { deliverPressEvent, focusFixtureInput, nativePublicHost } from "#overlay-fixture";
import { registerSharedHelper } from "#shared-upstream";

type PopupHost = ComponentRef<typeof Dialog.Popup>;
type NativeNode = typeof screen.container;

function publicHost(node: NativeNode): PopupHost | undefined {
  const host = node.unstable_fiber?.return?.stateNode;
  return typeof host?.focus === "function" ? host : undefined;
}

// The RN Jest preset mocks host refs. Expose the tree and committed props that
// Fabric supplies through its native element refs on a device.
function exposeFabricTree(node: NativeNode): PopupHost[] {
  const host = publicHost(node);
  function children() {
    return node.children.flatMap((child) =>
      typeof child === "string" ? [] : exposeFabricTree(child),
    );
  }
  if (!host) return children();
  Object.defineProperties(host, {
    children: { configurable: true, get: children },
    __internalInstanceHandle: {
      configurable: true,
      get: () => ({ stateNode: { canonical: { currentProps: node.props } } }),
    },
  });
  return [host];
}

function attachPopup(host: PopupHost | null) {
  if (!host) return;
  Object.defineProperty(host, "children", {
    configurable: true,
    get() {
      const node = screen.container.queryAll((candidate) => publicHost(candidate) === host, {
        includeHidden: true,
      })[0];
      return (
        node?.children.flatMap((child) =>
          typeof child === "string" ? [] : exposeFabricTree(child),
        ) ?? []
      );
    },
  });
}

const dialog = {
  ...Dialog,
  Popup: (props: ComponentProps<typeof Dialog.Popup>) => (
    <Dialog.Popup {...props} ref={attachPopup} />
  ),
};
const popover = {
  ...Popover,
  Popup: (props: ComponentProps<typeof Popover.Popup>) => (
    <Popover.Popup {...props} ref={attachPopup} />
  ),
};
const nativeFile = "shared-focus-default.native.test.tsx";
for (const mode of ["modal", "non-modal"]) {
  registerSharedHelper(
    "src/dialog/popup/DialogPopup.test.tsx",
    "popupFocusPropsTests",
    { Dialog: dialog, TextInput },
    {
      fixtureTitle: `<Dialog.Popup /> › ${mode}`,
      nativeFile,
    },
  );
}
registerSharedHelper(
  "src/popover/popup/PopoverPopup.test.tsx",
  "popupFocusPropsTests",
  { Popover: popover, TextInput },
  { nativeFile },
);

describe("public popup editor discovery", () => {
  function requested(requests: ReturnType<typeof observeFocusRequests>, id: string) {
    const host = nativePublicHost(screen.getByTestId(id, { includeHiddenElements: true }));
    return requests.mock.calls.some(([target, event]) => target === host && event === "focus");
  }

  async function open() {
    const trigger = screen.getByTestId("open");
    await deliverPressEvent(trigger, "PointerDown", {
      pointerType: "mouse",
      pointerId: 1,
      button: 0,
      buttons: 1,
      isPrimary: true,
    });
    await userEvent.setup().press(trigger);
  }

  it("skips a noneditable stock editor and an editor inside a hidden subtree", async () => {
    const requests = observeFocusRequests();
    await render(
      <PortalHost>
        <Dialog.Root modal={false}>
          <Dialog.Trigger testID="open">Open</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Popup ref={attachPopup}>
              <TextInput testID="disabled" editable={false} />
              <View style={{ display: "none" }}>
                <TextInput testID="hidden" />
              </View>
              <TextInput testID="first" />
              <Input testID="second" />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>,
    );
    await open();
    await waitFor(() => expect(requested(requests, "first")).toBe(true));
    expect(requested(requests, "disabled")).toBe(false);
    expect(requested(requests, "hidden")).toBe(false);
    expect(requested(requests, "second")).toBe(false);
  });

  it("keeps focus that moved to another editor while the opening frame was pending", async () => {
    const frames = holdFrames();
    const requests = observeFocusRequests();
    await render(
      <PortalHost>
        <TextInput testID="outside" />
        <Dialog.Root modal={false}>
          <Dialog.Trigger testID="open">Open</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Popup ref={attachPopup}>
              <TextInput testID="first" />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>,
    );
    await open();
    const outside = screen.getByTestId("outside");
    expect(frames.pending.size).toBeGreaterThan(0);
    await frames.next();
    await frames.next();
    const blur = await focusFixtureInput(outside);
    try {
      await frames.next();
      expect(requested(requests, "first")).toBe(false);
      expect(TextInput.State.currentlyFocusedInput()).toBe(nativePublicHost(outside));
    } finally {
      await blur();
    }
  });
});
