import "#android-editor-hardware-fixture";
import * as React from "react";
import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Select } from "@rnbase-ui/react/select";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import {
  act,
  isHiddenFromAccessibility,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import { findNodeHandle, TextInput } from "react-native";
import { focusFixtureInput, nativePublicHost } from "#overlay-fixture";
import { registerSharedHelper } from "#shared-upstream";

const droppedMarkKey = require("#popup-dropped-mark-key") as { key: string; focusedTag: number };
const hidden = { includeHiddenElements: true };

type Fixture = {
  createComponent(props: {
    root: {
      defaultOpen: boolean;
      onOpenChange(open: boolean, details: { reason: string; event: Event }): void;
    };
    trigger: { "data-testid": string; delay?: number };
    popup: { "data-testid": string };
  }): React.ReactElement;
  render(element: React.ReactElement): Promise<unknown>;
  triggerMouseAction: "hover" | "click";
  alwaysMounted?: boolean | "only-after-open";
};

function registerNative({ createComponent, render, triggerMouseAction, alwaysMounted }: Fixture) {
  describe("Popup conformance", () => {
    describe("IME dismissal", () => {
      it("dismisses after a composition is dropped without compositionend", async () => {
        const changes = jest.fn();
        await render(
          createComponent({
            root: { defaultOpen: true, onOpenChange: changes },
            trigger: {
              "data-testid": "trigger",
              ...(triggerMouseAction === "hover" && { delay: 0 }),
            },
            popup: { "data-testid": "popup" },
          }),
        );
        const popup = screen.getByTestId("popup");
        const editor = within(popup).getByTestId("composing-editor");
        const blur = await focusFixtureInput(editor);
        try {
          const host = nativePublicHost(editor);
          const tag = findNodeHandle(host);
          expect(tag).toEqual(expect.any(Number));
          expect(TextInput.State.currentlyFocusedInput() === host).toBe(true);
          expect(popup).toBeVisible();
          expect(changes).not.toHaveBeenCalled();

          // Android dispatches to the closest bound ancestor of the focused editor.
          const ancestors: (typeof editor)[] = [];
          for (let node = editor.parent; node; node = node.parent) {
            if (
              node.props.testID === "hardware-scope" &&
              node.props.keyBindings?.includes("Escape")
            ) {
              ancestors.push(node);
            }
          }
          expect(ancestors).toHaveLength(1);
          const nativeEvent = { ...droppedMarkKey, focusedTag: tag };
          await act(() => ancestors[0]!.props.onHardwareKey({ nativeEvent }));
          expect(changes.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
            [false, "escape-key"],
          ]);
          expect(changes.mock.calls[0]![1].event).toBe(nativeEvent);
          await waitFor(() => {
            const closed = screen.queryByTestId("popup", hidden);
            if (alwaysMounted) {
              expect(closed && isHiddenFromAccessibility(closed)).toBe(true);
            } else {
              expect(closed).toBeNull();
            }
          });
        } finally {
          await blur();
        }
      });
    });
  });
}

for (const [part, components] of Object.entries({
  AlertDialog,
  Dialog,
  Menu,
  Popover,
  PreviewCard,
  Select,
  Tooltip,
})) {
  const folder = part.replace(/(\p{Ll})(\p{Lu})/gu, "$1-$2").toLowerCase();
  const Popup: React.ComponentType<React.PropsWithChildren> = components.Popup;
  function PopupWithEditor({ children, ...props }: React.PropsWithChildren) {
    return (
      <Popup {...props}>
        {children}
        <TextInput testID="composing-editor" />
      </Popup>
    );
  }
  registerSharedHelper(
    `src/${folder}/root/${part}Root.test.tsx`,
    "popupConformanceTests",
    { [part]: { ...components, Popup: PopupWithEditor } },
    { nativeOnly: true, nativeFile: "shared-popup-dropped-ime.native.test.tsx", registerNative },
  );
}
