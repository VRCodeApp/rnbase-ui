// Install the Android view-manager boundary before loading the public package.
import {
  focusMenuHost,
  observeMenuHost,
  pressMenuKeys,
  pressMenuPointer,
  renderMenuKeyboard,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { View } from "react-native";

type PopupState = Pick<Menu.Popup.State, "open" | "transitionStatus">;
type Case = {
  controlled: boolean;
  keepMounted: boolean;
  defaultOpen: boolean;
  ancestorContainer: boolean;
};

const { transitionRows } = jest.requireActual<{
  transitionRows: () => Case[];
}>("#menu-transition-cases");

const hidden = { includeHiddenElements: true };
const popupId = "transition-popup";
const openIdle = { open: true, transitionStatus: undefined };
const openStarting = { open: true, transitionStatus: "starting" };
const closedIdle = { open: false, transitionStatus: undefined };
const closedEnding = { open: false, transitionStatus: "ending" };

function TrackedPopup({
  state: { open, transitionStatus },
  sample,
  ...props
}: React.ComponentProps<typeof View> & {
  state: PopupState;
  sample: (state: PopupState) => void;
}) {
  React.useLayoutEffect(() => sample({ open, transitionStatus }), [open, transitionStatus, sample]);
  return <View {...props} />;
}

describe("Menu popup transition state", () => {
  it.each(transitionRows())(
    "starts each opening once (controlled=$controlled, keepMounted=$keepMounted, defaultOpen=$defaultOpen, ancestorContainer=$ancestorContainer)",
    async ({ controlled, keepMounted, defaultOpen, ancestorContainer }) => {
      const states: PopupState[] = [];
      function sample(state: PopupState) {
        const previous = states.at(-1);
        if (
          previous?.open !== state.open ||
          previous?.transitionStatus !== state.transitionStatus
        ) {
          states.push(state);
        }
      }

      const completed = jest.fn<void, [boolean]>();
      const changes = jest.fn<void, [boolean, Menu.Root.ChangeEventReason]>();
      const actions = React.createRef<Menu.Root.Actions>();
      let finishEnter: (() => void) | undefined;
      const stopEnter = jest.fn();
      const enter = jest.fn((finish: () => void) => {
        finishEnter = finish;
        return stopEnter;
      });

      function Fixture() {
        const [open, setOpen] = React.useState(defaultOpen);
        const ancestor = React.useRef<React.ComponentRef<typeof PortalHost>>(null);
        return (
          <PortalHost ref={ancestor} testID="ancestor-host">
            <PortalHost testID="nearest-host">
              <Menu.Root
                open={controlled ? open : undefined}
                defaultOpen={defaultOpen}
                actionsRef={actions}
                onOpenChange={(next, details) => {
                  changes(next, details.reason);
                  if (!next) details.preventUnmountOnClose();
                  if (controlled) setOpen(next);
                }}
                onOpenChangeComplete={completed}
              >
                <Menu.Trigger
                  ref={observeMenuHost("transition-trigger")}
                  data-test-menu-host="transition-trigger"
                >
                  Toggle
                </Menu.Trigger>
                <Menu.Portal
                  container={ancestorContainer ? ancestor : undefined}
                  keepMounted={keepMounted}
                  testID="transition-portal"
                >
                  <Menu.Positioner
                    testID="transition-positioner"
                    side="bottom"
                    align="start"
                    data-test-collection-positioner=""
                  >
                    <Menu.Popup
                      ref={observeMenuHost(popupId)}
                      data-test-menu-host={popupId}
                      testID={popupId}
                      onEnter={enter}
                      render={(props, state) => (
                        <TrackedPopup {...props} state={state} sample={sample} />
                      )}
                    >
                      <Menu.Item>Item</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            </PortalHost>
          </PortalHost>
        );
      }

      const fixture = await renderMenuKeyboard(render, <Fixture />, {
        deliverFocusTransitions: true,
      });
      const trigger = screen.getByRole("button", { name: "Toggle" });
      const expectedChanges: [boolean, Menu.Root.ChangeEventReason][] = [];
      // The uncontrolled store commits the closed state before its deferred ending phase.
      const closingStates = controlled ? [closedEnding] : [closedIdle, closedEnding];
      let expectedEntries = 0;

      function expectDestination() {
        const portal = screen.getByTestId("transition-portal");
        expect(screen.getByTestId("ancestor-host")).toContainElement(portal);
        const nearest = screen.getByTestId("nearest-host");
        if (ancestorContainer) expect(nearest).not.toContainElement(portal);
        else expect(nearest).toContainElement(portal);
      }

      async function expectMeasuredPopup() {
        await waitFor(() =>
          expect(screen.getByTestId("transition-positioner")).toHaveStyle({ left: 40, top: 112 }),
        );
        expect(screen.getByTestId(popupId)).toHaveProp("role", "menu");
        expectDestination();
      }

      async function pressTrigger() {
        await pressMenuPointer(trigger);
        await fixture.layoutNewPositioners();
        expectedChanges.push([true, "trigger-press"]);
        expect(changes.mock.calls).toEqual(expectedChanges);
        await expectMeasuredPopup();
      }

      async function openMenu() {
        states.length = 0;
        completed.mockClear();
        finishEnter = undefined;
        await pressTrigger();
        expectedEntries += 1;
        await waitFor(() =>
          expect(states.filter((state) => state.open)).toEqual([openStarting, openIdle]),
        );
        expect(enter).toHaveBeenCalledTimes(expectedEntries);
        expect(completed).not.toHaveBeenCalled();
        expect(finishEnter).toEqual(expect.any(Function));
        await act(() => finishEnter?.());
        expect(completed.mock.calls).toEqual([[true]]);
      }

      async function beginClosing() {
        states.length = 0;
        completed.mockClear();
        const popup = screen.getByTestId(popupId);
        await focusMenuHost(popup);
        await pressMenuKeys("{Escape}");
        expectedChanges.push([false, "escape-key"]);
        expect(changes.mock.calls).toEqual(expectedChanges);
        await waitFor(() => expect(states).toEqual(closingStates));
        expect(screen.getByTestId(popupId, hidden)).toBe(popup);
        expect(completed).not.toHaveBeenCalled();
        return popup;
      }

      async function closeAndReopen() {
        const popup = await beginClosing();
        const unmount = actions.current?.unmount;
        expect(unmount).toEqual(expect.any(Function));
        await act(() => unmount?.());
        await waitFor(() => expect(completed.mock.calls).toEqual([[false]]));
        if (keepMounted) {
          expect(screen.getByTestId(popupId, hidden)).toBe(popup);
          expect(screen.queryByTestId(popupId)).toBeNull();
          expect(states).toEqual([...closingStates, closedIdle]);
        } else {
          expect(screen.queryByTestId(popupId, hidden)).toBeNull();
          expect(states).toEqual(closingStates);
        }
        await openMenu();
      }

      if (defaultOpen) {
        await waitFor(() => expect(completed.mock.calls).toEqual([[true]]));
        expect(states).toEqual([openIdle]);
        expect(enter).not.toHaveBeenCalled();
        expect(changes).not.toHaveBeenCalled();
        await expectMeasuredPopup();
      } else {
        if (keepMounted) expect(states).toEqual([closedIdle]);
        else expect(states).toEqual([]);
        await openMenu();
      }

      await closeAndReopen();
      if (defaultOpen && keepMounted) await closeAndReopen();

      const popup = await beginClosing();
      states.length = 0;
      await pressTrigger();
      await waitFor(() => expect(completed.mock.calls).toEqual([[true]]));
      expect(screen.getByTestId(popupId)).toBe(popup);
      expect(states).toEqual([{ open: true, transitionStatus: "ending" }, openIdle]);
      expect(enter).toHaveBeenCalledTimes(defaultOpen && !keepMounted ? 1 : 2);
      expect(changes).toHaveBeenCalledTimes(defaultOpen ? (keepMounted ? 6 : 4) : 5);
      expect(stopEnter).not.toHaveBeenCalled();
    },
  );
});
