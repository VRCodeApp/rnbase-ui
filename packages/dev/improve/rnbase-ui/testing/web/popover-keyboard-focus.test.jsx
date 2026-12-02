import * as React from "react";
import { act, createRenderer, fireEvent, screen } from "@mui/internal-test-utils";
import { Popover } from "@base-ui/react/popover";

const renderer = createRenderer();
const isJSDOM = process.env.VITEST_ENV === "jsdom";

function holdFrames() {
  const pending = new Map();
  let nextId = 0;
  const request = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    const id = ++nextId;
    pending.set(id, callback);
    return id;
  });
  const cancel = vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
    pending.delete(id);
  });
  return {
    async flush() {
      const callbacks = [...pending.values()];
      pending.clear();
      await act(async () => {
        for (const callback of callbacks) callback(performance.now());
      });
    },
    restore() {
      request.mockRestore();
      cancel.mockRestore();
    },
  };
}

function Scenario({
  chooseInitial,
  onOpenChange,
  onKeyDown,
  onKeyUp,
  autofocus = false,
  native = false,
}) {
  const first = React.useRef(null);
  const second = React.useRef(null);
  const outside = React.useRef(null);
  return (
    <div>
      <button ref={outside} data-testid="ordinary-outside">
        Outside
      </button>
      <Popover.Root onOpenChange={onOpenChange}>
        <Popover.Trigger
          render={native ? undefined : <div />}
          nativeButton={native}
          data-testid="div-trigger"
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
        >
          Toggle
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup
              data-testid="keyboard-popup"
              initialFocus={
                chooseInitial &&
                ((method) => chooseInitial(method, first.current, second.current, outside.current))
              }
            >
              <button ref={first} data-testid="first">
                First
              </button>
              <button ref={second} autoFocus={autofocus} data-testid="second">
                Second
              </button>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
        <button data-testid="other-button">After</button>
      </Popover.Root>
    </div>
  );
}

async function prepareKeyboard() {
  const trigger = screen.getByTestId("div-trigger");
  await act(async () => trigger.focus());
  // oxlint-disable-next-line vite-plus/prefer-vite-plus-imports -- Use browser commands from the frozen Vitest runtime.
  const browserUser = isJSDOM ? null : (await import("vitest/browser")).userEvent;
  const user = browserUser && {
    keyboard: (keys) => act(async () => browserUser.keyboard(keys)),
    tab: (options) => act(async () => browserUser.tab(options)),
  };
  return { trigger, user };
}

it.each([
  ["custom div", "Enter", false, "first", false, "second", "first"],
  ["custom div", "Space", false, "second", true, "first", "second"],
  ["native button", "Enter", true, "first", false, "second", "first"],
  ["native button", "Space", true, "second", true, "first", "second"],
])(
  "%s focuses the declared target after %s and follows native Tab order",
  async (_host, key, native, initial, shift, next, back) => {
    const initialFocus = vi.fn((_method, first, second) => (initial === "first" ? first : second));
    const openChange = vi.fn();
    renderer.render(
      <Scenario native={native} chooseInitial={initialFocus} onOpenChange={openChange} />,
    );
    const { trigger, user } = await prepareKeyboard();
    const frames = holdFrames();
    const tabs = [];
    function recordTab(event) {
      if (event.key === "Tab")
        tabs.push([event.target.getAttribute("data-testid"), event.shiftKey, event.isTrusted]);
    }
    document.addEventListener("keydown", recordTab, true);
    try {
      if (user && key === "Space") {
        await user.keyboard("[Space>]");
        expect(screen.queryByTestId("keyboard-popup")).toBeNull();
        expect(trigger).toHaveFocus();
        await user.keyboard("[/Space]");
      } else if (user) {
        await user.keyboard("[Enter]");
      } else {
        const value = key === "Space" ? " " : key;
        fireEvent.keyDown(trigger, { key: value });
        if (key === "Space") expect(screen.queryByTestId("keyboard-popup")).toBeNull();
        fireEvent.keyUp(trigger, { key: value });
        if (native) fireEvent.click(trigger, { detail: 0 });
      }
      await act(async () => {});

      expect(openChange).toHaveBeenCalledTimes(1);
      expect(openChange.mock.calls[0][0]).toBe(true);
      expect(openChange.mock.calls[0][1]).toEqual(
        expect.objectContaining({
          reason: "trigger-press",
          event: expect.objectContaining({
            type: "click",
            detail: 0,
            isTrusted: Boolean(user && native),
          }),
        }),
      );
      expect(initialFocus.mock.calls[0][0]).toBe("keyboard");
      if (user) {
        const focus = () => document.activeElement.getAttribute("data-testid");
        const focused = [focus()];
        await user.tab({ shift });
        focused.push(focus());
        await user.tab({ shift: !shift });
        focused.push(focus());
        if (initial === "first") {
          await user.tab({ shift: true });
          focused.push(focus());
        }
        expect({ focused, tabs }).toEqual({
          focused: [initial, next, back, ...(initial === "first" ? ["div-trigger"] : [])],
          tabs: [
            [initial, shift, true],
            [next, !shift, true],
            ...(initial === "first" ? [[back, true, true]] : []),
          ],
        });
      } else {
        expect(screen.getByTestId(initial)).toHaveFocus();
      }
    } finally {
      document.removeEventListener("keydown", recordTab, true);
      await frames.flush();
      frames.restore();
    }
  },
);

it("leaves focus with the element selected by the caller during a keyboard open", async () => {
  renderer.render(
    <Scenario
      chooseInitial={(_method, first, _second, outside) => {
        outside.focus();
        return first;
      }}
    />,
  );
  const { trigger, user } = await prepareKeyboard();
  const frames = holdFrames();
  try {
    if (user) await user.keyboard("[Enter]");
    else fireEvent.keyDown(trigger, { key: "Enter" });
    await act(async () => {});
    expect(screen.getByTestId("ordinary-outside")).toHaveFocus();
    await frames.flush();
    expect(screen.getByTestId("ordinary-outside")).toHaveFocus();
  } finally {
    await frames.flush();
    frames.restore();
  }
});

it("honors a child's autofocus and an explicitly disabled initial focus", async () => {
  const { rerender } = renderer.render(<Scenario autofocus />);
  const { trigger, user } = await prepareKeyboard();
  const frames = holdFrames();
  const enter = () =>
    user ? user.keyboard("[Enter]") : fireEvent.keyDown(trigger, { key: "Enter" });
  try {
    await enter();
    await act(async () => {});
    expect(screen.getByTestId("second")).toHaveFocus();
    await frames.flush();
    expect(screen.getByTestId("second")).toHaveFocus();
    await act(async () => rerender(<Scenario key="disabled" chooseInitial={() => false} />));
    const newTrigger = screen.getByTestId("div-trigger");
    await act(async () => newTrigger.focus());
    if (user) await user.keyboard("[Enter]");
    else fireEvent.keyDown(newTrigger, { key: "Enter" });
    await act(async () => {});
    await frames.flush();
    expect(newTrigger).toHaveFocus();
  } finally {
    await frames.flush();
    frames.restore();
  }
});

it.each([false, true])(
  "focuses on programmatic click and respects prevented keyboard activation (native: %s)",
  async (native) => {
    const prevent = (event) => event.preventDefault();
    renderer.render(<Scenario native={native} onKeyDown={prevent} onKeyUp={prevent} />);
    const { trigger, user } = await prepareKeyboard();
    const frames = holdFrames();
    try {
      if (user) {
        await user.keyboard("[Enter]");
        await user.keyboard("[Space]");
      } else {
        fireEvent.keyDown(trigger, { key: "Enter" });
        fireEvent.keyDown(trigger, { key: " " });
        fireEvent.keyUp(trigger, { key: " " });
      }
      expect(screen.queryByTestId("keyboard-popup")).toBeNull();
      await act(async () => trigger.click());
      expect(screen.queryByTestId("keyboard-popup")).not.toBeNull();
      await frames.flush();
      expect(screen.getByTestId("first")).toHaveFocus();
    } finally {
      await frames.flush();
      frames.restore();
    }
  },
);

it("allows a programmatic click to move focus from a previously focused control", async () => {
  renderer.render(<Scenario />);
  const outside = screen.getByTestId("ordinary-outside");
  const trigger = screen.getByTestId("div-trigger");
  const frames = holdFrames();
  try {
    await act(async () => {
      outside.focus();
      trigger.click();
    });
    expect(outside).toHaveFocus();
    await frames.flush();
    expect(screen.getByTestId("first")).toHaveFocus();
  } finally {
    await frames.flush();
    frames.restore();
  }
});
