package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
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
import android.widget.FrameLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.JSKeyDispatcher;
import com.facebook.react.uimanager.JSPointerDispatcher;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
import java.nio.file.Path;
import java.time.Duration;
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
    ToolbarFocusTest.EventBoundary.class, AndroidMenuTabBridgeTest.MapFactory.class,
    PopupListScrollTest.MouseCursor.class,
})
public class PopupListMouseLeaveTest {
  @Test public void dispatchPopupMouseTransitionsInWindow() throws Exception {
    String exchange = System.getProperty("rnbase.popupMouseLeaveExchange");
    Assume.assumeNotNull(exchange);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    Path directory = Path.of(exchange);
    var scenarios = new JSONArray(PopupListScrollTest.read(directory.resolve("leave-scenarios.json")));
    for (int index = 0; index < scenarios.length(); index++) {
      replay(directory, scenarios.getString(index));
    }
  }

  private static void replay(Path directory, String id) throws Exception {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return true; }
      @Override public boolean enableImperativeFocus() { return true; }
      @Override public boolean enableImperativeEvents() { return true; }
    });
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Activity activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "PopupListMouseLeave", 1);
      var transport = ToolbarFocusTest.EventBoundary.getEventDispatcher(context);
      var capturedHover = new JSONArray[1];
      var dispatchedKeyFocus = new int[]{View.NO_ID};
      var root = new FrameLayout(activity) {
        final JSPointerDispatcher pointer = new JSPointerDispatcher(this);
        final JSKeyDispatcher keys = new JSKeyDispatcher();

        @Override public boolean onInterceptHoverEvent(MotionEvent event) {
          if (capturedHover[0] != null) capturedHover[0].put(event.getActionMasked());
          pointer.handleMotionEvent(event, transport, true);
          return super.onInterceptHoverEvent(event);
        }

        @Override public boolean onHoverEvent(MotionEvent event) {
          pointer.handleMotionEvent(event, transport, false);
          return super.onHoverEvent(event);
        }

        @Override public boolean dispatchTouchEvent(MotionEvent event) {
          pointer.handleMotionEvent(event, transport, false);
          return super.dispatchTouchEvent(event);
        }

        @Override public boolean dispatchKeyEvent(KeyEvent event) {
          View focused = findFocus();
          dispatchedKeyFocus[0] = focused == null ? View.NO_ID : focused.getId();
          if (id.startsWith("select-")) {
            keys.setFocusedView(dispatchedKeyFocus[0]);
            keys.handleKeyEvent(event, transport, 1);
          }
          return super.dispatchKeyEvent(event);
        }
      };
      root.setId(1);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      var decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new PopupListScrollTest.Projection(context, root, true) {
        @Override void layout(View view, int left, int top, int width, int height) throws Exception {
          JSONObject props = previous.get(view.getId());
          if (id.startsWith("private-") && props.optString("position").equals("absolute")) {
            left = props.optInt("left", 0);
            top = props.optInt("top", 0);
            width = props.optInt("width", width);
          }
          String testId = props.optString("testID");
          if ("popup".equals(testId)) height = 150;
          super.layout(view, left, top, width, height);
          if ("row-2".equals(testId)) {
            var row = (android.view.ViewGroup) view;
            View child = row.getChildAt(0);
            assertEquals("nested", previous.get(child.getId()).optString("testID"));
            frame(child, 8, 4, 48, 21);
          }
        }
      };
      KeyEvent held = null;
      long mouseDownTime = 0;
      AndroidMenuTabBridgeTest.EventBridge.events.clear();

      for (int step = 0; ; step++) {
        String prefix = id + "-" + step;
        var request = new JSONObject(PopupListScrollTest.read(directory.resolve(prefix + "-request.json")));
        var action = request.getJSONObject("action");
        String name = action.getString("name");
        if (name.equals("done")) break;
        projection.layoutEvents = new JSONArray();
        projection.rejectedCommands = new JSONArray();
        capturedHover[0] = new JSONArray();
        dispatchedKeyFocus[0] = View.NO_ID;
        projection.apply(request);
        int hit = View.NO_ID;
        JSONObject input = new JSONObject();
        switch (name) {
          case "hover", "exit", "down", "up" -> {
            int x = name.equals("exit") ? root.getWidth() + 10 : action.getInt("x");
            int y = action.getInt("y");
            if (!name.equals("exit")) hit = TouchTargetHelper.findTargetTagForTouch(x, y, root);
            long now = SystemClock.uptimeMillis();
            if (name.equals("down")) mouseDownTime = now;
            long downTime = name.equals("up") && mouseDownTime != 0 ? mouseDownTime : now;
            var motion = mouse(name, x, y, downTime, now);
            input.put("x", x).put("y", y).put("action", motion.getActionMasked())
                .put("rootWidth", root.getWidth()).put("eventTime", motion.getEventTime())
                .put("downTime", motion.getDownTime()).put("source", motion.getSource())
                .put("tool", motion.getToolType(0)).put("buttons", motion.getButtonState());
            int[] origin = new int[2];
            root.getLocationInWindow(origin);
            motion.offsetLocation(origin[0], origin[1]);
            dispatch(window, motion);
          }
          case "focus" -> {
            View target = root.findViewById(action.getInt("tag"));
            assertTrue(target.requestFocus());
          }
          case "enter-down", "enter-up" -> {
            if (name.equals("enter-down")) {
              long now = SystemClock.uptimeMillis();
              held = new KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ENTER, 0, 0,
                  1, 0, 0, InputDevice.SOURCE_KEYBOARD);
            }
            dispatch(window, name.equals("enter-down") ? held : KeyEvent.changeAction(held, KeyEvent.ACTION_UP));
          }
          case "settle" -> {}
          default -> throw new AssertionError(action);
        }
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(17));
        var hitPath = new JSONArray();
        for (View view = root.findViewById(hit); view != null && view != root;
            view = view.getParent() instanceof View parent ? parent : null) {
          hitPath.put(view.getId());
        }
        PopupListScrollTest.write(directory.resolve(prefix + "-result.json"),
            projection.result(hit, true, false).put("input", input).put("hoverIntercept", capturedHover[0])
                .put("keyFocus", dispatchedKeyFocus[0]).put("hitPath", hitPath));
      }
    }
  }

  private static void dispatch(Object window, InputEvent event) {
    // ViewRoot dispatches to the mounted Window and owns the queued event.
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
  }

  private static MotionEvent mouse(String name, int x, int y, long downTime, long time) {
    var properties = new MotionEvent.PointerProperties();
    properties.id = 0;
    properties.toolType = MotionEvent.TOOL_TYPE_MOUSE;
    var coordinates = new MotionEvent.PointerCoords();
    coordinates.x = x;
    coordinates.y = y;
    int action = switch (name) {
      case "hover" -> MotionEvent.ACTION_HOVER_MOVE;
      case "exit" -> MotionEvent.ACTION_HOVER_EXIT;
      case "down" -> MotionEvent.ACTION_DOWN;
      default -> MotionEvent.ACTION_UP;
    };
    return MotionEvent.obtain(downTime, time, action, 1,
        new MotionEvent.PointerProperties[]{properties}, new MotionEvent.PointerCoords[]{coordinates},
        0, name.equals("down") ? MotionEvent.BUTTON_PRIMARY : 0, 1, 1, 0, 0,
        InputDevice.SOURCE_MOUSE, 0);
  }
}
