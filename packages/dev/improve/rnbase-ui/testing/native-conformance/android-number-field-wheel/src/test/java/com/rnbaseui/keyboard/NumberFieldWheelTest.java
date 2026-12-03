package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.view.ReactViewGroup;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.annotation.RealObject;
import org.robolectric.shadows.ShadowMotionEvent;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    NumberFieldWheelTest.EventBridge.class, NumberFieldWheelTest.MapFactory.class,
    NumberFieldWheelTest.MouseCursor.class,
})
public class NumberFieldWheelTest {
  private static final int INPUT_TAG = 21;
  private static final int REGISTRATION_TAG = 23;
  private static final int INITIAL_SCROLL = 80;

  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class EventBridge {
    private static final List<Event<?>> events = new ArrayList<>();
    private static boolean connected;
    private static boolean active;

    @Implementation
    protected static EventDispatcher getEventDispatcherForReactTag(ReactContext context, int tag) {
      if (!connected) return null;
      return (EventDispatcher) Proxy.newProxyInstance(EventDispatcher.class.getClassLoader(),
          new Class<?>[] { EventDispatcher.class }, (proxy, method, args) -> {
            if (method.getName().equals("dispatchEvent")) events.add((Event<?>) args[0]);
            return null;
          });
    }
  }

  @Implements(value = Arguments.class, isInAndroidSdk = false)
  public static class MapFactory {
    @Implementation
    protected static WritableMap createMap() {
      return new JavaOnlyMap();
    }
  }

  @Implements(MotionEvent.class)
  public static class MouseCursor extends ShadowMotionEvent {
    @RealObject private MotionEvent event;

    // The JVM's MotionEvent shadow omits native mouse cursor position. Use the
    // one pointer's current coordinates, including offsets through ViewGroup.
    @Implementation protected float getXCursorPosition() { return event.getX(); }
    @Implementation protected float getYCursorPosition() { return event.getY(); }
  }

  private ActivityController<Activity> controller;
  private ScrollView scroll;
  private LinearLayout content;
  private ReactEditText input;
  private ReactEditText other;
  private ReactViewGroup registration;
  private RnbaseNumberFieldWheelManager manager;
  private long time;
  private int parentWheelCalls;

  @Before
  public void mount() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    EventBridge.events.clear();
    EventBridge.connected = true;
    EventBridge.active = true;
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    DisplayMetricsHolder.initDisplayMetrics(activity);
    BridgeReactContext application = new BridgeReactContext(activity) {
      @Override public boolean isBridgeless() { return true; }
      @Override public boolean hasActiveReactInstance() { return EventBridge.active; }
    };
    ThemedReactContext context = new ThemedReactContext(application, activity, "WheelTest", 2);
    manager = (RnbaseNumberFieldWheelManager) new RnbaseHardwareKeyboardPackage()
        .createViewManagers(null).stream()
        .filter(candidate -> "RnbaseNumberFieldWheel".equals(candidate.getName()))
        .findFirst().orElseThrow();
    assertTrue(manager.getNativeProps().containsKey("inputTag"));
    assertEquals("onNumberFieldWheel",
        ((java.util.Map<?, ?>) manager.getExportedCustomDirectEventTypeConstants()
            .get("topNumberFieldWheel")).get("registrationName"));
    scroll = new ScrollView(activity) {
      @Override public boolean onGenericMotionEvent(MotionEvent event) {
        if (event.getActionMasked() == MotionEvent.ACTION_SCROLL) parentWheelCalls++;
        return super.onGenericMotionEvent(event);
      }
    };
    content = new LinearLayout(activity);
    content.setOrientation(LinearLayout.VERTICAL);
    content.addView(new View(activity), 300, 120);
    input = new ReactEditText(context);
    input.setId(INPUT_TAG);
    input.setText("4");
    content.addView(input, 300, 48);
    other = new ReactEditText(context);
    other.setId(25);
    content.addView(other, 300, 48);
    registration = manager.createViewInstance(context);
    registration.setId(REGISTRATION_TAG);
    manager.setInputTag(registration, INPUT_TAG);
    content.addView(registration, 0, 0);
    content.addView(new View(activity), 300, 900);
    scroll.addView(content);
    activity.setContentView(scroll);
    int width = View.MeasureSpec.makeMeasureSpec(320, View.MeasureSpec.EXACTLY);
    int height = View.MeasureSpec.makeMeasureSpec(400, View.MeasureSpec.EXACTLY);
    scroll.measure(width, height);
    scroll.layout(0, 0, 320, 400);
    controller.windowFocusChanged(true);
    input.requestFocusFromJS();
    input.setSelection(1);
    scroll.scrollTo(0, INITIAL_SCROLL);
    assertTrue(input.isAttachedToWindow());
    assertTrue(registration.isAttachedToWindow());
    assertTrue(input.hasWindowFocus());
    assertTrue(input.isEnabled());
    assertTrue(input.getKeyListener() != null);
    assertSame(input, scroll.findFocus());
    assertEquals(INITIAL_SCROLL, scroll.getScrollY());
  }

  @After
  public void unmount() {
    if (controller != null) controller.pause().stop().destroy();
  }

  @Test
  public void focusedMouseWheelKeepsFocusAndSelectionAndEmitsOneEventPerNotch() throws Exception {
    JSONArray payloads = new JSONArray();
    captureWheel(payloads, 0, -100, 0, 1);
    captureWheel(payloads, -0.5f, 1, 0, -1);
    captureWheel(payloads, -1, 0, KeyEvent.META_SHIFT_LEFT_ON, 1);
    captureWheel(payloads, 0, 1, KeyEvent.META_ALT_LEFT_ON, -1);

    // The pinned allowWheelScrub cases also exercise plain notches and cross-axis noise.
    captureWheel(payloads, 0, 1, 0, -1);
    captureWheel(payloads, 0, -1, 0, 1);
    captureWheel(payloads, 0.5f, -1, 0, 1);
    captureWheel(payloads, -100, 0, KeyEvent.META_SHIFT_LEFT_ON, 1);
    captureWheel(payloads, 100, 0, KeyEvent.META_SHIFT_LEFT_ON, -1);
    captureWheel(payloads, -100, 0.5f, KeyEvent.META_SHIFT_LEFT_ON, 1);
    captureWheel(payloads, 100, -0.5f, KeyEvent.META_SHIFT_LEFT_ON, -1);
    captureWheel(payloads, 0, -1, KeyEvent.META_SHIFT_LEFT_ON, 1);
    assertSame(input, scroll.findFocus());
    assertEquals(1, input.getSelectionStart());
    assertEquals("4", input.getText().toString());
    String receipt = System.getProperty("rnbase.wheel.receipt");
    if (receipt != null) Files.writeString(Path.of(receipt), payloads.toString(2) + "\n");
  }

  @Test
  public void unfocusedOptedOutOrDisconnectedInputLeavesActualParentScrolling() {
    // The pointer is over the registered input while a different editor owns focus.
    other.requestFocusFromJS();
    assertSame(other, scroll.findFocus());
    expectParentScroll();
    assertSame(other, scroll.findFocus());

    input.requestFocusFromJS();
    manager.setInputTag(registration, 0);
    expectParentScroll();
    assertSame(input, scroll.findFocus());

    manager.setInputTag(registration, INPUT_TAG);
    EventBridge.connected = false;
    expectParentScroll();
    assertSame(input, scroll.findFocus());

    EventBridge.connected = true;
    EventBridge.active = false;
    expectParentScroll();
    assertSame(input, scroll.findFocus());
  }

  @Test
  public void controlAndHorizontalGesturesReachTheParentAndOtherMotionNeverScrubs() {
    expectParentScroll(0, KeyEvent.META_CTRL_LEFT_ON);
    expectParentScroll(5, 0);
    assertFalse(send(1, 0, 0, InputDevice.SOURCE_MOUSE, MotionEvent.ACTION_SCROLL));
    assertFalse(send(0, 0, 0, InputDevice.SOURCE_MOUSE, MotionEvent.ACTION_SCROLL));
    send(0, -1, 0, InputDevice.SOURCE_MOUSE, MotionEvent.ACTION_HOVER_MOVE);
    send(0, -1, 0, InputDevice.SOURCE_STYLUS, MotionEvent.ACTION_SCROLL);
    assertTrue(EventBridge.events.isEmpty());
    assertSame(input, scroll.findFocus());
  }

  @Test
  public void detachingTheRegistrationOrLockingTheEditorLeavesParentScrolling() {
    input.setKeyListener(null);
    expectParentScroll();
    input.setKeyListener(other.getKeyListener());
    content.removeView(registration);
    expectParentScroll();
    content.addView(registration, 2, new LinearLayout.LayoutParams(0, 0));
    scroll.scrollTo(0, INITIAL_SCROLL);
    assertTrue(send(0, -1, 0, InputDevice.SOURCE_MOUSE, MotionEvent.ACTION_SCROLL));
    assertEquals(1, EventBridge.events.size());
    assertEquals(INITIAL_SCROLL, scroll.getScrollY());
  }

  @Test
  public void passesEveryExcludedOriginalWheelEventToTheScrollParent() throws Exception {
    JSONObject routes = new JSONObject();
    input.setText("5");
    // The disabled, read-only and opted-out public fields do not register the editor.
    manager.setInputTag(registration, 0);
    other.requestFocusFromJS();
    input.setEnabled(false);
    capturePassedWheel(routes, "disabled", 0, 1, 0);
    input.setEnabled(true);
    input.requestFocusFromJS();
    input.setKeyListener(null);
    assertSame(input, scroll.findFocus());
    capturePassedWheel(routes, "readOnly", 0, 1, 0);
    input.setKeyListener(other.getKeyListener());
    capturePassedWheel(routes, "optedOut", 0, 1, 0);
    capturePassedWheel(routes, "optedOut", 0, -5, 0);

    manager.setInputTag(registration, INPUT_TAG);
    other.requestFocusFromJS();
    assertSame(other, scroll.findFocus());
    capturePassedWheel(routes, "unfocused", 0, 1, 0);
    input.requestFocusFromJS();
    assertSame(input, scroll.findFocus());
    capturePassedWheel(routes, "ctrl", 0, 1, KeyEvent.META_CTRL_LEFT_ON);
    capturePassedWheel(routes, "horizontal", 100, 0, 0);
    capturePassedWheel(routes, "horizontal", -100, 0, 0);
    capturePassedWheel(routes, "horizontal", 100, -0.5f, 0);
    capturePassedWheel(routes, "horizontal", -100, 0.5f, 0);
    capturePassedWheel(routes, "horizontal", 0, 0, 0);
    String receipt = System.getProperty("rnbase.wheel.parentReceipt");
    if (receipt != null) Files.writeString(Path.of(receipt), routes.toString(2) + "\n");
  }

  private void capturePassedWheel(JSONObject routes, String mode, float deltaX, float deltaY,
      int modifiers) throws Exception {
    scroll.scrollTo(0, INITIAL_SCROLL);
    parentWheelCalls = 0;
    send(-deltaX, -deltaY, modifiers, InputDevice.SOURCE_MOUSE, MotionEvent.ACTION_SCROLL);
    assertEquals(mode, 1, parentWheelCalls);
    assertEquals("5", input.getText().toString());
    assertTrue(mode, EventBridge.events.isEmpty());
    JSONObject sample = new JSONObject();
    sample.put("deltaX", deltaX);
    sample.put("deltaY", deltaY);
    sample.put("ctrlKey", (modifiers & KeyEvent.META_CTRL_MASK) != 0);
    sample.put("parentCalls", parentWheelCalls);
    sample.put("emittedEvents", EventBridge.events.size());
    routes.append(mode, sample);
  }

  private void captureWheel(JSONArray payloads, float deltaX, float deltaY, int modifiers,
      int expectedDirection) throws Exception {
    int count = EventBridge.events.size();
    // Android scroll axes increase opposite to the wheel deltas in the public event.
    assertTrue(send(-deltaX, -deltaY, modifiers, InputDevice.SOURCE_MOUSE, MotionEvent.ACTION_SCROLL));
    assertEquals(INITIAL_SCROLL, scroll.getScrollY());
    assertEquals(count + 1, EventBridge.events.size());
    Event<?> event = EventBridge.events.get(count);
    assertEquals("topNumberFieldWheel", event.getEventName());
    assertEquals(REGISTRATION_TAG, event.getViewTag());
    assertFalse(event.canCoalesce());
    WritableMap payload = data(event);
    assertEquals(INPUT_TAG, payload.getInt("inputTag"));
    assertEquals(expectedDirection, payload.getInt("direction"));
    assertEquals(deltaX, payload.getDouble("deltaX"), 0);
    assertEquals(deltaY, payload.getDouble("deltaY"), 0);
    assertTrue(payload.getBoolean("defaultPrevented"));
    assertEquals((modifiers & KeyEvent.META_SHIFT_MASK) != 0, payload.getBoolean("shiftKey"));
    assertEquals((modifiers & KeyEvent.META_ALT_MASK) != 0, payload.getBoolean("altKey"));
    payloads.put(new JSONObject(payload.toHashMap()));
  }

  private void expectParentScroll() {
    expectParentScroll(0, 0);
  }

  private void expectParentScroll(float horizontal, int modifiers) {
    scroll.scrollTo(0, INITIAL_SCROLL);
    assertTrue(send(horizontal, -1, modifiers, InputDevice.SOURCE_MOUSE, MotionEvent.ACTION_SCROLL));
    assertTrue(scroll.getScrollY() > INITIAL_SCROLL);
    assertTrue(EventBridge.events.isEmpty());
  }

  private boolean send(float horizontal, float vertical, int modifiers, int source, int action) {
    MotionEvent.PointerProperties pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = source == InputDevice.SOURCE_MOUSE
        ? MotionEvent.TOOL_TYPE_MOUSE : MotionEvent.TOOL_TYPE_STYLUS;
    MotionEvent.PointerCoords coordinates = new MotionEvent.PointerCoords();
    coordinates.x = 16;
    coordinates.y = input.getTop() - scroll.getScrollY() + 12;
    coordinates.setAxisValue(MotionEvent.AXIS_HSCROLL, horizontal);
    coordinates.setAxisValue(MotionEvent.AXIS_VSCROLL, vertical);
    MotionEvent event = MotionEvent.obtain(1, ++time, action, 1,
        new MotionEvent.PointerProperties[] { pointer },
        new MotionEvent.PointerCoords[] { coordinates },
        modifiers, 0, 1, 1, 0, 0, source, 0);
    try {
      return scroll.dispatchGenericMotionEvent(event);
    } finally {
      event.recycle();
    }
  }

  private static WritableMap data(Event<?> event) throws Exception {
    Method method = event.getClass().getDeclaredMethod("getEventData");
    method.setAccessible(true);
    return (WritableMap) method.invoke(event);
  }
}
