import {
  deliverCapturedMenuTab,
  focusMenuHost,
  observeMenuHost,
  pressMenuPointer,
  readMenuTabCommit,
  renderMenuKeyboard,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { act, render, screen } from "@testing-library/react-native";

const fs = require("node:fs");
const path = require("node:path");
const capturedKeys = require("#controlled-trigger-order-keys");
const exchange = process.env.RNBASE_TRIGGER_ORDER_EXCHANGE;
const phase = process.env.RNBASE_TRIGGER_ORDER_PHASE;
const changes = ["disabled", "tabIndex", "hidden", "removed", "inserted", "reordered"] as const;

describe.each([
  { name: "Menu", Family: Menu, Inside: Menu.Item },
  { name: "Popover", Family: Popover, Inside: Button },
])("useTriggerFocusGuards › $name", ({ name, Family, Inside }) => {
  describe.each(["forward", "backward"])("tabbing %s", (direction) => {
    it.each(changes)(
      "uses the current tab order when an adjacent control is %s during close",
      verifyChange,
    );
    it("resolves the neighbor after closing disables the trigger", () =>
      verifyChange("trigger-disabled"));

    async function verifyChange(change: (typeof changes)[number] | "trigger-disabled") {
      const removesCandidate = change === "removed" || change === "trigger-disabled";
      const retainExit = change === "trigger-disabled" && direction === "forward";
      const actions = React.createRef<Menu.Root.Actions & Popover.Root.Actions>();
      const accept = jest.fn();
      let veto = false;
      function Fixture() {
        const [open, setOpen] = React.useState(false);
        const [disableTrigger, setDisableTrigger] = React.useState(false);
        const target = (
          <Button
            key="target"
            ref={observeMenuHost("target")}
            data-test-menu-host="target"
            testID="target"
          >
            Target
          </Button>
        );
        const candidate = (
          <Button
            key="candidate"
            ref={observeMenuHost("candidate")}
            data-test-menu-host="candidate"
            testID="candidate"
            disabled={change === "disabled" && !open}
            tabIndex={change === "tabIndex" && !open ? -1 : 0}
            hidden={change === "hidden" && !open}
          >
            Candidate
          </Button>
        );
        let controls: React.ReactNode[];
        if (change === "inserted") controls = [!open && target, candidate];
        else if (change === "reordered")
          controls = open ? [candidate, target] : [target, candidate];
        else controls = [removesCandidate && !open ? null : candidate, target];
        return (
          <View>
            {direction === "backward" && controls.reverse()}
            <Family.Root
              actionsRef={actions}
              modal={false}
              open={open}
              onOpenChange={(next, details) => {
                if (!next) {
                  accept(details.reason);
                  if (veto) {
                    details.cancel();
                    return;
                  }
                }
                if (!next && change === "trigger-disabled") {
                  if (retainExit) details.preventUnmountOnClose();
                  setDisableTrigger(true);
                }
                setOpen(next);
              }}
            >
              <Family.Trigger
                ref={observeMenuHost("trigger")}
                data-test-menu-host="trigger"
                testID="trigger"
                disabled={disableTrigger}
                tabIndex={-1}
              >
                Toggle
              </Family.Trigger>
              <Family.Portal>
                <Family.Positioner data-test-collection-positioner="">
                  <Family.Popup
                    ref={observeMenuHost("popup")}
                    data-test-menu-host="popup"
                    testID="popup"
                  >
                    <Inside
                      ref={observeMenuHost("inside")}
                      data-test-menu-host="inside"
                      testID="inside"
                    >
                      Inside
                    </Inside>
                  </Family.Popup>
                </Family.Positioner>
              </Family.Portal>
            </Family.Root>
            {direction === "forward" && controls}
          </View>
        );
      }

      await renderMenuKeyboard(render, <Fixture />, {
        observeContainment: true,
        deliverFocusTransitions: true,
        captureTabCommands: true,
      });
      const trigger = screen.getByTestId("trigger");
      await pressMenuPointer(trigger, true);
      const origin = direction === "backward" ? trigger : await screen.findByTestId("inside");
      await focusMenuHost(origin);
      const initial = readMenuTabCommit();
      expect(trigger.props.accessibilityState.expanded).toBe(true);
      expect(initial.popover).toEqual([]);
      expect(initial.controlled).toEqual(initial.popup);
      expect(initial.controlled).toEqual([
        expect.objectContaining({ backwardOnly: name === "Menu" }),
      ]);
      expect(initial.hosts.find(({ id }) => id === "candidate")).toMatchObject({
        accessible: true,
        focusable: true,
      });
      const file = `${name}-${direction}-${change}.json`;
      if (phase === "open") {
        fs.writeFileSync(
          path.join(exchange, "open", file),
          JSON.stringify({ name, direction, change, ...initial }),
        );
        return;
      }
      const native = exchange
        ? JSON.parse(fs.readFileSync(path.join(exchange, "key", file), "utf8"))
        : null;
      if (native?.payload) {
        const recorded: typeof initial = JSON.parse(
          fs.readFileSync(path.join(exchange, "open", file), "utf8"),
        );
        const tag = (oldTag: number) => {
          const id = recorded.hosts.find((host) => host.tag === oldTag)?.id;
          const newTag = initial.hosts.find((host) => host.id === id)?.tag;
          if (newTag === undefined)
            throw new Error(`No committed renderer host for Android tag ${oldTag}`);
          return newTag;
        };
        const binding = native.payload.popoverTabBinding;
        await deliverCapturedMenuTab({
          ...native.payload,
          focusedTag: tag(native.payload.focusedTag),
          menuTabTarget: tag(native.payload.menuTabTarget),
          ...(binding !== undefined && {
            popoverTabBinding: initial.controlled.find(({ popupTag, triggerTag }) => {
              const entry = recorded.controlled.find(({ id }) => id === binding);
              return (
                entry && popupTag === tag(entry.popupTag) && triggerTag === tag(entry.triggerTag)
              );
            })?.id,
          }),
        });
      } else if (native?.focus) {
        await focusMenuHost(screen.getByTestId(native.focus));
      } else if (!exchange) {
        // Replay the JVM's key event using the tags from this renderer instance.
        const { source, beforeClose, controlled, event } = capturedKeys[`${name}-${direction}`];
        const payload = {
          ...event,
          focusedTag: initial.hosts.find(({ id }) => id === source)?.tag,
          menuTabTarget: initial.hosts.find(({ id }) => id === beforeClose)?.tag,
          ...(controlled && { popoverTabBinding: initial.controlled[0].id }),
        };
        if (change === "disabled") {
          veto = true;
          await deliverCapturedMenuTab(payload);
          expect(accept.mock.calls).toEqual([["focus-out"]]);
          expect(readMenuTabCommit().commands).toHaveLength(0);
          expect(trigger.props.accessibilityState.expanded).toBe(true);
          accept.mockClear();
          veto = false;
        }
        await deliverCapturedMenuTab(payload);
      }
      await act(async () => new Promise((resolve) => setTimeout(resolve, 64)));
      if (retainExit) {
        expect(screen.getByTestId("inside", { includeHiddenElements: true })).toBeTruthy();
        await act(() => actions.current?.unmount());
      }
      const committed = readMenuTabCommit();
      if (exchange)
        fs.writeFileSync(
          path.join(exchange, "close", file),
          JSON.stringify({
            ...committed,
            initial: { name, direction, change, ...initial },
            accepted: accept.mock.calls,
          }),
        );
      expect(accept.mock.calls).toEqual([["focus-out"]]);
      expect(trigger.props.accessibilityState.expanded).toBe(false);
      expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull();
      expect(committed.commands).toHaveLength(1);
      const [{ commit }] = committed.commands;
      const closedCandidate = commit.hosts.find(({ id }) => id === "candidate");
      const initialCandidate = initial.hosts.find(({ id }) => id === "candidate");
      const initialTarget = initial.hosts.find(({ id }) => id === "target");
      const closedTarget = commit.hosts.find(({ id }) => id === "target");
      const ordered = commit.hosts
        .filter(({ id }) => id !== "inside" && id !== "popup")
        .map(({ id }) => id);
      const expected = removesCandidate
        ? ["trigger", "target"]
        : change === "inserted" || change === "reordered"
          ? ["trigger", "target", "candidate"]
          : ["trigger", "candidate", "target"];
      expect(ordered).toEqual(direction === "backward" ? expected.reverse() : expected);
      if (change === "inserted") expect(initialTarget).toBeUndefined();
      else expect(closedTarget?.tag).toBe(initialTarget?.tag);
      if (!removesCandidate) expect(closedCandidate?.tag).toBe(initialCandidate?.tag);
      if (change === "trigger-disabled") {
        expect(commit.hosts.find(({ id }) => id === "trigger")?.disabled).toBe(true);
        expect(closedCandidate).toBeUndefined();
      }
      if (change === "disabled") expect(closedCandidate?.disabled).toBe(true);
      if (change === "tabIndex") {
        expect(closedCandidate).toMatchObject({ accessible: true, focusable: false });
        expect(commit.excluded).toContain(closedCandidate?.tag);
      }
      if (change === "hidden") expect(closedCandidate?.display).toBe("none");
    }
  });
});
