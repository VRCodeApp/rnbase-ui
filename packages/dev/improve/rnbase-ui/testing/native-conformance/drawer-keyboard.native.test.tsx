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
import { layoutDrawer, nativeBubble, nativeDrawerPointer } from "#overlay-fixture";

type Measure = (x: number, y: number, width: number, height: number) => void;
type FocusedField = ReturnType<typeof TextInput.State.currentlyFocusedInput>;
type FieldOptions = Pick<
  TextInputProps,
  "accessibilityLabelledBy" | "editable" | "onChangeText" | "style"
>;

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
  screenHeight = 844,
) {
  keyboard = screenY
    ? { screenY, screenX: 0, width: 390, height: screenHeight - screenY }
    : undefined;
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
  fieldOptions,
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
  fieldOptions?: FieldOptions;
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
        editable={fieldOptions?.editable}
        accessibilityLabelledBy={fieldOptions?.accessibilityLabelledBy}
        onChangeText={fieldOptions?.onChangeText}
        style={fieldOptions?.style ?? (multiline ? { height: 42 } : undefined)}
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
  modal,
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
  fieldOptions,
  initiallyFocusedAt,
  body,
  paddingBottom,
  children,
}: {
  open?: boolean;
  modal?: Drawer.Root.Props["modal"];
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
  fieldOptions?: FieldOptions;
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
              fieldOptions={fieldOptions}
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
    <Drawer.Root open={open} modal={modal}>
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
  const tapPoint = { pageX: 12, pageY: 34, identifier: 1, timestamp: 1000 };

  async function startTap(testId = "scroll-field") {
    return nativeBubble(screen.getByTestId(testId), "onTouchStart", {
      nativeEvent: { ...tapPoint, touches: [tapPoint] },
    });
  }

  async function finishTap(
    testId = "scroll-field",
    lift: Pick<typeof tapPoint, "pageX" | "pageY"> = tapPoint,
  ) {
    const end = { ...tapPoint, ...lift, timestamp: 1020 };
    return nativeBubble(screen.getByTestId(testId), "onTouchEnd", {
      nativeEvent: { ...end, touches: [], changedTouches: [end] },
    });
  }

  async function deliverFocus(input: FocusedField, testId = "scroll-field") {
    nativeFocus.focusInput(input);
    await fireEvent(screen.getByTestId(testId), "focus", { nativeEvent: { target: 1 } });
    await focusHost();
  }

  it("leaves a focused field without a scroll target to its native window", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const ref = React.createRef<React.ComponentRef<typeof TextInput>>();
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    await render(
      <Sheet showBody={false} modal={false}>
        <View>
          <TextInput testID="direct" ref={ref} onFocus={onFocus} onBlur={onBlur} />
        </View>
      </Sheet>,
    );
    const input = ref.current!;
    const requestFocus = jest.spyOn(input, "focus");
    const requestBlur = jest.spyOn(input, "blur");
    const direct = screen.getByTestId("direct");
    const viewport = screen.getByTestId("viewport");
    const popup = screen.getByTestId("popup");
    await fireEvent.layout(viewport, { x: 0, y: 0, width: 390, height: 800 });
    nativeFocus.focusInput(input);
    await fireEvent(direct, "focus", { nativeEvent: { target: 1 } });
    await act(() => setIme(500, "keyboardDidShow", 800));
    await fireEvent.layout(viewport, { x: 0, y: 0, width: 390, height: 500 });
    await frames();

    expect(Keyboard.metrics()?.height).toBe(300);
    expect(TextInput.State.currentlyFocusedInput()).toBe(input);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(popup).toHaveStyle({ bottom: 0 });
    expect(screen.queryByTestId("scroll")).toBeNull();

    nativeFocus.blurInput(input);
    await fireEvent(direct, "blur", { nativeEvent: { target: 1 } });
    await frames();
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(TextInput.State.currentlyFocusedInput()).toBeNull();
    expect(Keyboard.metrics()?.height).toBe(300);
    expect(popup).toHaveStyle({ bottom: 0 });
    expect(requestFocus).not.toHaveBeenCalled();
    expect(requestBlur).not.toHaveBeenCalled();
  });

  it("preserves each direct field focus transfer with the keyboard already open", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const refs = [0, 1, 2].map(() => React.createRef<React.ComponentRef<typeof TextInput>>());
    const events: string[] = [];
    const style = { opacity: 0.75, transform: [{ scale: 1 }] };
    await render(
      <Sheet showBody={false} modal={false}>
        {refs.map((ref, index) => (
          <TextInput
            key={index}
            testID={`direct-${index}`}
            ref={ref}
            style={style}
            onFocus={() => events.push(`focus:${index}`)}
            onBlur={() => events.push(`blur:${index}`)}
          />
        ))}
      </Sheet>,
    );
    const hosts = refs.map((ref) => ref.current!);
    const focusRequests = hosts.map((host) => jest.spyOn(host, "focus"));
    const blurRequests = hosts.map((host) => jest.spyOn(host, "blur"));
    for (const [index, host] of hosts.entries()) {
      const previous = hosts[index - 1];
      if (previous) {
        nativeFocus.blurInput(previous);
        await fireEvent(screen.getByTestId(`direct-${index - 1}`), "blur", {
          nativeEvent: { target: index },
        });
      }
      nativeFocus.focusInput(host);
      const input = screen.getByTestId(`direct-${index}`);
      await fireEvent(input, "focus", { nativeEvent: { target: index + 1 } });
      if (index === 0) await act(() => setIme(500, "keyboardDidShow", 800));
      await frames();
      expect(TextInput.State.currentlyFocusedInput()).toBe(host);
      expect(Keyboard.metrics()?.screenY).toBe(500);
      expect(input).toHaveStyle(style);
    }
    expect(events).toEqual(["focus:0", "blur:0", "focus:1", "blur:1", "focus:2"]);
    for (const request of [...focusRequests, ...blurRequests])
      expect(request).not.toHaveBeenCalled();
    nativeFocus.blurInput(hosts[2]);
  });

  describe("native window and keyboard layout", () => {
    function geometry(top: number, height: number) {
      const model = scrollViews.get("scroll")!;
      const bounds = { top, height };
      model.scroll.measureInWindow = (receive) => receive(0, bounds.top, 320, bounds.height);
      return { model, bounds };
    }

    async function resizeWindow(height: number, bounds: { top: number; height: number }) {
      await fireEvent.layout(screen.getByTestId("viewport"), { x: 0, y: 0, width: 320, height });
      await fireEvent.layout(screen.getByTestId("scroll"), {
        x: 0,
        y: bounds.top,
        width: 320,
        height: bounds.height,
      });
      await frames();
    }

    async function revealWithKeyboard() {
      await act(() => setIme(500, "keyboardDidShow", 800));
      await frames();
    }

    async function expectPlainResize(
      height: number,
      top: number,
      hostHeight: number,
      offset: number,
      slack: number[],
    ) {
      jest.replaceProperty(Platform, "OS", "android");
      const { model, bounds } = geometry(top, hostHeight);
      await render(<Sheet paddingBottom={20} body={<View style={{ height: 1100 }} />} />);
      focus("scroll", 650, false, 40);
      await fireEvent(screen.getByTestId("scroll"), "contentSizeChange", 320, 1200);
      await resizeWindow(800, bounds);
      await focusHost();
      await frames();
      await resizeWindow(height, bounds);

      expect(Keyboard.metrics()).toBeUndefined();
      expect(TextInput.State.currentlyFocusedInput()).toBe(model.input);
      expect(screen.getByTestId("scroll")).toHaveProp("contentContainerStyle", {
        paddingBottom: 20,
      });
      expect(spacers()).toEqual([]);
      expect(model.scrollTo).not.toHaveBeenCalled();

      await revealWithKeyboard();
      expect(spacers()).toEqual(slack);
      expect(model.scrollTo.mock.calls).toEqual([[{ y: offset, animated: false }]]);
    }

    it("keeps the focused field stationary through a 50-point window reduction without an IME frame", async () => {
      await expectPlainResize(750, 300, 420, 198, [220]);
    });

    it("keeps the focused field stationary through a 300-point window reduction without an IME frame", async () => {
      await expectPlainResize(500, 100, 380, 218, []);
    });

    it("reveals a field beyond a settled scroll body after its window catches up", async () => {
      const { model, bounds } = geometry(100, 380);
      await render(<Sheet paddingBottom={20} />);
      focus("scroll", 650, false, 40);
      await fireEvent(screen.getByTestId("scroll"), "contentSizeChange", 320, 1200);
      await resizeWindow(800, bounds);
      await focusHost();
      await act(() => setIme(500, "keyboardDidShow", 800));
      await resizeWindow(500, bounds);

      expect(Keyboard.metrics()?.screenY).toBe(500);
      expect(TextInput.State.currentlyFocusedInput()).toBe(model.input);
      expect(model.scrollTo.mock.calls).toEqual([[{ y: 218, animated: false }]]);
      expect(690 - model.scroll.scrollTop).toBe(472);
      expect(spacers()).toEqual([]);
      expect(screen.getByTestId("scroll")).toHaveProp("contentContainerStyle", {
        paddingBottom: 20,
      });
    });

    it("uses the measured scroll body while the window catches up in steps", async () => {
      const { model, bounds } = geometry(100, 380);
      await render(<Sheet paddingBottom={20} />);
      focus("scroll", 650, false, 40);
      await resizeWindow(800, bounds);
      await focusHost();
      await revealWithKeyboard();
      expect(model.scrollTo.mock.calls).toEqual([[{ y: 218, animated: false }]]);

      for (const height of [700, 600, 500]) {
        await resizeWindow(height, bounds);
        expect(model.scrollTo).toHaveBeenCalledTimes(1);
        expect(spacers()).toEqual([]);
      }
      expect(TextInput.State.currentlyFocusedInput()).toBe(model.input);
    });

    it("keeps the revealed field steady as a shorter keyboard and the window grow apart and meet", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const { model, bounds } = geometry(100, 380);
      await render(<Sheet paddingBottom={20} secondField />);
      focus("scroll", 650, false, 40);
      await revealWithKeyboard();
      await resizeWindow(500, bounds);
      expect(model.scrollTo.mock.calls).toEqual([[{ y: 218, animated: false }]]);

      await act(() => setIme(540, "keyboardDidShow", 800));
      await frames();
      expect(model.scrollTo).toHaveBeenCalledTimes(1);
      bounds.height = 420;
      await resizeWindow(540, bounds);
      expect(model.scrollTo).toHaveBeenCalledTimes(1);
      expect(TextInput.State.currentlyFocusedInput()).toBe(model.input);

      focus("scroll", 720, true, 40);
      await focusHost();
      await frames();
      expect(model.scrollTo.mock.calls).toEqual([
        [{ y: 218, animated: false }],
        [{ y: 248, animated: false }],
      ]);
      expect(Keyboard.metrics()?.height).toBe(260);
      expect(760 - model.scroll.scrollTop).toBe(512);
      expect(spacers()).toEqual([]);
    });

    it("removes 220 points of scroll slack when a later layout clears the same IME frame", async () => {
      const { model, bounds } = geometry(300, 420);
      await render(<Sheet paddingBottom={20} />);
      focus("scroll", 350, false, 40);
      await resizeWindow(800, bounds);
      await revealWithKeyboard();
      expect(spacers()).toEqual([220]);
      expect(model.scrollTo).not.toHaveBeenCalled();

      bounds.top = 60;
      await resizeWindow(500, bounds);
      expect(spacers()).toEqual([]);
      expect(Keyboard.metrics()?.height).toBe(300);
      expect(TextInput.State.currentlyFocusedInput()).toBe(model.input);
      expect(model.scrollTo).not.toHaveBeenCalled();
      expect(screen.getByTestId("scroll")).toHaveProp("contentContainerStyle", {
        paddingBottom: 20,
      });
    });

    it("ignores a visible Android IME report with no docked occlusion", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const { model, bounds } = geometry(292, 611);
      await render(<Sheet paddingBottom={20} />);
      focus("scroll", 310, false, 40);
      await act(() => setIme(890, "keyboardDidShow", 866));
      await resizeWindow(914, bounds);
      expect(Keyboard.metrics()?.height).toBe(-24);
      expect(TextInput.State.currentlyFocusedInput()).toBe(model.input);
      expect(spacers()).toEqual([]);
      expect(model.scrollTo).not.toHaveBeenCalled();

      await act(() => setIme(578, "keyboardDidShow", 890));
      await frames();
      expect(spacers()).toEqual([325]);
      expect(model.scrollTo).not.toHaveBeenCalled();

      await act(() => setIme(890, "keyboardDidShow", 866));
      await frames();
      expect(spacers()).toEqual([]);
      expect(model.scrollTo).not.toHaveBeenCalled();
    });

    it("ignores a nonpositive Android IME frame already present at provider mount", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const { model } = geometry(292, 611);
      await act(() => setIme(890, "keyboardDidShow", 890));
      await render(<Sheet paddingBottom={20} />);
      focus("scroll", 895, false, 40);
      await focusHost();
      await frames();
      expect(Keyboard.metrics()?.height).toBe(0);
      expect(TextInput.State.currentlyFocusedInput()).toBe(model.input);
      expect(spacers()).toEqual([]);
      expect(model.scrollTo).not.toHaveBeenCalled();
    });
  });

  it("focuses an unfocused keyboard input on touchend without page scroll", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const onFocus = jest.fn();
    const style = { opacity: 0.5, transform: [{ scale: 1 }] };
    await render(<Sheet onFieldFocus={onFocus} fieldOptions={{ style }} />);
    const input = measureField("scroll", 310);
    await startTap();
    expect(TextInput.State.currentlyFocusedInput()).toBeNull();
    expect(onFocus).not.toHaveBeenCalled();
    expect((await finishTap()).defaultPrevented).toBe(false);

    await deliverFocus(input);
    await act(() => setIme(450));
    await frames();
    expect(TextInput.State.currentlyFocusedInput()).toBe(input);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("scroll-field")).toHaveStyle(style);
    expect(screen.getByTestId("popup")).not.toHaveProp("data-swiping");
    expect(spacers()).toEqual([258]);
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();
    nativeFocus.blurInput(input);
  });

  async function expectDisabledFieldRemainsInactive(multiline: boolean) {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const onChangeText = jest.fn();
    const onFocus = jest.fn();
    await render(
      <Sheet
        fieldOptions={{ editable: false, onChangeText }}
        onFieldFocus={onFocus}
        multiline={multiline ? "short" : undefined}
      />,
    );
    const target = screen.getByTestId("scroll-field");
    const input = measureField("scroll", 645);
    const requestFocus = jest.spyOn(input, "focus");
    expect(target).toHaveProp("editable", false);
    expect(target).toHaveProp("multiline", multiline);
    await startTap();
    expect((await finishTap()).defaultPrevented).toBe(false);
    await userEvent.setup().type(target, "must stay empty");
    await frames();
    expect(requestFocus).not.toHaveBeenCalled();
    expect(onFocus).not.toHaveBeenCalled();
    expect(onChangeText).not.toHaveBeenCalled();
    expect(TextInput.State.currentlyFocusedInput()).toBeNull();
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();
  }

  it("preserves native taps on disabled inputs", async () => {
    await expectDisabledFieldRemainsInactive(false);
  });

  it("preserves native taps on disabled textareas", async () => {
    await expectDisabledFieldRemainsInactive(true);
  });

  async function expectNoFocusAfterInvalidTap(canceled: boolean) {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const onFocus = jest.fn();
    await render(<Sheet onFieldFocus={onFocus} />);
    const input = measureField("scroll", 645);
    const requestFocus = jest.spyOn(input, "focus");
    if (canceled) {
      await startTap();
      await nativeBubble(screen.getByTestId("scroll-field"), "onTouchCancel", {
        nativeEvent: { ...tapPoint, touches: [] },
      });
    }
    expect((await finishTap()).defaultPrevented).toBe(false);
    await frames();
    expect(TextInput.State.currentlyFocusedInput()).toBeNull();
    expect(onFocus).not.toHaveBeenCalled();
    expect(requestFocus).not.toHaveBeenCalled();
    expect(spacers()).toEqual([]);
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();
  }

  it("does not focus a keyboard input on touchend without touchstart", async () => {
    await expectNoFocusAfterInvalidTap(false);
  });

  it("does not focus a keyboard input after touchcancel", async () => {
    await expectNoFocusAfterInvalidTap(true);
  });

  it("preserves native taps on an already-focused keyboard input on Android when no keyboard is detected", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const onFocus = jest.fn();
    await render(<Sheet onFieldFocus={onFocus} />);
    const input = measureField("scroll", 645);
    const requestFocus = jest.spyOn(input, "focus");
    const requestBlur = jest.spyOn(input, "blur");
    await deliverFocus(input);
    await frames();
    expect(Keyboard.metrics()).toBeUndefined();

    await startTap();
    expect((await finishTap()).defaultPrevented).toBe(false);
    await frames();
    expect(TextInput.State.currentlyFocusedInput()).toBe(input);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(requestFocus).not.toHaveBeenCalled();
    expect(requestBlur).not.toHaveBeenCalled();
    expect(spacers()).toEqual([]);
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();
    nativeFocus.blurInput(input);
  });

  it("refocuses an already-focused keyboard input when the keyboard viewport is closed", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const onFocus = jest.fn();
    await render(<Sheet onFieldFocus={onFocus} />);
    const scroller = scrollViews.get("scroll")!;
    const input = measureField("scroll", 395);
    const requestFocus = jest.spyOn(input, "focus");
    const requestBlur = jest.spyOn(input, "blur");

    try {
      await deliverFocus(input);
      await act(() => setIme(450));
      await frames();
      expect(spacers()).toEqual([258]);
      expect(scroller.scrollTo).not.toHaveBeenCalled();

      await act(() => setIme());
      await frames();
      expect(spacers()).toEqual([]);
      expect(TextInput.State.currentlyFocusedInput()).toBe(input);
      await startTap();
      expect((await finishTap()).defaultPrevented).toBe(false);
      await frames();
      expect(Keyboard.metrics()).toBeUndefined();
      expect(scroller.scrollTo).not.toHaveBeenCalled();

      await act(() => setIme(400));
      await frames();
      expect(spacers()).toEqual([308]);
      expect(TextInput.State.currentlyFocusedInput()).toBe(input);
      expect(onFocus).toHaveBeenCalledTimes(1);
      expect(requestFocus).not.toHaveBeenCalled();
      expect(requestBlur).not.toHaveBeenCalled();
      expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
      expect(scroller.scrollTo).toHaveBeenCalledWith({ y: 45, animated: false });
      expect(395 + 42 - scroller.scroll.scrollTop).toBe(392);
    } finally {
      nativeFocus.blurInput(input);
    }
  });

  it("refocuses a tapped input after focus moves from another input while the keyboard is closed", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    await render(<Sheet secondField />);
    const first = measureField("scroll", 310);
    const second = measureField("scroll", 645, true);
    const requestFocus = jest.spyOn(second, "focus");
    const requestBlur = jest.spyOn(second, "blur");
    await deliverFocus(first);
    await startTap("scroll-second-field");
    expect(TextInput.State.currentlyFocusedInput()).toBe(first);
    expect((await finishTap("scroll-second-field")).defaultPrevented).toBe(false);
    await deliverFocus(second, "scroll-second-field");
    await frames();
    expect(Keyboard.metrics()).toBeUndefined();
    expect(TextInput.State.currentlyFocusedInput()).toBe(second);
    expect(requestFocus).not.toHaveBeenCalled();
    expect(requestBlur).not.toHaveBeenCalled();
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();

    await act(() => setIme(450));
    await frames();
    expect(TextInput.State.currentlyFocusedInput()).toBe(second);
    expect(scrollViews.get("scroll")?.scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollViews.get("scroll")?.scrollTo).toHaveBeenCalledWith({ y: 245, animated: false });
    nativeFocus.blurInput(second);
  });

  it("does not steal a tap that lands on an interactive element near a keyboard input", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const onPress = jest.fn();
    await render(
      <Sheet
        body={
          <Pressable testID="adjacent-clear" accessibilityRole="button" onPress={onPress}>
            <Text>Clear</Text>
          </Pressable>
        }
      />,
    );
    const input = measureField("scroll", 310);
    const requestFocus = jest.spyOn(input, "focus");
    await startTap("adjacent-clear");
    expect((await finishTap("adjacent-clear")).defaultPrevented).toBe(false);
    await userEvent.setup().press(screen.getByRole("button", { name: "Clear" }));
    await frames();
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(requestFocus).not.toHaveBeenCalled();
    expect(TextInput.State.currentlyFocusedInput()).toBeNull();
    expect(Keyboard.metrics()).toBeUndefined();
    expect(spacers()).toEqual([]);
  });

  it("preserves native taps that lift over a neighboring interactive element", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const onInputFocus = jest.fn();
    const onNeighborPress = jest.fn();
    await render(
      <Sheet
        onFieldFocus={onInputFocus}
        body={
          <Pressable accessibilityRole="button" onPress={onNeighborPress}>
            <Text>Neighbor</Text>
          </Pressable>
        }
      />,
    );
    const input = measureField("scroll", 645);
    const requestFocus = jest.spyOn(input, "focus");

    await startTap();
    // A native touch-up can still carry its origin field as the target.
    expect(
      (await finishTap("scroll-field", { pageX: tapPoint.pageX + 5, pageY: tapPoint.pageY + 5 }))
        .defaultPrevented,
    ).toBe(false);
    await frames();
    expect(requestFocus).not.toHaveBeenCalled();
    expect(onInputFocus).not.toHaveBeenCalled();
    expect(onNeighborPress).not.toHaveBeenCalled();
    expect(TextInput.State.currentlyFocusedInput()).toBeNull();
    expect(Keyboard.metrics()).toBeUndefined();
    expect(spacers()).toEqual([]);
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();

    await userEvent.setup().press(screen.getByRole("button", { name: "Neighbor" }));
    expect(onNeighborPress).toHaveBeenCalledTimes(1);
    expect(onInputFocus).not.toHaveBeenCalled();
  });

  it("does not focus a lift-point target outside the drawer", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const onInsideFocus = jest.fn();
    const onOutsideFocus = jest.fn();
    const outsideRef = React.createRef<React.ComponentRef<typeof TextInput>>();
    await render(
      <PortalHost>
        <TextInput ref={outsideRef} testID="outside-field" onFocus={onOutsideFocus} />
        <Sheet modal={false} hosted={false} onFieldFocus={onInsideFocus} />
      </PortalHost>,
    );
    const scroller = scrollViews.get("scroll")!;
    const inside = measureField("scroll", 645);
    const outside = outsideRef.current!;
    const requestInsideFocus = jest.fn();
    const requestOutsideFocus = jest.fn();
    Object.defineProperty(inside, "focus", { configurable: true, value: requestInsideFocus });
    Object.defineProperty(outside, "focus", { configurable: true, value: requestOutsideFocus });
    await fireEvent.layout(screen.getByTestId("outside-field"), {
      x: 0,
      y: 0,
      width: 390,
      height: 35,
    });
    await fireEvent.layout(screen.getByTestId("scroll-field"), {
      x: 0,
      y: 36,
      width: 390,
      height: 42,
    });

    await nativeBubble(screen.getByTestId("scroll-field"), "onTouchStart", {
      nativeEvent: { ...tapPoint, pageY: 37, touches: [{ ...tapPoint, pageY: 37 }] },
    });
    expect(
      (await finishTap("scroll-field", { pageX: tapPoint.pageX, pageY: 33 })).defaultPrevented,
    ).toBe(false);
    await frames();
    expect(TextInput.State.currentlyFocusedInput()).toBeNull();
    expect(onInsideFocus).not.toHaveBeenCalled();
    expect(onOutsideFocus).not.toHaveBeenCalled();
    expect(requestInsideFocus).not.toHaveBeenCalled();
    expect(requestOutsideFocus).not.toHaveBeenCalled();
    expect(scroller.scrollTo).not.toHaveBeenCalled();

    try {
      nativeFocus.focusInput(outside);
      await fireEvent(screen.getByTestId("outside-field"), "focus", { nativeEvent: { target: 2 } });
      await act(() => setIme(450));
      await frames();
      expect(onOutsideFocus).toHaveBeenCalledTimes(1);
      expect(TextInput.State.currentlyFocusedInput()).toBe(outside);
      expect(scroller.scrollTo).not.toHaveBeenCalled();
      expect(spacers()).toEqual([]);

      await deliverFocus(inside);
      await frames();
      expect(onInsideFocus).toHaveBeenCalledTimes(1);
      expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
      expect(scroller.scrollTo).toHaveBeenCalledWith({ y: 245, animated: false });
    } finally {
      nativeFocus.blurInput(outside);
      nativeFocus.blurInput(inside);
    }
  });

  it("focuses a keyboard input with data-base-ui-swipe-ignore without starting drawer swipe", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const onFocus = jest.fn();
    const onOpenChange = jest.fn();
    await render(
      <PortalHost>
        <Drawer.Root open modal={false} onOpenChange={onOpenChange}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Backdrop testID="backdrop" />
              <Drawer.Viewport testID="viewport">
                <Drawer.Popup initialFocus={false} testID="popup" style={{ height: 300 }}>
                  <Drawer.Content data-base-ui-swipe-ignore>
                    <Contents id="scroll" shape="default" onFieldFocus={onFocus} />
                  </Drawer.Content>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>
      </PortalHost>,
    );
    const viewport = screen.getByTestId("viewport");
    const target = screen.getByTestId("scroll-field");
    const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
    await layoutDrawer(target, viewport);
    await fireEvent.layout(screen.getByTestId("popup"), { x: 0, y: 0, width: 390, height: 300 });

    const input = measureField("scroll", 310);
    await nativeDrawerPointer(viewport, "down", { clientX: 24, clientY: 310 });
    await nativeDrawerPointer(viewport, "move", { clientX: 24, clientY: 450 });
    expect(backdrop).not.toHaveProp("data-swiping");
    await nativeDrawerPointer(viewport, "cancel", { clientX: 24, clientY: 450 });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onFocus).not.toHaveBeenCalled();

    await startTap("scroll-field");
    expect(backdrop).not.toHaveProp("data-swiping");
    expect((await finishTap("scroll-field")).defaultPrevented).toBe(false);
    await deliverFocus(input, "scroll-field");
    await act(() => setIme(450));
    await frames();
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(TextInput.State.currentlyFocusedInput()).toBe(input);
    expect(backdrop).not.toHaveProp("data-swiping");
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();
    nativeFocus.blurInput(input);
  });

  it("preserves a focus change from a label click handler", async () => {
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const labelAction = jest.fn(() => scrollViews.get("scroll")?.secondInput?.focus());
    await render(
      <Sheet
        secondField
        body={
          <Pressable testID="note-label" accessibilityRole="button" onPress={labelAction}>
            <Text>Note</Text>
          </Pressable>
        }
      />,
    );
    const input = measureField("scroll", 310);
    const other = measureField("scroll", 640, true);
    const requestInputFocus = jest.fn();
    const requestOtherFocus = jest.fn();
    // The preset otherwise gives both host instances the same focus mock.
    Object.defineProperty(input, "focus", { configurable: true, value: requestInputFocus });
    Object.defineProperty(other, "focus", { configurable: true, value: requestOtherFocus });

    await startTap("note-label");
    expect((await finishTap("note-label")).defaultPrevented).toBe(false);
    await userEvent.setup().press(screen.getByRole("button", { name: "Note" }));
    expect(labelAction).toHaveBeenCalledTimes(1);
    expect(requestOtherFocus).toHaveBeenCalledTimes(1);
    try {
      await deliverFocus(other, "scroll-second-field");
      await act(() => setIme(450));
      await frames();

      expect(TextInput.State.currentlyFocusedInput()).toBe(other);
      expect(requestInputFocus).not.toHaveBeenCalled();
      expect(scrollViews.get("scroll")?.scrollTo).toHaveBeenCalledWith({ y: 240, animated: false });
    } finally {
      nativeFocus.blurInput(other);
    }
  });

  it("preserves native taps on a disabled labelled control", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const onLabelTouch = jest.fn();
    const onFocus = jest.fn();
    const onEdit = jest.fn();
    await render(
      <Sheet
        onFieldFocus={onFocus}
        fieldOptions={{
          accessibilityLabelledBy: "note-name",
          editable: false,
          onChangeText: onEdit,
        }}
        body={
          <View onTouchEnd={onLabelTouch}>
            <Text testID="note-name" nativeID="note-name">
              Note
            </Text>
          </View>
        }
      />,
    );
    const input = measureField("scroll", 640);
    const requestFocus = jest.spyOn(input, "focus");
    expect(screen.getByTestId("scroll-field")).toHaveProp("accessibilityLabelledBy", "note-name");
    await startTap("note-name");
    expect((await finishTap("note-name")).defaultPrevented).toBe(false);
    await frames();
    expect(onLabelTouch).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();
    expect(onFocus).not.toHaveBeenCalled();
    expect(requestFocus).not.toHaveBeenCalled();
    expect(TextInput.State.currentlyFocusedInput()).toBeNull();
    expect(scrollViews.get("scroll")?.scrollTo).not.toHaveBeenCalled();
    expect(Keyboard.metrics()).toBeUndefined();
  });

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

  it("keeps a provisional iOS keyboard frame from scrolling the focused field", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    await render(<Sheet paddingBottom={20} />);
    const scroller = scrollViews.get("scroll")!;
    focus("scroll", 645);
    await act(() => setIme(494));
    await frames();
    expect(spacers()).toEqual([206]);
    expect(scroller.scrollTo.mock.calls).toEqual([[{ y: 201, animated: false }]]);

    // UIKit reports an intermediate taller frame before the change to a shorter keyboard.
    await act(() => setIme(468, "keyboardDidChangeFrame"));
    await act(() => jest.advanceTimersByTime(64));
    expect(spacers()).toEqual([206]);
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
    await act(() => setIme(516, "keyboardDidChangeFrame"));
    await frames();

    expect(spacers()).toEqual([184]);
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
    expect(TextInput.State.currentlyFocusedInput()).toBe(scroller.input);
  });

  it("reveals a newly focused field when the active native scroll drag ends", async () => {
    await render(<Sheet secondField />);
    const scroll = screen.getByTestId("scroll");
    const model = scrollViews.get("scroll")!;
    focus("scroll", 310);
    await act(() => setIme(450));
    await frames();
    expect(model.scrollTo).not.toHaveBeenCalled();

    await fireEvent(scroll, "scrollBeginDrag", { nativeEvent: { contentOffset: { x: 0, y: 0 } } });
    focus("scroll", 645, true);
    await focusHost();
    await frames();
    expect(model.scrollTo).not.toHaveBeenCalled();
    expect(field).toBe(model.secondInput);
    expect(spacers()).toEqual([258]);

    await fireEvent(scroll, "scrollEndDrag", { nativeEvent: { contentOffset: { x: 0, y: 0 } } });
    await frames();
    expect(model.scrollTo).toHaveBeenCalledTimes(1);
    expect(model.scrollTo).toHaveBeenCalledWith({ y: 245, animated: false });
    expect(645 - model.scroll.scrollTop + 42).toBe(450 - 8);
    expect(field).toBe(model.secondInput);
  });

  it("reveals a still-focused field when the keyboard reopens after manual scrolling", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    jest.mocked(TextInput.State.currentlyFocusedInput).mockRestore();
    const onFocus = jest.fn();
    await render(<Sheet onFieldFocus={onFocus} />);
    const scroller = scrollViews.get("scroll")!;
    const scroll = screen.getByTestId("scroll");
    const input = measureField("scroll", 645);

    try {
      await deliverFocus(input);
      await act(() => setIme(450));
      await frames();
      expect(scroller.scrollTo).toHaveBeenCalledWith({ y: 245, animated: false });

      await fireEvent(scroll, "scrollBeginDrag", { nativeEvent: {} });
      scroller.scroll.scrollTop = 120;
      await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: 120 } } });
      await fireEvent(scroll, "scrollEndDrag", { nativeEvent: {} });
      await act(() => setIme(450, "keyboardDidChangeFrame"));
      await frames();
      expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
      expect(scroller.scroll.scrollTop).toBe(120);
      expect(645 + 42 - scroller.scroll.scrollTop).toBeGreaterThan(450);

      await act(() => setIme());
      await frames();
      expect(spacers()).toEqual([]);
      expect(TextInput.State.currentlyFocusedInput()).toBe(input);
      await startTap();
      await finishTap();
      await act(() => setIme(450));
      await frames();

      expect(onFocus).toHaveBeenCalledTimes(1);
      expect(TextInput.State.currentlyFocusedInput()).toBe(input);
      expect(scroller.scrollTo).toHaveBeenCalledTimes(2);
      expect(scroller.scrollTo).toHaveBeenLastCalledWith({ y: 245, animated: false });
      expect(645 + 42 - scroller.scroll.scrollTop).toBe(442);
    } finally {
      nativeFocus.blurInput(input);
    }
  });

  it("defers alignment while a reopened keyboard overlaps an active native scroll drag", async () => {
    await render(<Sheet />);
    const scroller = scrollViews.get("scroll")!;
    const scroll = screen.getByTestId("scroll");
    focus("scroll", 645);
    await act(() => setIme(450));
    await frames();
    expect(scroller.scrollTo).toHaveBeenCalledWith({ y: 245, animated: false });

    await act(() => setIme());
    await frames();
    expect(spacers()).toEqual([]);
    await fireEvent(scroll, "scrollBeginDrag", { nativeEvent: {} });
    scroller.scroll.scrollTop = 120;
    await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: 120 } } });
    await act(() => setIme(450));
    await frames();

    expect(spacers()).toEqual([258]);
    expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
    expect(scroller.scroll.scrollTop).toBe(120);
    await fireEvent(scroll, "scrollEndDrag", { nativeEvent: {} });
    await frames();

    expect(scroller.scrollTo).toHaveBeenCalledTimes(2);
    expect(scroller.scrollTo).toHaveBeenLastCalledWith({ y: 245, animated: false });
    expect(645 + 42 - scroller.scroll.scrollTop).toBe(442);
    expect(field).toBe(scroller.input);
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

  it("recalculates host overlap after successive layouts while the keyboard stays open", async () => {
    const model = scrollViews.get("scroll")!;
    await render(<Sheet paddingBottom={20} />);
    const scroller = screen.getByTestId("scroll");
    focus("scroll", 645);
    await act(() => setIme(450));
    await frames();
    expect(spacers()).toEqual([250]);
    expect(model.scrollTo).toHaveBeenCalledTimes(1);
    expect(model.scrollTo).toHaveBeenCalledWith({ y: 245, animated: false });

    // A new host layout already places the scroll body above the same reported IME frame.
    model.scroll.height = 245;
    await fireEvent.layout(scroller, { x: 0, y: 200, width: 390, height: 245 });
    await frames();
    expect(Keyboard.metrics()?.screenY).toBe(450);
    expect(spacers()).toEqual([]);
    expect(model.scroll.scrollTop).toBe(245);
    expect(645 - model.scroll.scrollTop + 42).toBeLessThan(445);
    expect(model.scrollTo).toHaveBeenCalledTimes(1);

    model.scroll.height = 500;
    await fireEvent.layout(scroller, { x: 0, y: 200, width: 390, height: 500 });
    await frames();
    expect(Keyboard.metrics()?.screenY).toBe(450);
    expect(spacers()).toEqual([250]);
    expect(model.scroll.scrollTop).toBe(245);
    expect(model.scrollTo).toHaveBeenCalledTimes(1);
    await act(() => setIme());
    await frames();
    expect(spacers()).toEqual([]);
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
