import { act, fireEvent, screen } from "@testing-library/react-native";

const { dispatchCommand } = require("react-native/Libraries/ReactNative/RendererProxy");
const width = 180;
let viewport;

beforeEach(() => {
  dispatchCommand.mockImplementation((target, command, args) => {
    if (command !== "scrollTo") return;
    expect(target === viewport?.host).toBe(true);
    expect(args).toEqual([0, expect.any(Number), false]);
    viewport.write(args[1]);
  });
});

afterEach(() => {
  viewport = undefined;
  dispatchCommand.mockReset();
});

function measure(host, y, height) {
  Object.defineProperty(host, "measureInWindow", {
    configurable: true,
    value: (callback) => callback(0, y(), width, height),
  });
}

export function stubNativeSelectScroller(node, geometry, read, write) {
  if (!node) return;
  const host = node.getNativeScrollRef();
  viewport = { host, geometry, read, write };
  measure(host, () => 0, geometry.clientHeight);
}

export function stubNativeSelectItem(node, offsetTop, offsetHeight) {
  if (node) measure(node, () => offsetTop - viewport.read(), offsetHeight);
}

export async function reportNativeSelectScroller() {
  const { geometry, read } = viewport;
  const scroller = screen.getByTestId("select-scroller", { includeHiddenElements: true });
  const height = geometry.clientHeight;
  await fireEvent.layout(scroller, { x: 0, y: 0, width, height });
  // ScrollView delivers this as a direct event even when no touch responder is active.
  await act(() =>
    scroller.props.onScroll({
      nativeEvent: {
        contentOffset: { x: 0, y: read() },
        layoutMeasurement: { width, height },
        contentSize: { width, height: geometry.scrollHeight },
      },
    }),
  );
}

export async function nativeSelectScrollPointer(arrow, type, details = {}) {
  await fireEvent(arrow, type, {
    nativeEvent: { pointerType: "mouse", ...details },
  });
}

export async function advanceNativeSelectScrollTimers(ms) {
  await act(() => jest.advanceTimersByTimeAsync(ms));
}
