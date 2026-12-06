package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import com.facebook.react.ReactRootView;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
import com.facebook.react.views.view.ReactViewGroup;
import java.nio.file.Path;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Assume;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp-mdpi", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class,
})
public class ToastFocusWindowTest {
  public static class KeyboardActivity extends Activity {
    private JSONArray delegated = new JSONArray();

    @Override public boolean onKeyDown(int code, KeyEvent event) {
      recordKey(event);
      return super.onKeyDown(code, event);
    }

    @Override public boolean onKeyUp(int code, KeyEvent event) {
      recordKey(event);
      return super.onKeyUp(code, event);
    }

    private void recordKey(KeyEvent event) {
      delegated.put(new JSONArray().put(event.getKeyCode()).put(event.getAction())
          .put(tag(getWindow().getDecorView().findFocus())));
    }

    JSONArray takeDelegatedKeys() {
      JSONArray keys = delegated;
      delegated = new JSONArray();
      return keys;
    }
  }

  @Test public void exchangesPackedToastFocus() throws Exception {
    String path = System.getProperty("rnbase.toastFocusExchange");
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    boolean genericKeys = Boolean.getBoolean("rnbase.toastFocusGenericKeys");
    boolean stockFlags = Boolean.getBoolean("rnbase.toastFocusStockFlags");
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return genericKeys; }
      @Override public boolean enableImperativeFocus() { return !stockFlags; }
      @Override public boolean enableImperativeEvents() { return !stockFlags; }
    });
    Path directory = Path.of(path);
    try (var startup = Robolectric.buildActivity(Activity.class).setup().visible()) {
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(startup.get());
    }
    ToolbarFocusTest.write(directory.resolve("android-ready.json"), new JSONObject());
    JSONArray ids = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 240).getJSONArray("ids");
    boolean previousPointerEvents = ReactFeatureFlags.dispatchPointerEvents;
    try {
      for (int i = 0; i < ids.length(); i++) {
        String id = ids.getString(i);
        boolean pointerReplay = id.startsWith("viewport-641") || id.startsWith("viewport-666");
        ReactFeatureFlags.dispatchPointerEvents = pointerReplay;
        replay(directory, id, genericKeys, pointerReplay);
      }
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = previousPointerEvents;
    }
  }

  private static void replay(Path directory, String id, boolean genericKeys, boolean pointerReplay) throws Exception {
    try (var controller = Robolectric.buildActivity(KeyboardActivity.class).setup().visible()) {
      KeyboardActivity activity = controller.get();
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "Toast focus", 1);
      boolean activityMouse = id.matches("viewport-(162|180|199|219|246|350|mouse-.*)");
      var root = genericKeys || pointerReplay || id.equals("root-715") || activityMouse
          ? PopupFinalFocusTest.inputRoot(context, genericKeys, pointerReplay)
          : new ReactRootView(context);
      root.setIsFabric(true);
      root.setRootViewTag(1);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new ToolbarFocusTest.Projection(context, root, true);
      PopupFinalFocusTest.collectEvents(true);

      var focusChanges = new JSONArray();
      decor.getViewTreeObserver().addOnGlobalFocusChangeListener((from, to) ->
          focusChanges.put(new JSONArray().put(tag(from)).put(tag(to))));
      int recordedChanges = 0;
      KeyEvent pressed = null;
      long contactTime = 0;
      for (int step = 0; ; step++) {
        String packet = id + "-" + step;
        var request = ToolbarFocusTest.read(directory.resolve(packet + "-send.json"), 45);
        String action = request.getString("action");
        if (action.equals("done")) return;

        projection.mount(request.getJSONObject("tree"));
        JSONArray observed = request.optJSONArray("observe");
        if (observed != null) {
          for (int index = 0; index < observed.length(); index++) {
            int tag = observed.getInt(index);
            View view = root.findViewById(tag);
            if (view != null) {
              // Fabric applies Yoga display independently of ReactViewManager property updates.
              view.setVisibility(projection.previous.get(tag).optString("display").equals("none")
                  ? View.GONE : View.VISIBLE);
            }
          }
        }
        PopupFinalFocusTest.layoutPopupWindow(root, projection);
        root.getViewTreeObserver().dispatchOnGlobalLayout();
        root.getViewTreeObserver().dispatchOnPreDraw();
        shadowOf(Looper.getMainLooper()).idle();
        int beforeCommands = tag(decor.findFocus());
        projection.applyCommands(request.getJSONArray("commands"));
        View before = decor.findFocus();
        var result = new JSONObject().put("before", tag(before)).put("beforeCommands", beforeCommands);
        switch (action) {
          case "focus" -> {
            View target = root.findViewById(request.getInt("target"));
            assertNotNull(packet, target);
            assertTrue(packet, target.requestFocus());
            assertSame(packet, target, decor.findFocus());
          }
          case "click" -> {
            View target = root.findViewById(request.getInt("target"));
            assertNotNull(packet, target);
            assertTrue(packet, target.isEnabled());
            assertTrue(packet, target.performClick());
          }
          case "hover", "mouse-down", "mouse-up", "touch-down", "touch-move", "touch-up" -> {
            View target = root.findViewById(request.getInt("target"));
            assertNotNull(packet, target);
            if (action.endsWith("-down")) contactTime = SystemClock.uptimeMillis();
            sendMotion(window, root, target, action, contactTime, result);
          }
          case "down" -> {
            long now = SystemClock.uptimeMillis();
            String key = request.getString("key");
            int modifiers = key.equals("Shift+Tab") ? KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON : 0;
            pressed = new KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode(key), 0,
                modifiers, -1, 0, 0, InputDevice.SOURCE_KEYBOARD);
            dispatch(window, pressed);
          }
          case "up" -> {
            assertNotNull(packet, pressed);
            dispatch(window, KeyEvent.changeAction(pressed, KeyEvent.ACTION_UP));
          }
          case "repeat" -> {
            assertNotNull(packet, pressed);
            dispatch(window, KeyEvent.changeTimeRepeat(pressed, SystemClock.uptimeMillis(), 1));
          }
          case "settle" -> {}
          case "frame" -> shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(16));
          default -> throw new AssertionError(action);
        }
        View focused = decor.findFocus();
        assertSame(packet, focused, root.findFocus());
        assertSame(packet, focused, activity.getWindow().getCurrentFocus());
        if (focused != null) {
          assertSame(packet, ReactViewGroup.class, focused.getClass());
          assertSame(packet, projection.mounted.get(focused.getId()), focused);
        }
        assertTrue(packet, decor.hasWindowFocus());
        var ancestors = new JSONArray();
        for (View ancestor = focused; ancestor != null;
            ancestor = ancestor.getParent() instanceof View view ? view : null) {
          ancestors.put(ancestor.getId());
        }
        if (observed != null && observed.length() > 0) {
          JSONObject hosts = new JSONObject();
          for (int index = 0; index < observed.length(); index++) {
            int tag = observed.getInt(index);
            View view = root.findViewById(tag);
            if (view != null) assertSame(packet, projection.mounted.get(tag), view);
            hosts.put(Integer.toString(tag), view == null ? JSONObject.NULL : new JSONObject()
                .put("identity", System.identityHashCode(view))
                .put("focusable", view.isFocusable())
                .put("shown", view.isShown()));
          }
          JSONArray moved = new JSONArray();
          while (recordedChanges < focusChanges.length()) moved.put(focusChanges.get(recordedChanges++));
          result.put("hosts", hosts).put("focusChanges", moved);
        }
        ToolbarFocusTest.write(directory.resolve(packet + "-receive.json"), result
            .put("focus", tag(focused))
            .put("ancestors", ancestors)
            .put("delegated", activity.takeDelegatedKeys())
            .put("genericKeys", genericKeys)
            .put("imperativeFocus", ReactNativeFeatureFlags.enableImperativeFocus())
            .put("imperativeEvents", ReactNativeFeatureFlags.enableImperativeEvents())
            .put("events", PopupFinalFocusTest.collectEvents(true)));
      }
    }
  }

  private static int tag(View view) {
    return view == null ? View.NO_ID : view.getId();
  }

  private static void sendMotion(Object window, ReactRootView root, View target, String action,
      long contactTime, JSONObject result) throws Exception {
    boolean mouse = !action.startsWith("touch-");
    int phase = switch (action) {
      case "hover" -> MotionEvent.ACTION_HOVER_MOVE;
      case "mouse-down", "touch-down" -> MotionEvent.ACTION_DOWN;
      case "touch-move" -> MotionEvent.ACTION_MOVE;
      case "mouse-up", "touch-up" -> MotionEvent.ACTION_UP;
      default -> throw new IllegalArgumentException(action);
    };
    int[] location = new int[2];
    int[] origin = new int[2];
    target.getLocationInWindow(location);
    root.getLocationInWindow(origin);
    var coords = new MotionEvent.PointerCoords();
    coords.x = location[0] + target.getWidth() / 2f;
    coords.y = location[1] + target.getHeight() / 2f;
    if (!mouse && phase != MotionEvent.ACTION_DOWN) coords.y += 20;
    boolean held = phase == MotionEvent.ACTION_DOWN || phase == MotionEvent.ACTION_MOVE;
    coords.pressure = held ? 1 : 0;
    var pointer = new MotionEvent.PointerProperties();
    pointer.id = mouse ? 1 : 0;
    pointer.toolType = mouse ? MotionEvent.TOOL_TYPE_MOUSE : MotionEvent.TOOL_TYPE_FINGER;
    long now = SystemClock.uptimeMillis();
    var event = MotionEvent.obtain(phase == MotionEvent.ACTION_HOVER_MOVE ? now : contactTime,
        now, phase, 1, new MotionEvent.PointerProperties[]{pointer},
        new MotionEvent.PointerCoords[]{coords}, 0,
        mouse && held ? MotionEvent.BUTTON_PRIMARY : 0, 1, 1, 0, 0,
        mouse ? InputDevice.SOURCE_MOUSE : InputDevice.SOURCE_TOUCHSCREEN, 0);
    result.put("hit", TouchTargetHelper.findTargetTagForTouch(coords.x - origin[0], coords.y - origin[1], root))
        .put("point", new JSONArray().put(coords.x).put(coords.y))
        .put("contact", new JSONObject().put("source", event.getSource())
            .put("buttons", event.getButtonState()).put("pointer", event.getPointerId(0))
            .put("time", event.getEventTime()));
    dispatch(window, event);
  }

  private static void dispatch(Object window, InputEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }

  private static int keyCode(String key) {
    return switch (key) {
      case "Enter" -> KeyEvent.KEYCODE_ENTER;
      case "F6" -> KeyEvent.KEYCODE_F6;
      case "Tab", "Shift+Tab" -> KeyEvent.KEYCODE_TAB;
      case "Escape" -> KeyEvent.KEYCODE_ESCAPE;
      default -> throw new IllegalArgumentException(key);
    };
  }
}
