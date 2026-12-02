import { act, render } from "@testing-library/react-native";
import { Drawer } from "@rnbase-ui/react/drawer";
import { ScrollView, TextInput } from "react-native";

function ScrollDrawer({ modal = true }: { modal?: boolean }) {
  return (
    <Drawer.Root defaultOpen modal={modal}>
      <Drawer.Portal>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Viewport>
            <Drawer.Popup initialFocus={false}>
              <Drawer.Content render={<ScrollView />}>
                <TextInput accessibilityLabel="Note" />
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

function observeFrames() {
  const schedule = globalThis.requestAnimationFrame;
  const fired = jest.fn();
  const request = jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((callback) => {
    const handle = schedule((time) => {
      fired(handle);
      callback(time);
    });
    return handle;
  });
  const cancel = jest.spyOn(globalThis, "cancelAnimationFrame");
  return { request, cancel, fired };
}

it("cancels the pending native keyboard-scroll frame when its Drawer root unmounts", async () => {
  const { request, cancel, fired } = observeFrames();
  const focusedInput = jest.spyOn(TextInput.State, "currentlyFocusedInput");
  const drawer = await render(<ScrollDrawer />);

  // Mount queues the first frame. Running it queues the second layout pass.
  request.mockClear();
  await act(() => jest.advanceTimersToNextTimer());
  expect(request).toHaveBeenCalledTimes(1);
  const pending = request.mock.results[0].value;
  expect(fired.mock.calls.some(([handle]) => handle === pending)).toBe(false);

  await drawer.unmount();
  focusedInput.mockClear();
  await act(() => jest.advanceTimersByTime(32));
  expect(fired.mock.calls.some(([handle]) => handle === pending)).toBe(false);
  expect(cancel.mock.calls.some(([handle]) => handle === pending)).toBe(true);
  expect(focusedInput).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(1);
});

it("keeps the shared native frame when a different Drawer root still needs it", async () => {
  const { request, cancel, fired } = observeFrames();
  const focusedInput = jest.spyOn(TextInput.State, "currentlyFocusedInput");
  const first = await render(<ScrollDrawer modal={false} />);
  const second = await render(<ScrollDrawer modal={false} />);

  request.mockClear();
  await act(() => jest.advanceTimersToNextTimer());
  expect(request).toHaveBeenCalledTimes(1);
  const pending = request.mock.results[0].value;
  expect(fired.mock.calls.some(([handle]) => handle === pending)).toBe(false);

  await first.unmount();
  expect(cancel.mock.calls.some(([handle]) => handle === pending)).toBe(false);
  focusedInput.mockClear();
  await act(() => jest.advanceTimersByTime(32));
  expect(fired.mock.calls.some(([handle]) => handle === pending)).toBe(true);
  expect(focusedInput).toHaveBeenCalledTimes(1);
  await second.unmount();
});
