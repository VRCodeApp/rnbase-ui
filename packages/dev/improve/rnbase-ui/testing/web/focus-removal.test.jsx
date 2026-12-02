import * as React from "react";
import { flushSync } from "react-dom";
import { act, createRenderer, fireEvent, screen, waitFor } from "@mui/internal-test-utils";
import { Dialog } from "@base-ui/react/dialog";
import { Popover } from "@base-ui/react/popover";

const renderer = createRenderer();

function Fixture({ overlay = Dialog, moveFocus = false, open, onOpenChange, skipInitialFocus }) {
  const [showChild, setShowChild] = React.useState(true);
  const child = React.useRef(null);
  const outside = React.useRef(null);
  const Positioner = overlay.Positioner ?? React.Fragment;

  function removeChild() {
    if (moveFocus) {
      flushSync(() => setShowChild(false));
      outside.current.focus();
    } else {
      setShowChild(false);
    }
  }

  return (
    <>
      <button ref={outside} data-testid="outside">
        Outside
      </button>
      <overlay.Root
        defaultOpen={open === undefined}
        open={open}
        modal="trap-focus"
        onOpenChange={onOpenChange}
      >
        <overlay.Portal keepMounted={open !== undefined}>
          <Positioner>
            <overlay.Popup
              data-testid="popup"
              initialFocus={skipInitialFocus ? false : child}
              finalFocus={false}
            >
              {showChild && (
                <div>
                  <button ref={child} onPointerDown={removeChild}>
                    Remove child
                  </button>
                </div>
              )}
            </overlay.Popup>
          </Positioner>
        </overlay.Portal>
      </overlay.Root>
    </>
  );
}

async function removeFocusedChild() {
  const child = screen.getByText("Remove child");
  await waitFor(() => expect(child).toHaveFocus());
  await act(async () => {
    fireEvent.pointerDown(child);
  });
  expect(child.isConnected).toBe(false);
}

it.each([
  ["Dialog", Dialog],
  ["Popover", Popover],
])("%s recovers focus when the focused child's ancestor is removed", async (_name, overlay) => {
  const onOpenChange = vi.fn();
  const { user } = renderer.render(<Fixture overlay={overlay} onOpenChange={onOpenChange} />);
  await removeFocusedChild();

  expect(onOpenChange).not.toHaveBeenCalled();
  expect.soft(screen.getByTestId("popup")).toHaveFocus();
  await user.click(document.body);

  await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(
    false,
    expect.objectContaining({ reason: "outside-press" }),
  );
});

it("keeps focus moved by the caller after removing a focused child", async () => {
  const onOpenChange = vi.fn();
  renderer.render(<Fixture moveFocus onOpenChange={onOpenChange} />);
  await removeFocusedChild();

  expect(screen.getByTestId("outside")).toHaveFocus();
  expect(onOpenChange).not.toHaveBeenCalled();
});

it("cancels deferred recovery when a kept-mounted popup closes and reopens", async () => {
  const { rerender } = renderer.render(<Fixture open />);
  await waitFor(() => expect(screen.getByText("Remove child")).toHaveFocus());

  const frames = [];
  const requestFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    frames.push(callback);
    return frames.length;
  });
  try {
    await removeFocusedChild();
    const popup = screen.getByTestId("popup");
    expect(popup).toHaveFocus();

    await act(async () => rerender(<Fixture open={false} />));
    await act(async () => rerender(<Fixture open skipInitialFocus />));
    expect(screen.getByTestId("popup")).toBe(popup);
    popup.blur();
    expect(document.body).toHaveFocus();

    // Run the frame requested during the previous open.
    expect(frames.length).toBeGreaterThan(0);
    await act(async () => {
      frames.splice(0).forEach((callback) => callback(performance.now()));
    });
    expect(document.body).toHaveFocus();
  } finally {
    requestFrame.mockRestore();
  }
});
