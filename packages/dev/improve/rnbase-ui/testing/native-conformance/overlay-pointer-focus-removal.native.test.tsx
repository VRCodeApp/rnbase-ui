import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, TextInput, View } from "react-native";
import {
  flushOverlayCloseFocus,
  focusFixtureInput,
  nativeBubble,
  nativeFocusObserved,
  nativeOutsidePress,
  nativePublicHost,
  renderUnderPortalHost,
} from "#overlay-fixture";

const arrangements = [
  { name: "contained triggers" },
  { name: "detached triggers" },
  { name: "multiple detached triggers" },
] as const;
const hidden = { includeHiddenElements: true };
type Arrangement = (typeof arrangements)[number]["name"];
type InputRef = React.RefObject<React.ComponentRef<typeof TextInput> | null>;

function DialogArrangement({
  name,
  field,
  children,
  onClose,
}: {
  name: Arrangement;
  field: InputRef;
  children: React.ReactNode;
  onClose: (open: boolean, details: Dialog.Root.ChangeEventDetails) => void;
}) {
  const [handle] = React.useState(() => Dialog.createHandle());
  const detached = name !== "contained triggers";
  return (
    <>
      {detached && <Dialog.Trigger handle={handle}>Toggle</Dialog.Trigger>}
      {name === "multiple detached triggers" && (
        <Dialog.Trigger handle={handle}>Other</Dialog.Trigger>
      )}
      <Dialog.Root
        defaultOpen
        modal="trap-focus"
        handle={detached ? handle : undefined}
        onOpenChange={onClose}
      >
        {!detached && <Dialog.Trigger>Toggle</Dialog.Trigger>}
        <Dialog.Portal>
          <Dialog.Popup testID="popup" initialFocus={field}>
            {children}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

function PopoverArrangement({
  name,
  field,
  children,
  onClose,
}: {
  name: Arrangement;
  field: InputRef;
  children: React.ReactNode;
  onClose: (open: boolean, details: Popover.Root.ChangeEventDetails) => void;
}) {
  const [handle] = React.useState(() => Popover.createHandle());
  const detached = name !== "contained triggers";
  return (
    <>
      {detached && <Popover.Trigger handle={handle}>Toggle</Popover.Trigger>}
      {name === "multiple detached triggers" && (
        <Popover.Trigger handle={handle}>Other</Popover.Trigger>
      )}
      <Popover.Root
        defaultOpen
        modal="trap-focus"
        handle={detached ? handle : undefined}
        onOpenChange={onClose}
      >
        {!detached && <Popover.Trigger>Toggle</Popover.Trigger>}
        <Popover.Portal>
          <Popover.Positioner testID="positioner">
            <Popover.Popup testID="popup" initialFocus={field}>
              {children}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </>
  );
}

async function removalCase(name: Arrangement, kind: "dialog" | "popover", late = false) {
  const onClose = jest.fn();
  const focusRequests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
  const Arrangement = kind === "dialog" ? DialogArrangement : PopoverArrangement;
  function App() {
    const [visible, setVisible] = React.useState(true);
    const field = React.useRef<React.ComponentRef<typeof TextInput>>(null);
    return (
      <>
        <View testID="outside" />
        <Arrangement name={name} field={field} onClose={onClose}>
          {visible && (
            <TextInput
              ref={field}
              testID="remove"
              onPointerDown={() => {
                if (!late) setVisible(false);
                // An installed app can commit the removal after the next animation frame.
                else requestAnimationFrame(() => requestAnimationFrame(() => setVisible(false)));
              }}
            />
          )}
        </Arrangement>
      </>
    );
  }
  await renderUnderPortalHost(<App />);
  if (kind === "popover") {
    await fireEvent.layout(screen.getByTestId("positioner", hidden), {
      x: 0,
      y: 0,
      width: 132,
      height: 72,
    });
  }
  const field = screen.getByTestId("remove");
  await waitFor(() => expect(nativeFocusObserved(field)).toBe(true));
  const blurInput = await focusFixtureInput(field);
  const host = nativePublicHost(field);
  Object.defineProperty(host, "isConnected", {
    configurable: true,
    get: () => screen.queryByTestId("remove", hidden) !== null,
  });

  const popup = screen.getByTestId("popup");
  focusRequests.mockClear();
  await nativeBubble(field, "onPointerDown", { nativeEvent: { pointerType: "mouse", button: 0 } });
  await waitFor(() => expect(screen.queryByTestId("remove", hidden)).toBeNull());
  await blurInput();
  await flushOverlayCloseFocus();
  expect(focusRequests).toHaveBeenCalledWith(nativePublicHost(popup), "focus");
  expect(onClose).not.toHaveBeenCalled();

  await nativeOutsidePress(screen.getByTestId("outside", hidden));
  await waitFor(() => expect(screen.queryByTestId("popup", hidden)).toBeNull());
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "outside-press" }));
}

describe("<Dialog.Root />", () => {
  describe.each(arrangements)("when using $name", ({ name }) => {
    describe("pointerdown removal", () => {
      it("moves focus to the popup when a focused child is removed on pointerdown and outside press still dismisses", async () =>
        removalCase(name, "dialog"));
    });
  });
});

describe("<Popover.Root />", () => {
  describe.each(arrangements)("when using $name", ({ name }) => {
    describe("pointerdown removal", () => {
      it("moves focus to the popup when a focused child is removed on pointerdown and outside press still dismisses", async () =>
        removalCase(name, "popover"));
    });
  });
});

describe("native pointerdown removal", () => {
  it.each(["dialog", "popover"] as const)(
    "moves focus to the %s popup when the removal commits after the next frame",
    async (kind) => removalCase("contained triggers", kind, true),
  );
});
