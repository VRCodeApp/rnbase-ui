import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

const fabric = createPopupWindowHarness({
  getBoundingClientRect: () => [80, 48, 80, 48],
  viewFocus: true,
});
const { TextInput, View } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { AlertDialog } =
  require("@rnbase-ui/react/alert-dialog") as typeof import("@rnbase-ui/react/alert-dialog");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Toolbar } =
  require("@rnbase-ui/react/toolbar") as typeof import("@rnbase-ui/react/toolbar");

const directory = process.env.RNBASE_POPOVER_TOOLBAR_EXCHANGE;
const genericKeys = process.env.RNBASE_POPOVER_TOOLBAR_GENERIC_KEYS !== "0";
const surface = 1;
const cases = [
  { id: "210", title: "does not relay composite keys from the popup to the toolbar" },
  { id: "242", title: "keeps composite keys working inside the popup content" },
  { id: "inner", title: "keeps the nested Toolbar's directional navigation and caller veto" },
  { id: "ordinary", title: "keeps ordinary directional navigation in the outer Toolbar" },
  { id: "dialog-arrow", title: "keeps focus on a nonmodal Dialog opened from a Toolbar" },
  { id: "alert-arrow", title: "keeps focus on an AlertDialog opened from a Toolbar" },
  { id: "alert-return", title: "returns keyboard focus to the Toolbar button after Escape" },
  { id: "dialog-opt-out", title: "honors disabled initial focus inside a Toolbar" },
  { id: "dialog-editor", title: "keeps the caller's editor as the initial focus target" },
] as const;
type ID = (typeof cases)[number]["id"];
type Frame = {
  before: number;
  focus: number;
  focusClass: string | null;
  focusIdentity: number;
  focusAncestors: number[];
  focusTimeline: [string, number, number][];
  selection?: [number, number];
  text?: string;
  attachedTags: number[];
  hit: number;
  genericKeys: boolean;
  stockRightCandidate?: number;
  events: { tag: number; type: string; payload: { key?: string; target?: number } }[];
};
const observed = [
  "toolbar",
  "first",
  "trigger",
  "last",
  "popup",
  "inside",
  "editor",
  "inner-toolbar",
  "inner-first",
  "inner-last",
];
const find = (id: string) => fabric.find(surface, id);
const tag = (id: string) => find(id)?.tag;

function isDialogCase(id: ID) {
  return id.startsWith("dialog-") || id.startsWith("alert-");
}

function Fixture({
  id,
  show,
  veto,
  onChange,
  onKey,
}: {
  id: ID;
  show: boolean;
  veto: boolean;
  onChange: (record: string) => void;
  onKey: (host: string, key: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const editor = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  if (isDialogCase(id)) {
    const modal = id.startsWith("alert-");
    const parts = modal ? AlertDialog : Dialog;
    const keyboard = id === "alert-return";
    return (
      <View testID="surface" collapsable={false}>
        <PortalHost>
          <View testID="before" focusable />
          <Toolbar.Root data-testid="toolbar">
            <parts.Root
              {...(!modal && { modal: false })}
              onOpenChange={(value, details) => onChange(`${value}:${details.reason}`)}
            >
              <Toolbar.Button render={<parts.Trigger testID="trigger" />}>dialog</Toolbar.Button>
              <parts.Portal>
                {keyboard && <parts.Backdrop />}
                <parts.Popup
                  testID="popup"
                  initialFocus={
                    id === "dialog-opt-out" ? false : id === "dialog-editor" ? editor : undefined
                  }
                >
                  {id === "dialog-editor" && (
                    <TextInput
                      ref={editor}
                      testID="editor"
                      defaultValue="ab"
                      showSoftInputOnFocus={false}
                    />
                  )}
                  {keyboard && <parts.Title testID="title">title text</parts.Title>}
                </parts.Popup>
              </parts.Portal>
            </parts.Root>
            {!keyboard && <Toolbar.Button data-testid="last">empty</Toolbar.Button>}
          </Toolbar.Root>
        </PortalHost>
      </View>
    );
  }
  return (
    <View testID="surface" collapsable={false}>
      <PortalHost>
        <View testID="before" focusable />
        <Toolbar.Root
          data-testid="toolbar"
          onKeyDown={(event) => onKey("outer", event.nativeEvent.key)}
        >
          <Toolbar.Button data-testid="first">First</Toolbar.Button>
          {id === "ordinary" ? (
            <Toolbar.Button data-testid="trigger">Open</Toolbar.Button>
          ) : (
            <Popover.Root
              open={show && open}
              onOpenChange={(value, details) => {
                setOpen(value);
                onChange(`${value}:${details.reason}`);
              }}
            >
              <Toolbar.Button render={<Popover.Trigger testID="trigger" />}>Open</Toolbar.Button>
              {show && (
                <Popover.Portal>
                  <Popover.Positioner>
                    <Popover.Popup
                      testID="popup"
                      style={{ width: 80 }}
                      onKeyDown={(event) => onKey("popup", event.nativeEvent.key)}
                    >
                      {id === "210" ? (
                        <Button testID="inside">Inside</Button>
                      ) : id === "242" ? (
                        <TextInput testID="editor" defaultValue="ab" showSoftInputOnFocus={false} />
                      ) : (
                        <Toolbar.Root data-testid="inner-toolbar">
                          <Toolbar.Button
                            data-testid="inner-first"
                            onKeyDown={(event) => {
                              onKey("inner", event.nativeEvent.key);
                              if (veto) event.preventBaseUIHandler();
                            }}
                          >
                            Inner first
                          </Toolbar.Button>
                          <Toolbar.Button data-testid="inner-last">Inner last</Toolbar.Button>
                        </Toolbar.Root>
                      )}
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              )}
            </Popover.Root>
          )}
          <Toolbar.Button data-testid="last">Last</Toolbar.Button>
        </Toolbar.Root>
      </PortalHost>
    </View>
  );
}

function write(name: string, data: unknown) {
  const file = join(directory!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(data));
  renameSync(file + ".tmp", file);
}

async function read(name: string): Promise<Frame> {
  const file = join(directory!, name + ".json");
  const deadline = Date.now() + 100_000;
  while (!existsSync(file) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

jest.setTimeout(150_000);
beforeAll(() => {
  if (directory) write("scenarios", { ids: cases.map(({ id }) => id) });
});
afterEach(async () => {
  jest.restoreAllMocks();
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(directory ? test : test.skip).each(cases)("$title", async ({ id }) => {
  const trace: unknown[] = [];
  const changes: string[] = [];
  const keys: string[] = [];
  const issues: string[] = [];
  let step = 0;
  let nodes = new Map<number, PopupWindowNode>();
  const knownTags = new Set<number>();
  const frames = new Map<number, FrameRequestCallback>();
  let frameNumber = 0;
  jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((run) => {
    frames.set(++frameNumber, run);
    return frameNumber;
  });
  jest.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((id) => {
    if (id != null) frames.delete(id);
  });

  function check(label: string, assert: () => void) {
    try {
      assert();
    } catch (error) {
      issues.push(`${label}: ${String(error)}`);
    }
  }

  function render(show = true, veto = false) {
    return React.act(async () => {
      fabric.renderer.render(
        <Fixture
          id={id}
          show={show}
          veto={veto}
          onChange={(record) => changes.push(record)}
          onKey={(host, key) => keys.push(`${host}:${key}`)}
        />,
        surface,
        null,
        true,
      );
    });
  }

  async function packet(label: string, action?: string, target?: string, key?: string) {
    const previous = nodes;
    nodes = new Map();
    const tree = projectPopupWindow(find("surface")!, nodes, [
      "toolbarFocus",
      "popoverTriggerTag",
      "toolbarDialogTriggerTag",
    ]);
    const file = `${id}-${step++}`;
    const commands = takePopupFocusCommands(fabric, ["activateButton", "focusToolbarDialogPopup"]);
    const tags = Object.fromEntries(observed.map((name) => [name, tag(name)]));
    for (const value of Object.values(tags)) {
      if (value != null) knownTags.add(value);
    }
    write(file + "-send", {
      tree,
      commands,
      action,
      key,
      target: target && tag(target),
      trigger: tag("trigger"),
      observeTags: [...knownTags],
    });
    const result = await read(file + "-receive");
    await fabric.dispatchBatch(
      result.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    trace.push({ label, tags, commands, result, changes: [...changes], keys: [...keys] });
    return result;
  }

  async function settle(label: string) {
    let result = await packet(label);
    for (let i = 0; i < 4 && frames.size; i++) {
      const callbacks = [...frames.values()];
      frames.clear();
      await React.act(async () => callbacks.forEach((run) => run(performance.now())));
      result = await packet(label + " frame " + i);
    }
    return result;
  }

  async function press(key: string, label = key) {
    const down = await packet(label + " down", "key-down", undefined, key);
    const up = await packet(label + " up", "key-up");
    return { down, up, settled: await settle(label) };
  }

  function focused(result: Frame, host: string, label: string) {
    check(label, () => {
      expect(tag(host)).toBeDefined();
      expect(result.focus).toBe(tag(host));
    });
  }

  write(id + "-plan", { popoverToolbar: true, tracePopupFocus: true });
  try {
    await render();
    const mounted = await settle("mounted");
    check("the Window uses the requested stock RN key flags", () => {
      expect(mounted.genericKeys).toBe(genericKeys);
    });
    if (isDialogCase(id)) {
      const trigger = tag("trigger");
      const keyboard = id === "alert-return";
      check("the Dialog starts closed", () => {
        expect(trigger).toBeDefined();
        expect(find("popup")).toBeUndefined();
        expect(changes).toEqual([]);
      });
      if (keyboard) {
        await packet("focus before Toolbar", "focus", "before");
        focused((await press("Tab")).settled, "trigger", "Tab focuses the Toolbar trigger");
        check("entering the Toolbar keeps the Dialog closed", () => expect(changes).toEqual([]));
        await press("Enter");
      } else {
        const down = await packet("mouse presses trigger", "mouse-down", "trigger");
        const up = await packet("mouse releases trigger", "mouse-up", "trigger");
        check("both mouse phases hit the composed trigger", () => {
          expect(down.hit).toBe(trigger);
          expect(up.hit).toBe(trigger);
        });
      }
      const opened = await settle("Dialog opening focus");
      const popup = tag("popup");
      if (id === "dialog-opt-out" || id === "dialog-editor") {
        const owner = id === "dialog-opt-out" ? "trigger" : "editor";
        focused(opened, owner, "the caller controls initial focus");
        check("the Dialog stays open with the caller's focus policy", () => {
          expect(opened.attachedTags).toContain(popup);
          expect(changes).toEqual(["true:trigger-press"]);
        });
        expect(issues).toEqual([]);
        return;
      }
      focused(opened, "popup", "the stock Window focuses the Dialog popup");
      check("the same public trigger opens the portalled Dialog once", () => {
        expect(changes).toEqual(["true:trigger-press"]);
        expect(opened.attachedTags).toContain(popup);
        expect(opened.focusAncestors).not.toContain(tag("toolbar"));
        expect(opened.focusIdentity).not.toBe(0);
      });
      if (keyboard) {
        check("Enter displays the AlertDialog title", () => expect(find("title")).toBeDefined());
        const closed = (await press("Escape")).settled;
        focused(closed, "trigger", "Escape restores the original Toolbar trigger");
        check("the Dialog closes once and its title leaves the tree", () => {
          expect(tag("trigger")).toBe(trigger);
          expect(changes).toEqual(["true:trigger-press", "false:escape-key"]);
          expect(find("title")).toBeUndefined();
          expect(closed.attachedTags).not.toContain(popup);
        });
      } else {
        const arrow = await press("ArrowRight");
        check("the same popup keeps focus through both phases of ArrowRight", () => {
          expect(arrow.down.before).toBe(popup);
          expect(arrow.down.stockRightCandidate).toBe(tag("last"));
          expect(tag("last")).toBeDefined();
          for (const result of [arrow.down, arrow.up, arrow.settled]) {
            expect(result.focus).toBe(popup);
            expect(result.focusIdentity).toBe(opened.focusIdentity);
            expect(result.focusTimeline.some((phase) => phase[2] === tag("last"))).toBe(false);
          }
          expect(changes).toEqual(["true:trigger-press"]);
        });
      }
      expect(issues).toEqual([]);
      return;
    }
    if (id !== "242") {
      await packet("before Toolbar", "focus", "before");
      focused((await press("Tab")).settled, "first", "stock Tab enters First");
      focused((await press("ArrowRight")).settled, "trigger", "First navigates to Open");
    }
    if (id === "ordinary") {
      focused((await press("ArrowRight")).settled, "last", "ordinary Toolbar reaches Last");
    } else {
      if (id === "242") {
        const down = await packet("mouse presses Open", "mouse-down", "trigger");
        const up = await packet("mouse releases Open", "mouse-up", "trigger");
        check("Window mouse input hits the public Open host", () => {
          expect(down.hit).toBe(tag("trigger"));
          expect(up.hit).toBe(tag("trigger"));
        });
      } else {
        await press("Enter");
      }
      const initial = await settle("default initial focus");
      const inside = id === "210" ? "inside" : id === "242" ? "editor" : "inner-first";
      focused(initial, inside, "the Window focused the default popup child");
      check("real portal leaves the native outer Toolbar ancestry", () => {
        expect(initial.focusAncestors).toContain(tag("popup"));
        expect(initial.focusAncestors).not.toContain(tag("toolbar"));
      });
      check("the popup opens once through the public trigger", () => {
        expect(changes).toEqual(["true:trigger-press"]);
      });
      const openedHost = tag("popup");
      const originalInside = tag(inside);
      const previousKeyCount = keys.filter((key) => key.startsWith("outer:")).length;
      const priorFocusPolicy = (find("toolbar")?.props as { toolbarFocus?: unknown } | undefined)
        ?.toolbarFocus;
      if (id === "242") {
        const selection = await packet("put caret at zero", "selection-start", "editor");
        check("stock editor starts with intact text and offset zero", () => {
          expect(selection.selection).toEqual([0, 0]);
          expect(selection.text).toBe("ab");
        });
      }
      const arrow = await press("ArrowRight", "right arrow in the portal");
      const expected = id === "inner" ? "inner-last" : inside;
      focused(arrow.settled, expected, "right arrow keeps focus in the portal");
      check("the stock arrow starts at the focused native child", () => {
        expect(arrow.down.before).toBe(originalInside);
        expect(initial.focusClass).toBe(id === "242" ? "ReactEditText" : "ReactViewGroup");
      });
      if (id === "210") {
        check("Android's ordinary directional search still finds the outer Last host", () => {
          expect(arrow.down.stockRightCandidate).toBe(tag("last"));
        });
      }
      check("the outer Toolbar cannot receive the popup arrow or change its active item", () => {
        expect(keys.filter((key) => key.startsWith("outer:"))).toHaveLength(previousKeyCount);
        const currentPolicy = (find("toolbar")?.props as { toolbarFocus?: unknown } | undefined)
          ?.toolbarFocus;
        expect(priorFocusPolicy).toBeDefined();
        expect(currentPolicy).toEqual(priorFocusPolicy);
        expect(arrow.down.focusTimeline.some((phase) => phase[2] === tag("last"))).toBe(false);
        expect(arrow.up.focusTimeline.some((phase) => phase[2] === tag("last"))).toBe(false);
        expect(changes).toEqual(["true:trigger-press"]);
      });
      if (genericKeys) {
        check("the stock popup key targets the committed native leaf", () => {
          expect(arrow.down.events).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                tag: originalInside,
                type: "topKeyDown",
                payload: expect.objectContaining({ key: "ArrowRight", target: originalInside }),
              }),
            ]),
          );
        });
      }
      if (id === "242") {
        check("stock caret advances to one on the same editor", () => {
          expect(arrow.settled.selection).toEqual([1, 1]);
          expect(arrow.settled.text).toBe("ab");
        });
      }
      if (id === "inner") {
        focused((await press("ArrowLeft")).settled, "inner-first", "nested Toolbar reverses");
      }
      await render(true, id === "inner");
      const retained = await settle("rerender open");
      focused(retained, inside, "same native child after rerender");
      check("popup and its child retain committed identity", () => {
        expect(tag("popup")).toBe(openedHost);
        expect(tag(inside)).toBe(originalInside);
        if (id === "242") expect(retained.selection).toEqual([1, 1]);
      });
      if (id !== "242") {
        const beforeArrow = keys.length;
        const afterRerender = await press("ArrowRight", "right arrow after rerender");
        focused(
          afterRerender.settled,
          inside,
          "rerender keeps isolation and honors the inner veto",
        );
        if (id === "inner") {
          check("the retained inner item receives the caller veto", () => {
            expect(keys.slice(beforeArrow)).toContain("inner:ArrowRight");
          });
        }
      }
      await render(false);
      const unmounted = await settle("unmount popup");
      check("popup host is removed from the Window", () => {
        expect(find("popup")).toBeUndefined();
        expect(unmounted.attachedTags).not.toContain(openedHost);
        expect(unmounted.attachedTags).not.toContain(originalInside);
      });
      await packet("return to Open", "focus", "trigger");
      focused(
        (await press("ArrowRight")).settled,
        "last",
        "the outer Toolbar resumes after unmount",
      );
    }
  } finally {
    write(`${id}-${step}-send`, { action: "done" });
    write(id + "-observations", { trace, issues });
  }
  expect(issues).toEqual([]);
});
