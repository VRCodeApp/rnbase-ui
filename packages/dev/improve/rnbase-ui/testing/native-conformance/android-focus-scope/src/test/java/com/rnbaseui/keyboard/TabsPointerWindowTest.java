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
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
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
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class,
})
public class TabsPointerWindowTest {
  @Test public void dispatchesStockPointerPhasesOnPackedTabs() throws Exception {
    String location = System.getProperty("rnbase.tabsPointerExchange");
    Assume.assumeNotNull(location);
    Path exchange = Path.of(location);
    boolean genericKeys = Boolean.getBoolean("rnbase.tabsPointerGenericKeys");
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return genericKeys; }
      @Override public boolean enableImperativeFocus() { return Boolean.getBoolean("rnbase.tabsPointerImperative"); }
      @Override public boolean enableImperativeEvents() { return Boolean.getBoolean("rnbase.tabsPointerImperative"); }
    });
    boolean previous = ReactFeatureFlags.dispatchPointerEvents;
    ReactFeatureFlags.dispatchPointerEvents = Boolean.parseBoolean(System.getProperty("rnbase.tabsPointerEvents", "true"));
    try {
      var plans = ToolbarFocusTest.read(exchange.resolve("scenarios.json"), 120).getJSONArray("cases");
      assertTrue(plans.length() > 0);
      for (int i = 0; i < plans.length(); i++) replay(exchange, plans.getJSONObject(i), genericKeys);
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = previous;
    }
  }

  private static void replay(Path exchange, JSONObject plan, boolean genericKeys) throws Exception {
    RnbaseMouseModifiers mouse = null;
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      var activity = controller.get();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var app = new ContextMenuReleaseTest.ReleaseContext(activity);
      mouse = new RnbaseMouseModifiers(app);
      mouse.initialize();
      var pressProbe = ContextMenuReleaseTest.mousePressProbe("isNonPrimaryPress");
      var context = new ThemedReactContext(app, activity, "TabsPointer", 1);
      var root = PopupFinalFocusTest.inputRoot(context, genericKeys, ReactFeatureFlags.dispatchPointerEvents);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode",
          ClassParameter.from(boolean.class, false));
      var projection = new ToolbarFocusTest.Projection(context, root, false);
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
      long downTime = 0;
      KeyEvent keyDown = null;
      for (int step = 0; step < plan.getInt("packets"); step++) {
        var name = plan.getString("id") + "-" + step;
        JSONObject packet = ToolbarFocusTest.read(exchange.resolve(name + "-send.json"), 45);
        projection.apply(packet);
        String action = packet.getString("action");
        int targetTag = packet.optInt("target", View.NO_ID);
        var target = root.findViewById(targetTag);
        int before = focused(decor);
        int hit = View.NO_ID;
        switch (action) {
          case "focus" -> {
            assertNotNull(target);
            assertTrue(target.requestFocusFromTouch());
            assertEquals(targetTag, focused(decor));
          }
          case "hover", "down", "up", "cancel" -> {
            assertNotNull(target);
            int[] position = new int[2];
            int[] origin = new int[2];
            target.getLocationInWindow(position);
            root.getLocationInWindow(origin);
            float x = position[0] + target.getWidth() / 2f;
            float y = position[1] + target.getHeight() / 2f;
            hit = TouchTargetHelper.findTargetTagForTouch(x - origin[0], y - origin[1], root);
            assertEquals("Pointer hits the projected tab", targetTag, hit);
            if (action.equals("down") || action.equals("hover")) downTime = SystemClock.uptimeMillis();
            dispatch(window, motion(packet, downTime, x, y));
          }
          case "arrow-down", "key-down" -> {
            int code = switch (packet.optString("key", "ArrowRight")) {
              case "Tab" -> KeyEvent.KEYCODE_TAB;
              case "Enter" -> KeyEvent.KEYCODE_ENTER;
              case "Space" -> KeyEvent.KEYCODE_SPACE;
              case "ArrowRight" -> KeyEvent.KEYCODE_DPAD_RIGHT;
              default -> throw new AssertionError(packet);
            };
            long time = SystemClock.uptimeMillis();
            keyDown = new KeyEvent(time, time, KeyEvent.ACTION_DOWN, code,
                0, 0, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
            dispatch(window, keyDown);
          }
          case "arrow-up", "key-up" -> {
            assertNotNull(keyDown);
            dispatch(window, KeyEvent.changeAction(keyDown, KeyEvent.ACTION_UP));
          }
          case "settle", "ref-focus" -> {}
          default -> throw new AssertionError(action);
        }
        assertTrue(decor.hasWindowFocus());
        assertSame(activity.getWindow().getCurrentFocus(), decor.findFocus());
        var selected = new JSONArray();
        var rects = new JSONArray();
        var tags = packet.getJSONArray("tabs");
        for (int i = 0; i < tags.length(); i++) {
          View tab = root.findViewById(tags.getInt(i));
          assertNotNull(tab);
          selected.put(tab.isSelected());
          int[] location = new int[2];
          tab.getLocationInWindow(location);
          rects.put(new JSONArray().put(location[0]).put(location[1]).put(tab.getWidth()).put(tab.getHeight()));
        }
        var result = new JSONObject()
            .put("before", before).put("focus", focused(decor)).put("touchMode", decor.isInTouchMode())
            .put("hit", hit).put("selected", selected).put("rects", rects)
            .put("events", PopupFinalFocusTest.collectEvents(true));
        ContextMenuReleaseTest.recordPressOwnership(result, mouse, pressProbe, "nonPrimaryPress", false);
        ContextMenuReleaseTest.recordReleaseOwnership(result, mouse);
        ToolbarFocusTest.write(exchange.resolve(name + "-receive.json"), result);
      }
    } finally {
      if (mouse != null) mouse.invalidate();
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
    }
  }

  private static int focused(View decor) {
    return decor.findFocus() == null ? View.NO_ID : decor.findFocus().getId();
  }

  private static MotionEvent motion(JSONObject packet, long downTime, float x, float y) throws Exception {
    int action = switch (packet.getString("action")) {
      case "hover" -> MotionEvent.ACTION_HOVER_MOVE;
      case "down" -> MotionEvent.ACTION_DOWN;
      case "up" -> MotionEvent.ACTION_UP;
      case "cancel" -> MotionEvent.ACTION_CANCEL;
      default -> throw new AssertionError(packet);
    };
    boolean mouse = !packet.optBoolean("touch");
    int buttons = mouse && action == MotionEvent.ACTION_DOWN
        ? packet.optInt("buttons", MotionEvent.BUTTON_PRIMARY) : 0;
    var pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = mouse ? MotionEvent.TOOL_TYPE_MOUSE : MotionEvent.TOOL_TYPE_FINGER;
    var coords = new MotionEvent.PointerCoords();
    coords.x = x;
    coords.y = y;
    coords.pressure = action == MotionEvent.ACTION_DOWN ? 1 : 0;
    return MotionEvent.obtain(downTime, SystemClock.uptimeMillis(), action, 1,
        new MotionEvent.PointerProperties[]{pointer}, new MotionEvent.PointerCoords[]{coords},
        0, buttons, 1, 1, 0, 0, mouse ? InputDevice.SOURCE_MOUSE : InputDevice.SOURCE_TOUCHSCREEN, 0);
  }

  private static void dispatch(Object window, InputEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent",
        ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }
}
