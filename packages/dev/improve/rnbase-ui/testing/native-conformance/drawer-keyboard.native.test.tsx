import * as React from "react";
import {
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type KeyboardEventName,
  type TextInputProps,
} from "react-native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";
import { nativeBubble } from "#overlay-fixture";

type Measure = (x: number, y: number, width: number, height: number) => void;
type FocusedField = ReturnType<typeof TextInput.State.currentlyFocusedInput>;

// The React Native preset omits the native TextInput's focus bookkeeping. Exercise
// the same tracker updates its real onFocus and onBlur handlers make.
const { default: nativeFocus } = jest.requireActual<{
  default: {
    focusInput: (input: FocusedField) => void;
    blurInput: (input: FocusedField) => void;
  };
}>("react-native/Libraries/Components/TextInput/TextInputState");

type NativeView = React.ComponentRef<typeof View>;
type NativeScrollView = React.ComponentRef<typeof ScrollView>;

const scrollViews = new Map<string, ReturnType<typeof scrollView>>();
let field: FocusedField;
let keyboard: ReturnType<typeof Keyboard.metrics>;
const keyboardListeners = new Map<
  string,
  Set<(event: { endCoordinates: typeof keyboard }) => void>
>();

function scrollView(height = 500) {
  const scroll = {
    scrollTop: 0,
    height,
    measureInWindow: (callback: Measure) => callback(0, 200, 390, scroll.height),
  };
  return {
    scroll,
    instance: null as NativeScrollView | null,
    inner: null as NativeView | null,
    input: undefined as FocusedField,
    secondInput: undefined as FocusedField,
    scrollTo: jest.fn(({ y }: { y: number; animated?: boolean }) => {
      scroll.scrollTop = y;
    }),
  };
}

function isScrollView(view: NativeView | null): view is NativeScrollView {
  return !!view && "getNativeScrollRef" in view && typeof view.getNativeScrollRef === "function";
}

function recordScroll(id: string, instance: NativeScrollView | null) {
  const view = scrollViews.get(id)!;
  view.instance = instance;
  if (!instance) return;
  const scrollTo: NativeScrollView["scrollTo"] = (options) => {
    if (options && typeof options === "object" && typeof options.y === "number") {
      view.scrollTo({ y: options.y, animated: options.animated });
    }
  };
  // The preset shares method mocks between hosts. Install measurements on just this instance.
  Object.defineProperties(instance, {
    scrollTop: { configurable: true, get: () => view.scroll.scrollTop },
    getNativeScrollRef: { configurable: true, value: () => instance },
    getInnerViewRef: { configurable: true, value: () => view.inner },
    measureInWindow: { configurable: true, value: view.scroll.measureInWindow },
    scrollTo: { configurable: true, value: scrollTo },
  });
}

function measureField(scroller: string, baseTop: number, second = false, height = 42) {
  const view = scrollViews.get(scroller)!;
  const input = second ? view.secondInput : view.input;
  if (!input) throw new Error(`ScrollView ${scroller} did not mount its editable field`);
  Object.defineProperty(input, "measureInWindow", {
    configurable: true,
    value: (callback: Measure) => callback(16, baseTop - view.scroll.scrollTop, 358, height),
  });
  return input;
}

function focus(scroller: string, baseTop: number, second = false, height?: number) {
  field = measureField(scroller, baseTop, second, height);
}

function focusHost(id = "scroll") {
  return fireEvent(screen.getByTestId(id), "focus", { nativeEvent: { target: 1 } });
}

function setIme(
  screenY?: number,
  name: KeyboardEventName = screenY ? "keyboardDidShow" : "keyboardDidHide",
) {
  keyboard = screenY ? { screenY, screenX: 0, width: 390, height: 844 - screenY } : undefined;
  for (const callback of keyboardListeners.get(name) ?? []) callback({ endCoordinates: keyboard });
}

async function frames() {
  for (let n = 0; n < 6; n += 1) {
    await act(() => {
      jest.advanceTimersByTime(40);
    });
  }
}

function spacers(id = "scroll") {
  const node = screen.getByTestId(id, { includeHiddenElements: true });
  return node
    .queryAll(
      (child) =>
        child.props.importantForAccessibility === "no" &&
        typeof child.props.style?.height === "number",
    )
    .map((child) => child.props.style.height);
}

function Contents({
  id,
  shape,
  forwardedRef,
  multiline,
  secondField,
  onFieldFocus,
  initiallyFocusedAt,
  body,
  paddingBottom,
}: {
  id: string;
  shape: "element" | "default" | "callback";
  forwardedRef?: React.RefCallback<NativeView>;
  multiline?: "short" | "overflowing";
  secondField?: boolean;
  onFieldFocus?: TextInputProps["onFocus"];
  initiallyFocusedAt?: number;
  body?: React.ReactNode;
  paddingBottom?: number;
}) {
  const model = scrollViews.get(id)!;
  const onFieldRef = React.useCallback(
    (node: React.ComponentRef<typeof TextInput> | null) => {
      model.input = node ?? undefined;
      if (node && initiallyFocusedAt !== undefined) {
        nativeFocus.focusInput(measureField(id, initiallyFocusedAt));
      }
    },
    [id, initiallyFocusedAt, model],
  );
  const onScrollRef = React.useCallback(
    (node: NativeScrollView | null) => recordScroll(id, node),
    [id],
  );
  const onRenderRef = React.useCallback(
    (host: NativeView | null) => {
      if (isScrollView(host)) onScrollRef(host);
      return forwardedRef?.(host);
    },
    [forwardedRef, onScrollRef],
  );
  const input = (
    <View
      ref={(view) => {
        model.inner = view;
        if (view) {
          Object.defineProperty(view, "contains", {
            configurable: true,
            value: (target: FocusedField) => target === model.input || target === model.secondInput,
          });
        }
      }}
    >
      <TextInput
        testID={`${id}-field`}
        autoFocus={initiallyFocusedAt !== undefined}
        onFocus={onFieldFocus}
        multiline={!!multiline}
        defaultValue={multiline === "overflowing" ? "line\n".repeat(40) : undefined}
        style={multiline ? { height: 42 } : undefined}
        ref={onFieldRef}
      />
      {secondField && (
        <TextInput
          testID={`${id}-second-field`}
          ref={(node) => {
            model.secondInput = node ?? undefined;
          }}
        />
      )}
      {body}
    </View>
  );
  if (shape === "default") {
    return (
      <Drawer.Content ref={forwardedRef}>
        <View>
          <ScrollView testID={id} ref={onScrollRef}>
            {input}
          </ScrollView>
        </View>
      </Drawer.Content>
    );
  }
  if (shape === "callback") {
    return (
      <Drawer.Content ref={onRenderRef} render={(props) => <ScrollView {...props} testID={id} />}>
        {input}
      </Drawer.Content>
    );
  }
  return (
    <Drawer.Content
      ref={forwardedRef}
      render={
        <ScrollView
          testID={id}
          ref={onScrollRef}
          contentContainerStyle={paddingBottom === undefined ? undefined : { paddingBottom }}
        />
      }
    >
      {input}
    </Drawer.Content>
  );
}

function Sheet({
  open = true,
  provider = true,
  hosted = true,
  shape = "element",
  other = false,
  nested = false,
  contentRef,
  multiline,
  secondField,
  showBody = true,
  onFieldFocus,
  initiallyFocusedAt,
  body,
  paddingBottom,
  children,
}: {
  open?: boolean;
  provider?: boolean;
  hosted?: boolean;
  shape?: "element" | "default" | "callback";
  other?: boolean;
  nested?: boolean;
  contentRef?: React.RefCallback<NativeView>;
  multiline?: "short" | "overflowing";
  secondField?: boolean;
  showBody?: boolean;
  onFieldFocus?: TextInputProps["onFocus"];
  initiallyFocusedAt?: number;
  body?: React.ReactNode;
  paddingBottom?: number;
  children?: React.ReactNode;
}) {
  const portal = (
    <Drawer.Portal keepMounted={hosted}>
      <Drawer.Viewport testID="viewport">
        <Drawer.Popup initialFocus={false} testID="popup">
          {showBody && (
            <Contents
              id="scroll"
              shape={shape}
              forwardedRef={contentRef}
              multiline={multiline}
              secondField={secondField}
              onFieldFocus={onFieldFocus}
              initiallyFocusedAt={initiallyFocusedAt}
              body={body}
              paddingBottom={paddingBottom}
            />
          )}
          {other && <Contents id="other" shape={shape} />}
          {children}
          {nested && (
            <Drawer.Root open>
              <Drawer.VirtualKeyboardProvider>
                <Drawer.Portal>
                  <Drawer.Viewport>
                    <Drawer.Popup initialFocus={false}>
                      <Contents id="nested" shape={shape} />
                    </Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.VirtualKeyboardProvider>
            </Drawer.Root>
          )}
        </Drawer.Popup>
      </Drawer.Viewport>
    </Drawer.Portal>
  );
  const root = (
    <Drawer.Root open={open}>
      {provider ? (
        <Drawer.VirtualKeyboardProvider>{portal}</Drawer.VirtualKeyboardProvider>
      ) : (
        portal
      )}
    </Drawer.Root>
  );
  return hosted ? <PortalHost>{root}</PortalHost> : root;
}

beforeEach(() => {
  jest.useFakeTimers();
  scrollViews.clear();
  scrollViews.set("scroll", scrollView());
  scrollViews.set("other", scrollView());
  scrollViews.set("nested", scrollView());
  field = undefined;
  keyboard = undefined;
  keyboardListeners.clear();
  jest.spyOn(TextInput.State, "currentlyFocusedInput").mockImplementation(() => field);
  jest.spyOn(Keyboard, "metrics").mockImplementation(() => keyboard);
  jest.spyOn(Keyboard, "isVisible").mockImplementation(() => !!keyboard);
  jest.spyOn(Keyboard, "addListener").mockImplementation((name, callback) => {
    let listeners = keyboardListeners.get(name);
    if (!listeners) {
      listeners = new Set();
      keyboardListeners.set(name, listeners);
    }
    const receive = callback as (event: { endCoordinates: typeof keyboard }) => void;
    listeners.add(receive);
    return {
      remove: () => {
        listeners.delete(receive);
      },
    } as ReturnType<typeof Keyboard.addListener>;
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("<Drawer.VirtualKeyboardProvider />", () => {
  it("preserves native taps on an already-focused keyboard input", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const onFocus = jest.fn();
    await render(<Sheet onFieldFocus={onFocus} />);
    const target = screen.getByTestId("scroll-field");
    const input = measureField("scroll", 310);
    const requestFocus = jest.spyOn(input, "focus");
    const requestBlur = jest.spyOn(input, "blur");
    nativeFocus.focusInput(input);
    await fireEvent(target, "focus", { nativeEvent: { target: 1 } });
    await focusHost();
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([258]);
    expect(onFocus).toHaveBeenCalledTimes(1);

    const touch = { pageX: 12, pageY: 313, identifier: 1, timestamp: 1000 };
    await nativeBubble(target, "onTouchStart", { nativeEvent: { ...touch, touches: [touch] } });
    const end = await nativeBubble(target, "onTouchEnd", {
      nativeEvent: { ...touch, touches: [], changedTouches: [touch] },
    });
    await frames();

    expect(end.defaultPrevented).toBe(false);
    expect(TextInput.State.currentlyFocusedInput()).toBe(input);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(requestFocus).not.toHaveBeenCalled();
    expect(requestBlur).not.toHaveBeenCalled();
    expect(spacers()).toEqual([258]);
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();
    nativeFocus.blurInput(input);
  });

  it("does not focus a keyboard input when the touch moves past the tap threshold", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const onFocus = jest.fn();
    await render(<Sheet onFieldFocus={onFocus} />);
    const target = screen.getByTestId("scroll-field");
    const input = measureField("scroll", 310);
    const requestFocus = jest.spyOn(input, "focus");
    const start = { pageX: 12, pageY: 320, identifier: 1, timestamp: 1000 };
    const move = { ...start, pageY: 294, timestamp: 1200 };
    await nativeBubble(target, "onTouchStart", { nativeEvent: { ...start, touches: [start] } });
    await nativeBubble(target, "onTouchMove", { nativeEvent: { ...move, touches: [move] } });
    const end = await nativeBubble(target, "onTouchEnd", {
      nativeEvent: { ...move, touches: [], changedTouches: [move] },
    });
    await frames();
    expect(end.defaultPrevented).toBe(false);
    expect(TextInput.State.currentlyFocusedInput()).toBeNull();
    expect(onFocus).not.toHaveBeenCalled();
    expect(requestFocus).not.toHaveBeenCalled();
    expect(spacers()).toEqual([]);

    const tap = { ...start, identifier: 2, timestamp: 2000 };
    await nativeBubble(target, "onTouchStart", { nativeEvent: { ...tap, touches: [tap] } });
    await nativeBubble(target, "onTouchEnd", {
      nativeEvent: { ...tap, touches: [], changedTouches: [tap] },
    });
    // The physical Android replay supplies the real tap-to-focus delivery.
    nativeFocus.focusInput(input);
    await fireEvent(target, "focus", { nativeEvent: { target: 1 } });
    await focusHost();
    await act(() => setIme(450));
    await frames();
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(TextInput.State.currentlyFocusedInput()).toBe(input);
    expect(spacers()).toEqual([258]);
    nativeFocus.blurInput(input);
  });

  it("compensates for keyboard overlap without adding extra spacing and centers the focused input", async () => {
    const scroller = scrollViews.get("scroll")!;
    scroller.scroll.measureInWindow = (receive) => receive(0, 300, 390, 420);
    await render(<Sheet paddingBottom={20} />);
    focus("scroll", 650);
    await act(() => setIme(500));
    await frames();

    expect(spacers()).toEqual([220]);
    expect(screen.getByTestId("scroll")).toHaveProp("contentContainerStyle", { paddingBottom: 20 });
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
    expect(scroller.scrollTo).toHaveBeenCalledWith({ y: 200, animated: false });
    expect(650 - scroller.scroll.scrollTop + 42).toBe(500 - 8);

    field = undefined;
    await fireEvent(screen.getByTestId("scroll"), "blur", { nativeEvent: { target: 1 } });
    await frames();
    expect(spacers()).toEqual([]);
    expect(screen.getByTestId("scroll")).toHaveProp("contentContainerStyle", { paddingBottom: 20 });
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
    expect(Keyboard.isVisible()).toBe(true);
  });

  it("centers a field focused without a tap inside the scrollable body", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const scroller = scrollViews.get("scroll")!;
    scroller.scroll.measureInWindow = (receive) => receive(0, 300, 390, 420);
    await render(<Sheet secondField paddingBottom={20} />);
    const first = measureField("scroll", 380);
    const second = measureField("scroll", 650, true);
    nativeFocus.focusInput(first);
    await fireEvent(screen.getByTestId("scroll-field"), "focus", { nativeEvent: { target: 1 } });
    await focusHost();
    await act(() => setIme(500));
    await frames();
    expect(scroller.scrollTo).not.toHaveBeenCalled();

    nativeFocus.focusInput(second);
    await fireEvent(screen.getByTestId("scroll-second-field"), "focus", {
      nativeEvent: { target: 2 },
    });
    await focusHost();
    await frames();
    expect(TextInput.State.currentlyFocusedInput()).toBe(second);
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
    expect(scroller.scrollTo).toHaveBeenCalledWith({ y: 200, animated: false });
    expect(650 - scroller.scroll.scrollTop + 42).toBe(500 - 8);
    nativeFocus.blurInput(second);
  });

  it("captures an initially focused input without attempting an unnecessary page restore", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    await act(() => setIme(450));
    await render(<Sheet initiallyFocusedAt={310} />);
    const input = scrollViews.get("scroll")?.input;
    expect(screen.getByTestId("scroll-field")).toHaveProp("autoFocus", true);
    expect(TextInput.State.currentlyFocusedInput()).toBe(input);
    await frames();
    expect(spacers()).toEqual([258]);
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();
    nativeFocus.blurInput(input);
  });

  it("ignores a directly captured touch target while a closed drawer remains mounted", async () => {
    const result = await render(<Sheet />);
    focus("scroll", 650);
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([258]);
    const scroller = scrollViews.get("scroll")!;
    scroller.scrollTo.mockClear();

    field = undefined;
    await result.rerender(<Sheet open={false} />);
    const retained = { includeHiddenElements: true };
    expect(screen.getByTestId("popup", retained)).toHaveProp("data-closed", "");
    expect(screen.getByTestId("viewport", retained)).toHaveProp("pointerEvents", "none");
    const input = screen.getByTestId("scroll-field", retained);
    const requestFocus = jest.spyOn(scroller.input!, "focus");
    const touch = { pageX: 12, pageY: 34, identifier: 1 };
    await nativeBubble(input, "onTouchStart", { nativeEvent: { ...touch, touches: [touch] } });
    await nativeBubble(input, "onTouchMove", { nativeEvent: { ...touch, touches: [] } });
    await nativeBubble(input, "onTouchEnd", { nativeEvent: { ...touch, touches: [] } });
    await frames();
    expect(TextInput.State.currentlyFocusedInput()).toBeUndefined();
    expect(requestFocus).not.toHaveBeenCalled();
    expect(spacers()).toEqual([]);
    expect(scroller.scrollTo).not.toHaveBeenCalled();
  });

  it("activates an item on the first tap while the keyboard is open", async () => {
    const onPress = jest.fn(() => {
      expect(field).toBe(scrollViews.get("scroll")?.input);
      expect(spacers()).toEqual([258]);
    });
    await render(
      <Sheet
        body={
          <Pressable accessibilityRole="button" onPress={onPress}>
            <Text>Select item</Text>
          </Pressable>
        }
      />,
    );
    expect(screen.getByTestId("scroll")).toHaveProp("keyboardShouldPersistTaps", "handled");
    focus("scroll", 310);
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([258]);
    await userEvent.setup().press(screen.getByRole("button", { name: "Select item" }));
    expect(onPress).toHaveBeenCalledTimes(1);

    field = undefined;
    await fireEvent(screen.getByTestId("scroll"), "blur", { nativeEvent: { target: 1 } });
    expect(Keyboard.isVisible()).toBe(true);
    await frames();
    expect(spacers()).toEqual([]);
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();
  });

  it("clears keyboard state when a tapped input blurs itself", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    await act(() => setIme(500));
    const onFieldFocus = jest.fn(() => {
      const focused = TextInput.State.currentlyFocusedInput();
      expect(focused).toBe(scrollViews.get("scroll")?.input);
      focused?.blur();
      nativeFocus.blurInput(focused);
    });
    await render(<Sheet onFieldFocus={onFieldFocus} paddingBottom={20} />);
    const input = screen.getByTestId("scroll-field");
    const activeInput = measureField("scroll", 650);
    const blur = jest.spyOn(activeInput, "blur");
    nativeFocus.focusInput(activeInput);
    await fireEvent(input, "focus", { nativeEvent: { target: 1 } });
    await focusHost();
    await fireEvent(screen.getByTestId("scroll"), "blur", { nativeEvent: { target: 1 } });
    await frames();

    expect(onFieldFocus).toHaveBeenCalledTimes(1);
    expect(blur).toHaveBeenCalledTimes(1);
    expect(TextInput.State.currentlyFocusedInput()).toBeNull();
    expect(Keyboard.isVisible()).toBe(true);
    expect(spacers()).toEqual([]);
    expect(screen.getByTestId("scroll")).toHaveProp("contentContainerStyle", { paddingBottom: 20 });
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();
  });

  it("clears keyboard state when a tapped input redirects focus away", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const other = React.createRef<React.ComponentRef<typeof Pressable>>();
    const onOtherFocus = jest.fn();
    const redirect = jest.fn(() => {
      const active = TextInput.State.currentlyFocusedInput();
      expect(active).toBe(scrollViews.get("scroll")?.input);
      other.current?.focus();
      nativeFocus.blurInput(active);
    });
    await render(
      <Sheet
        secondField
        onFieldFocus={redirect}
        body={
          <Pressable testID="other-focus" ref={other} onFocus={onOtherFocus}>
            <Text>Other</Text>
          </Pressable>
        }
      />,
    );
    const otherNode = screen.getByTestId("other-focus");
    const focusOther = jest.spyOn(other.current!, "focus");
    const previous = measureField("scroll", 310, true);
    nativeFocus.focusInput(previous);
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([258]);

    const input = measureField("scroll", 650);
    nativeFocus.focusInput(input);
    await fireEvent(screen.getByTestId("scroll-field"), "focus", { nativeEvent: { target: 2 } });
    await focusHost();
    await fireEvent(otherNode, "focus", { nativeEvent: { target: 3 } });
    await frames();
    expect(redirect).toHaveBeenCalledTimes(1);
    expect(focusOther).toHaveBeenCalledTimes(1);
    expect(onOtherFocus).toHaveBeenCalledTimes(1);
    expect(TextInput.State.currentlyFocusedInput()).toBeNull();
    expect(Keyboard.isVisible()).toBe(true);
    expect(spacers()).toEqual([]);
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();
  });

  it("realigns a tapped field in the scrollable body when the keyboard is already open for a field outside it", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const scroller = scrollViews.get("scroll")!;
    let visibleBottom = 380;
    const measure = jest.fn((receive: Measure) => receive(0, 100, 390, visibleBottom - 100));
    scroller.scroll.measureInWindow = measure;
    const footer = React.createRef<React.ComponentRef<typeof TextInput>>();
    await render(
      <Sheet multiline="short">
        <TextInput ref={footer} testID="footer" />
      </Sheet>,
    );
    nativeFocus.focusInput(footer.current ?? undefined);
    await fireEvent(screen.getByTestId("footer"), "focus", { nativeEvent: { target: 1 } });
    expect(TextInput.State.currentlyFocusedInput()).toBe(footer.current);
    await act(() => setIme(500));
    await frames();
    expect(scroller.scrollTo).not.toHaveBeenCalled();
    expect(spacers()).toEqual([]);

    const input = measureField("scroll", 650);
    nativeFocus.focusInput(input);
    await fireEvent(screen.getByTestId("scroll-field"), "focus", { nativeEvent: { target: 2 } });
    await focusHost();
    expect(TextInput.State.currentlyFocusedInput()).toBe(input);
    await frames();
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
    expect(scroller.scrollTo).toHaveBeenCalledWith({ y: 320, animated: false });
    expect(650 - scroller.scroll.scrollTop + 42).toBe(visibleBottom - 8);

    // The footer then settles and the native body expands. The same IME frame still applies.
    measure.mockClear();
    visibleBottom = 480;
    await fireEvent.layout(screen.getByTestId("scroll"), { x: 0, y: 100, width: 390, height: 380 });
    await frames();

    expect(measure).toHaveBeenCalled();
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
    expect(650 - scroller.scroll.scrollTop + 42).toBeLessThanOrEqual(visibleBottom - 8);
    expect(TextInput.State.currentlyFocusedInput()).toBe(input);
    expect(spacers()).toEqual([]);
    nativeFocus.blurInput(input);
  });

  it("tops the scroll container padding up to the visibility margin below the overlap", async () => {
    for (const shape of ["element", "default", "callback"] as const) {
      for (const hosted of [true, false]) {
        const view = await render(<Sheet shape={shape} hosted={hosted} />);
        const scroller = scrollViews.get("scroll")!;
        scroller.scroll.scrollTop = 0;
        scroller.scrollTo.mockClear();
        focus("scroll", 645);
        await act(() => setIme(450));
        await frames();
        expect(spacers()).toEqual([258]);
        expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
        expect(scroller.scrollTo).toHaveBeenCalledWith({ y: 245, animated: false });
        await view.unmount();
        keyboard = undefined;
      }
    }
  }, 90_000);

  it("does not add keyboard scroll slack by default", async () => {
    await render(<Sheet provider={false} />);
    focus("scroll", 645);
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([]);
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();
  });

  it("restores keyboard scroll slack when the drawer closes", async () => {
    const view = await render(<Sheet />);
    focus("scroll", 645);
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([258]);
    await view.rerender(<Sheet open={false} />);
    expect(spacers()).toEqual([]);
    await view.rerender(<Sheet />);
    expect(spacers()).toEqual([]);
    await act(() => setIme());
    await frames();
    expect(spacers()).toEqual([]);
  });

  it("keeps the keyboard inset when focus moves directly to another keyboard input", async () => {
    await render(<Sheet />);
    focus("scroll", 310);
    await act(() => setIme(450));
    await frames();
    const scroller = scrollViews.get("scroll")!;
    expect(spacers()).toEqual([258]);
    expect(scroller.scrollTo).not.toHaveBeenCalled();
    focus("scroll", 645);
    await focusHost();
    await frames();
    expect(spacers()).toEqual([258]);
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
    expect(scroller.scrollTo).toHaveBeenCalledWith({ y: 245, animated: false });
  });

  it("stops pending realignment once the user starts scrolling while geometry is changing", async () => {
    await render(<Sheet />);
    focus("scroll", 330);
    await act(() => setIme(450));
    await frames();
    const scroller = scrollViews.get("scroll")!;
    await fireEvent(screen.getByTestId("scroll"), "scrollBeginDrag", { nativeEvent: {} });
    await act(() => setIme(320, "keyboardDidChangeFrame"));
    await frames();
    expect(spacers()).toEqual([388]);
    expect(scroller.scrollTo).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId("scroll"), "scrollEndDrag", { nativeEvent: {} });
    await frames();
    expect(scroller.scrollTo).not.toHaveBeenCalled();
    focus("scroll", 405);
    await focusHost();
    await frames();
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
    expect(scroller.scrollTo).toHaveBeenCalledWith({ y: 135, animated: false });
  });

  it("does not focus a keyboard input while a nested drawer is open", async () => {
    const view = await render(<Sheet />);
    focus("scroll", 645);
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([258]);
    const outer = scrollViews.get("scroll")!;
    outer.scrollTo.mockClear();
    await view.rerender(<Sheet nested />);
    expect(spacers()).toEqual([]);
    focus("nested", 645);
    await focusHost("nested");
    await frames();
    expect(spacers("nested")).toEqual([258]);
    expect(outer.scrollTo).not.toHaveBeenCalled();
    expect(scrollViews.get("nested")?.scrollTo).toHaveBeenCalledTimes(1);
  });

  it("restores the previous scroll slack when focus moves to a different scroll container", async () => {
    await render(<Sheet other />);
    focus("scroll", 645);
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([258]);
    expect(spacers("other")).toEqual([]);
    focus("other", 645);
    await fireEvent(screen.getByTestId("scroll"), "blur", { nativeEvent: { target: 1 } });
    await focusHost("other");
    await frames();
    expect(spacers()).toEqual([]);
    expect(spacers("other")).toEqual([258]);
  });

  it("clears inset and slack when the focused field is removed", async () => {
    await render(<Sheet />);
    focus("scroll", 645);
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([258]);
    field = undefined;
    await fireEvent(screen.getByTestId("scroll"), "contentSizeChange", 390, 750);
    await frames();
    expect(spacers()).toEqual([]);
  });

  it("keeps a field already revealed by the native window resize stationary", async () => {
    const scroller = scrollViews.get("scroll")!;
    scroller.scroll.height = 250;
    await render(<Sheet />);
    focus("scroll", 350);
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([]);
    expect(scroller.scrollTo).not.toHaveBeenCalled();
  });

  it("adds keyboard scroll slack to a potential scroll ancestor for textareas", async () => {
    await render(<Sheet multiline="short" />);
    const input = screen.getByTestId("scroll-field");
    expect(input).toHaveProp("multiline", true);
    expect(input.props.defaultValue).toBeUndefined();
    // Content fits until overlap makes the host scrollable.
    await fireEvent(screen.getByTestId("scroll"), "contentSizeChange", 390, 500);
    focus("scroll", 645);
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([258]);
    expect(input).toHaveStyle({ height: 42 });
    expect(input.props.style.paddingBottom).toBeUndefined();
  });

  it("adds keyboard scroll slack to the scroll container, not an overflowing textarea", async () => {
    await render(<Sheet multiline="overflowing" />);
    const input = screen.getByTestId("scroll-field");
    expect(input).toHaveProp("multiline", true);
    expect(input).toHaveProp("defaultValue", "line\n".repeat(40));
    await fireEvent(screen.getByTestId("scroll"), "contentSizeChange", 390, 800);
    focus("scroll", 645);
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([258]);
    expect(input).toHaveStyle({ height: 42 });
    expect(input.props.style.paddingBottom).toBeUndefined();
    expect(scrollViews.get("scroll")?.scrollTo).toHaveBeenCalledWith({ y: 245, animated: false });
  });

  it("re-issues the alignment scroll when a delayed realign pass finds it stalled", async () => {
    await render(<Sheet secondField />);
    const scroller = scrollViews.get("scroll")!;
    scroller.scrollTo.mockImplementation(() => {});
    focus("scroll", 310);
    await act(() => setIme(450));
    await frames();
    expect(scroller.scrollTo).not.toHaveBeenCalled();
    focus("scroll", 645, true);
    await focusHost();
    await frames();
    expect(scroller.scroll.scrollTop).toBe(0);
    expect(scroller.scrollTo).toHaveBeenCalledTimes(2);
    expect(scroller.scrollTo).toHaveBeenNthCalledWith(1, { y: 245, animated: false });
    expect(scroller.scrollTo).toHaveBeenNthCalledWith(2, { y: 245, animated: false });
  });

  it("defers the alignment scroll until the destination stops moving", async () => {
    const scroller = scrollViews.get("scroll")!;
    const bottom = [380, 420, 480, 480];
    scroller.scroll.measureInWindow = (receive) =>
      receive(0, 300, 390, (bottom.shift() ?? 480) - 300);
    await render(<Sheet />);
    // Drain the mount with no keyboard or focused field. Geometry starts moving on focus.
    await frames();
    expect(bottom).toHaveLength(4);
    await act(() => setIme(500));
    focus("scroll", 650);
    await focusHost();
    await act(() => jest.advanceTimersToNextTimer());
    expect(scroller.scrollTo).not.toHaveBeenCalled();
    await frames();
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
    expect(scroller.scrollTo).toHaveBeenCalledWith({ y: 220, animated: false });
    expect(scroller.scrollTo).not.toHaveBeenCalledWith({ y: 320, animated: false });
  });

  it("eventually aligns when geometry never settles", async () => {
    const scroller = scrollViews.get("scroll")!;
    let samples = 0;
    scroller.scroll.measureInWindow = (receive) => {
      samples += 1;
      receive(0, samples % 2 === 0 ? 100 : 200, 390, 300);
    };
    await render(<Sheet />);
    focus("scroll", 650);
    await act(() => setIme(500));
    await act(() => jest.advanceTimersToNextTimer(2));
    expect(scroller.scrollTo).not.toHaveBeenCalled();
    await frames();
    expect(samples).toBeGreaterThanOrEqual(4);
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
  });

  it("does not restart a progressing or settled reduced-motion alignment scroll", async () => {
    await render(<Sheet secondField />);
    const scroller = scrollViews.get("scroll")!;
    scroller.scrollTo.mockImplementation(() => {});
    focus("scroll", 310);
    await act(() => setIme(450));
    await frames();
    expect(scroller.scrollTo).not.toHaveBeenCalled();
    focus("scroll", 645, true);
    await focusHost();
    await act(() => jest.advanceTimersToNextTimer(2));
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
    expect(scroller.scrollTo).toHaveBeenCalledWith({ y: 245, animated: false });
    scroller.scroll.scrollTop = 100;
    await frames();
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
    scroller.scroll.scrollTop = 245;
    await frames();
    expect(scroller.scroll.scrollTop).toBe(245);
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
  });

  describe("alignment on Android", () => {
    it.each([
      {
        name: "leaves a visible field in place on Android",
        os: "android",
        top: 430,
        height: 40,
        offset: 0,
      },
      {
        name: "leaves a visible field in place on iOS",
        os: "ios",
        top: 430,
        height: 40,
        offset: 0,
      },
      {
        name: "reveals a covered field by the minimum distance on Android",
        os: "android",
        top: 650,
        height: 40,
        offset: 198,
      },
      {
        name: "reveals a covered field by the minimum distance on iOS",
        os: "ios",
        top: 650,
        height: 40,
        offset: 198,
      },
      {
        name: "leaves a tall textarea that fits the visible band in place on Android",
        os: "android",
        top: 320,
        height: 175,
        offset: 0,
      },
      {
        name: "reveals a covered tall textarea without hiding its bottom on Android",
        os: "android",
        top: 350,
        height: 190,
        offset: 45,
      },
      {
        name: "aligns the top of a textarea taller than the visible band on Android",
        os: "android",
        top: 350,
        height: 300,
        offset: 50,
      },
    ] as const)("measured focus: $name", async ({ os, top, height, offset }) => {
      jest.replaceProperty(Platform, "OS", os);
      const scroller = scrollViews.get("scroll")!;
      scroller.scroll.measureInWindow = (receive) => receive(0, 300, 390, 420);
      await render(<Sheet multiline={height === 40 ? undefined : "short"} />);
      focus("scroll", top, false, height);
      expect(scroller.scroll.scrollTop).toBe(0);
      await act(() => setIme(500));
      await frames();

      expect(scroller.scrollTo.mock.calls.map(([command]) => command.y)).toEqual(
        offset ? [offset] : [],
      );
      expect(scroller.scroll.scrollTop).toBe(offset);
      expect(field).toBe(scroller.input);
      if (height <= 200) {
        expect(top - offset).toBeGreaterThanOrEqual(300);
        expect(top - offset + height).toBeLessThanOrEqual(500);
      } else {
        expect(top - offset).toBe(300);
      }
    });

    it.each([
      { name: "Android layout resize with the IME", os: "android", ime: true, expected: [198] },
      { name: "iOS layout resize without the IME", os: "ios", ime: false, expected: [] },
    ] as const)("resizing layout: $name", async ({ os, ime, expected }) => {
      jest.replaceProperty(Platform, "OS", os);
      const scroller = scrollViews.get("scroll")!;
      let height = 520;
      scroller.scroll.measureInWindow = (receive) => receive(0, 300, 390, height);
      await render(<Sheet />);
      focus("scroll", 650, false, 40);
      await focusHost();
      await frames();
      expect(scroller.scrollTo).not.toHaveBeenCalled();

      height = 420;
      await fireEvent.layout(screen.getByTestId("scroll"), { x: 0, y: 300, width: 390, height });
      if (ime) await act(() => setIme(500));
      await frames();
      expect(scroller.scrollTo.mock.calls.map(([command]) => command.y)).toEqual(expected);
      expect(Keyboard.isVisible()).toBe(ime);
    });

    it("re-issues a canceled alignment scroll within a few frames", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      await render(<Sheet />);
      const scroller = scrollViews.get("scroll")!;
      scroller.scrollTo.mockImplementation(() => {});
      expect(scroller.scroll.scrollTop).toBe(0);
      focus("scroll", 645);
      await act(() => setIme(450));
      // Commit new slack so the host can scroll farther. Alignment follows the committed layout.
      await act(() => jest.advanceTimersToNextTimer(2));
      expect(spacers()).toEqual([258]);
      expect(scroller.scrollTo).not.toHaveBeenCalled();
      await act(() => jest.advanceTimersToNextTimer(2));
      expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
      await act(() => jest.advanceTimersToNextTimer(4));
      expect(scroller.scroll.scrollTop).toBe(0);
      expect(scroller.scrollTo).toHaveBeenCalledTimes(2);
      expect(scroller.scrollTo).toHaveBeenLastCalledWith({ y: 245, animated: false });
    });

    it.each([
      { name: "adds no scroll slack for a sub-pixel overlap", bottom: 450.4, expected: [] },
      { name: "adds scroll slack for an overlap above a pixel", bottom: 452, expected: [10] },
    ])("rounds keyboard overlap ($name)", async ({ bottom, expected }) => {
      jest.replaceProperty(Platform, "OS", "android");
      const scroller = scrollViews.get("scroll")!;
      scroller.scroll.height = bottom - 200;
      await render(<Sheet />);
      expect(spacers()).toEqual([]);
      focus("scroll", 310);
      await act(() => setIme(450));
      await frames();
      expect(spacers()).toEqual(expected);
      expect(scroller.scrollTo).not.toHaveBeenCalled();
    });

    it("does not treat a rotation as the keyboard on Android", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const scroller = scrollViews.get("scroll")!;
      await render(<Sheet />);
      focus("scroll", 645);
      await focusHost();
      const scroll = screen.getByTestId("scroll");
      await fireEvent.layout(scroll, { x: 0, y: 200, width: 390, height: 500 });
      await frames();
      scroller.scroll.height = 250;
      await fireEvent.layout(scroll, { x: 0, y: 200, width: 844, height: 250 });
      await frames();
      expect(spacers()).toEqual([]);
      expect(scroller.scrollTo).not.toHaveBeenCalled();
    });
  });

  it("does not blur and re-focus for focus changes while the keyboard is closed", async () => {
    await render(<Sheet secondField />);
    const scroller = scrollViews.get("scroll")!;
    const first = scroller.input!;
    const second = scroller.secondInput!;
    const firstFocus = jest.fn(first.focus.bind(first));
    const focusSecond = jest.fn(second.focus.bind(second));
    const blurSecond = jest.fn(second.blur.bind(second));
    Object.defineProperty(first, "focus", { configurable: true, value: firstFocus });
    Object.defineProperties(second, {
      focus: { configurable: true, value: focusSecond },
      blur: { configurable: true, value: blurSecond },
    });
    await act(() => first.focus());
    focus("scroll", 310);
    await focusHost();
    await act(() => second.focus());
    focus("scroll", 650, true);
    await focusHost();
    await frames();
    expect(firstFocus).toHaveBeenCalledTimes(1);
    expect(focusSecond).toHaveBeenCalledTimes(1);
    expect(blurSecond).not.toHaveBeenCalled();
    expect(TextInput.State.currentlyFocusedInput()).toBe(second);
    expect(scroller.scrollTo).not.toHaveBeenCalled();
  });

  it("restores slack from a removed scroll container before adjusting a new one", async () => {
    const view = await render(<Sheet other />);
    focus("scroll", 645);
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([258]);
    expect(spacers("other")).toEqual([]);
    focus("other", 645);
    await view.rerender(<Sheet showBody={false} other />);
    expect(screen.queryByTestId("scroll", { includeHiddenElements: true })).toBeNull();
    expect(spacers("other")).toEqual([]);
    await focusHost("other");
    await frames();
    expect(spacers("other")).toEqual([258]);
    expect(scrollViews.get("other")?.scrollTo).toHaveBeenCalledWith({ y: 245, animated: false });
  });

  it.each([false, true])(
    "releases keyboard inset and scroll slack after focus leaves the field (pointerdown: %s)",
    async (pointerDown) => {
      async function transferFocus() {
        field = undefined;
        await fireEvent(screen.getByTestId("scroll"), "blur", { nativeEvent: { target: 1 } });
      }
      await render(
        <Sheet>
          <Pressable testID="action" onTouchStart={transferFocus}>
            <Text>Action</Text>
          </Pressable>
        </Sheet>,
      );
      focus("scroll", 645);
      await act(() => setIme(450));
      await frames();
      const scroller = scrollViews.get("scroll")!;
      expect(spacers()).toEqual([258]);
      scroller.scroll.scrollTop = 258;
      scroller.scrollTo.mockClear();
      if (pointerDown) {
        await fireEvent(screen.getByTestId("action"), "touchStart", { nativeEvent: {} });
      } else {
        await transferFocus();
      }
      expect(spacers()).toEqual([258]);
      expect(scroller.scroll.scrollTop).toBe(258);
      expect(scroller.scrollTo).not.toHaveBeenCalled();
      // The keyboard has yet to report a hide, so clearing slack must follow the field blur.
      expect(Keyboard.isVisible()).toBe(true);
      await frames();
      expect(spacers()).toEqual([]);
      expect(scroller.scrollTo).not.toHaveBeenCalled();
    },
  );

  it("preserves the measurable host ref when a render callback spreads props onto ScrollView", async () => {
    const ref = React.createRef<React.ComponentRef<typeof View>>();
    const measure = jest.fn();
    await render(
      <Sheet
        shape="callback"
        contentRef={(host) => {
          ref.current = host;
        }}
      />,
    );
    expect(ref.current).toBe(scrollViews.get("scroll")?.instance);
    ref.current?.measureInWindow(measure);
    expect(measure).toHaveBeenCalledWith(0, 200, 390, 500);
  });
});

describe("<Drawer.Viewport />", () => {
  it("uses the event target for non-keyboard touch scroll arbitration", async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.Portal>
          <Drawer.Backdrop testID="backdrop" />
          <Drawer.Viewport testID="viewport">
            <Drawer.Popup testID="popup">
              <Drawer.Content render={<ScrollView testID="scroll" />}>
                <Pressable testID="button">
                  <Text>Action</Text>
                </Pressable>
              </Drawer.Content>
              <Drawer.Content render={<ScrollView testID="other" />} />
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const scroll = screen.getByTestId("scroll");
    const other = screen.getByTestId("other");
    const viewport = screen.getByTestId("viewport");
    const popup = screen.getByTestId("popup");
    const button = screen.getByTestId("button");
    await fireEvent.layout(popup, { x: 0, y: 0, width: 390, height: 300 });
    for (const [scroller, y] of [
      [scroll, 0],
      [other, 40],
    ] as const) {
      await fireEvent.scroll(scroller, {
        nativeEvent: {
          contentOffset: { x: 0, y },
          layoutMeasurement: { width: 390, height: 40 },
          contentSize: { width: 390, height: 160 },
        },
      });
    }
    const start = { target: button, nativeEvent: { pageX: 20, pageY: 0, timestamp: 0 } };
    const move = { ...start, nativeEvent: { pageX: 20, pageY: 40, timestamp: 30 } };
    await fireEvent(scroll, "touchStart", start);
    await fireEvent(popup, "touchStart", start);
    await fireEvent(viewport, "touchStart", start);
    expect(await fireEvent(viewport, "moveShouldSetResponder", move)).toBe(true);
    await fireEvent(viewport, "responderGrant", move);
    expect(screen.getByTestId("backdrop", { includeHiddenElements: true })).toHaveProp(
      "data-swiping",
      "",
    );
    await fireEvent(viewport, "responderTerminate", move);
  });
});
