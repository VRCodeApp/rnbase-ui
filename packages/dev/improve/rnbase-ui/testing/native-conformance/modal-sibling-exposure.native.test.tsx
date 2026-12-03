import * as React from "react";
import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  isHiddenFromAccessibility,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import { View } from "react-native";

type Destination = "primary" | "secondary";
type Overlay = "first" | "second";
type Host = React.ComponentRef<typeof PortalHost>;
type Options = {
  first?: boolean;
  second?: boolean;
  firstModal?: boolean;
  secondModal?: boolean;
  secondIsDialog?: boolean;
  secondDestination?: Destination;
  callerHidden?: boolean;
};

function Scene({
  first = false,
  second = false,
  firstModal = true,
  secondModal = true,
  secondIsDialog = false,
  secondDestination = "primary",
  callerHidden = false,
}: Options) {
  const primary = React.useRef<Host>(null);
  const secondary = React.useRef<Host>(null);
  const secondContainer = secondDestination === "primary" ? primary : secondary;
  const Second = secondIsDialog ? Dialog : AlertDialog;
  return (
    <View>
      <PortalHost ref={primary} testID="primary-host">
        <View testID="primary-siblings">
          <View testID="primary-ordinary" accessible accessibilityLabel="Primary control" />
          <View testID="ios-caller" accessibilityElementsHidden={callerHidden}>
            <View testID="ios-child" accessible accessibilityLabel="iOS caller control" />
          </View>
          <View
            testID="android-caller"
            importantForAccessibility={callerHidden ? "no-hide-descendants" : "yes"}
          >
            <View testID="android-child" accessible accessibilityLabel="Android caller control" />
          </View>
        </View>
        <Dialog.Root open={first} modal={firstModal}>
          <Dialog.Portal testID="first-portal">
            <Dialog.Popup testID="first-popup" initialFocus={false} finalFocus={false}>
              <Dialog.Close testID="first-close">Close first</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
        <Second.Root open={second} {...(secondIsDialog && { modal: secondModal })}>
          <Second.Portal testID="second-portal" container={secondContainer}>
            <Second.Popup testID="second-popup" initialFocus={false} finalFocus={false}>
              <Second.Close testID="second-close">Close second</Second.Close>
            </Second.Popup>
          </Second.Portal>
        </Second.Root>
      </PortalHost>
      <PortalHost ref={secondary} testID="secondary-host">
        <View testID="secondary-siblings">
          <View testID="secondary-ordinary" accessible accessibilityLabel="Secondary control" />
        </View>
      </PortalHost>
    </View>
  );
}

const includeHidden = { includeHiddenElements: true };
const mounted = (id: string) => screen.getByTestId(id, includeHidden);

async function mountScene(initial: Options = {}) {
  let state = initial;
  const result = await render(<Scene {...state} />);
  return async (update: Options) => {
    state = { ...state, ...update };
    await result.rerender(<Scene {...state} />);
    for (const id of ["first", "second"] as const) {
      if (update[id] === false) {
        await waitFor(() => expect(screen.queryByTestId(`${id}-popup`, includeHidden)).toBeNull());
      }
    }
  };
}

function expectManagedHidden(childId: string, hidden: boolean) {
  const wrapper = mounted(childId).parent;
  expect(wrapper).not.toBeNull();
  expect(wrapper?.props.accessibilityElementsHidden).toBe(hidden ? true : undefined);
  expect(wrapper?.props.importantForAccessibility).toBe(hidden ? "no-hide-descendants" : undefined);
}

function expectUnderlay(destination: Destination, hidden: boolean) {
  expectManagedHidden(`${destination}-siblings`, hidden);
  expect(isHiddenFromAccessibility(mounted(`${destination}-ordinary`))).toBe(hidden);
}

function expectPopup(id: Overlay, destination: Destination, hidden: boolean) {
  const portal = within(mounted(`${destination}-host`)).getByTestId(`${id}-portal`, includeHidden);
  expect(portal).toBe(mounted(`${id}-portal`));
  expectManagedHidden(`${id}-portal`, hidden);
  expect(isHiddenFromAccessibility(mounted(`${id}-popup`))).toBe(hidden);
  expect(isHiddenFromAccessibility(mounted(`${id}-close`))).toBe(hidden);
}

function expectCallerHidden(hidden: boolean, underlayHidden = false) {
  expect(mounted("ios-caller").props.accessibilityElementsHidden).toBe(hidden);
  expect(mounted("android-caller").props.importantForAccessibility).toBe(
    hidden ? "no-hide-descendants" : "yes",
  );
  for (const id of ["ios-child", "android-child"]) {
    expect(isHiddenFromAccessibility(mounted(id))).toBe(hidden || underlayHidden);
  }
}

describe("native modal sibling exposure", () => {
  it("single call", async () => {
    const update = await mountScene();
    const sibling = mounted("primary-ordinary");
    expectUnderlay("primary", false);
    await update({ first: true });
    expectUnderlay("primary", true);
    expectPopup("first", "primary", false);
    await update({ first: false });
    expectUnderlay("primary", false);
    expect(mounted("primary-ordinary")).toBe(sibling);
  });

  it("multiple calls", async () => {
    const update = await mountScene({ first: true });
    const first = mounted("first-popup");
    expectUnderlay("primary", true);
    expectPopup("first", "primary", false);
    await update({ second: true });
    expectPopup("first", "primary", true);
    expectPopup("second", "primary", false);
    await update({ second: false });
    expect(mounted("first-popup")).toBe(first);
    expectPopup("first", "primary", false);
    expectUnderlay("primary", true);
    await update({ first: false });
    expectUnderlay("primary", false);
  });

  it("out of order cleanup", async () => {
    const update = await mountScene({ first: true, secondIsDialog: true });
    expectUnderlay("primary", true);
    await update({ second: true });
    const first = mounted("first-popup");
    const second = mounted("second-popup");
    expectPopup("first", "primary", true);
    expectPopup("second", "primary", false);

    // Release the modal role through a public prop and leave the same target mounted.
    await update({ firstModal: false });
    expectPopup("first", "primary", true);
    expectPopup("second", "primary", false);
    expectUnderlay("primary", true);
    await update({ secondModal: false });
    expectPopup("first", "primary", false);
    expectPopup("second", "primary", false);
    expectUnderlay("primary", false);
    expect(mounted("first-popup")).toBe(first);
    expect(mounted("second-popup")).toBe(second);
  });

  it.each(["first", "second"] as const)(
    "keeps the underlay hidden until the last modal closes (%s closes first)",
    async (firstToClose) => {
      const update = await mountScene({ first: true });
      await update({ second: true });
      const last = firstToClose === "first" ? "second" : "first";
      expectUnderlay("primary", true);
      await update({ [firstToClose]: false });
      expectUnderlay("primary", true);
      expectPopup(last, "primary", false);
      await update({ [last]: false });
      expectUnderlay("primary", false);
    },
  );

  it("preserves externally owned accessibility hiding during overlapping modals", async () => {
    const update = await mountScene({ callerHidden: true, first: true });
    const callerChildren = [mounted("ios-child"), mounted("android-child")];
    await update({ second: true });
    expectUnderlay("primary", true);
    expectCallerHidden(true);
    await update({ first: false });
    expectUnderlay("primary", true);
    expectCallerHidden(true);
    await update({ second: false });
    expectUnderlay("primary", false);
    expectCallerHidden(true);
    expect([mounted("ios-child"), mounted("android-child")]).toEqual(callerChildren);
  });

  it("honors caller-owned accessibility hiding across separate modal lifetimes", async () => {
    const update = await mountScene({ first: true });
    expectCallerHidden(false, true);
    await update({ first: false });
    expectCallerHidden(false);
    await update({ callerHidden: true });
    await update({ first: true });
    await update({ first: false });
    expectUnderlay("primary", false);
    expectCallerHidden(true);
    await update({ callerHidden: false });
    await update({ first: true });
    expectCallerHidden(false, true);
    await update({ first: false });
    expectCallerHidden(false);
  });

  it("honors caller-owned accessibility hiding while a sibling destination holds a modal", async () => {
    const update = await mountScene({
      second: true,
      secondDestination: "secondary",
      callerHidden: true,
    });
    expectPopup("second", "secondary", false);
    expectUnderlay("secondary", true);
    expectUnderlay("primary", false);
    await update({ first: true });
    expectUnderlay("primary", true);
    await update({ first: false });
    expectUnderlay("primary", false);
    expectCallerHidden(true);

    await update({ callerHidden: false });
    await update({ first: true });
    expectUnderlay("primary", true);
    expectCallerHidden(false, true);
    await update({ first: false });
    expectUnderlay("primary", false);
    expectUnderlay("secondary", true);
    expectCallerHidden(false);
    expectPopup("second", "secondary", false);
    await update({ second: false });
    expectUnderlay("secondary", false);
  });
});
