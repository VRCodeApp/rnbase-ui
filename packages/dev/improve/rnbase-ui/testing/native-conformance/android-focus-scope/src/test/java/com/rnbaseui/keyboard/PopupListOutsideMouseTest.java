package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.MotionEvent;
import android.view.View;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.uimanager.DisplayMetricsHolder;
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
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class,
})
public class PopupListOutsideMouseTest {
  @Test public void dispatchesCoordinateMouseClicksThroughTheActivity() throws Exception {
    String path = System.getProperty("rnbase.popupOutsideMouseExchange");
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    assertFalse(ReactNativeFeatureFlags.enableKeyEvents());
    assertFalse(ReactNativeFeatureFlags.enableImperativeEvents());
    assertFalse(ReactNativeFeatureFlags.enableImperativeFocus());
    Path directory = Path.of(path);
    ToolbarFocusTest.write(directory.resolve("android-ready.json"), new JSONObject());
    JSONArray ids = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 180).getJSONArray("ids");
    boolean previous = ReactFeatureFlags.dispatchPointerEvents;
    // W3C pointer delivery is the same explicit setting used by the event exchange.
    ReactFeatureFlags.dispatchPointerEvents = true;
    try {
      for (int i = 0; i < ids.length(); i++) replay(directory, ids.getString(i));
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = previous;
    }
  }

  private static void replay(Path directory, String id) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Activity activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "Popup List Outside Mouse", 1);
      var root = PopupFinalFocusTest.inputRoot(context);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));

      var projection = new PopupListScrollTest.Projection(context, root, true) {
        @Override void layout(View view, int left, int top, int width, int height) throws Exception {
          JSONObject props = previous.get(view.getId());
          if (props.optString("position").equals("absolute") && props.optString("testID").isEmpty()) {
            left = props.optInt("left", 0);
            top = props.optInt("top", 0);
            int right = props.optInt("right", 0);
            int bottom = props.optInt("bottom", 0);
            if (!props.has("left") && props.has("width") && props.has("right")) {
              left = width - right - props.optInt("width");
            }
            width = Math.max(0, props.optInt("width", width - left - right));
            height = Math.max(0, props.optInt("height", height - top - bottom));
          }
          if (props.optString("testID").equals("popup")) height = 160;
          if (props.optString("testID").equals("outside-surface")) {
            top = 400;
            height = 40;
          }
          super.layout(view, left, top, width, height);
        }
      };
      PopupFinalFocusTest.collectEvents(true);
      long downTime = 0;
      for (int step = 0; ; step++) {
        String packet = id + "-" + step;
        JSONObject request = ToolbarFocusTest.read(directory.resolve(packet + "-send.json"), 120);
        JSONObject action = request.getJSONObject("action");
        String name = action.getString("name");
        if (name.equals("done")) return;
        projection.layoutEvents = new JSONArray();
        projection.rejectedCommands = new JSONArray();
        projection.apply(request);
        for (var entry : projection.previous.entrySet()) {
          View view = projection.mounted.get(entry.getKey());
          if (!view.isAttachedToWindow()) continue;
          view.setVisibility(entry.getValue().optString("display").equals("none") ? View.GONE : View.VISIBLE);
        }
        int hit = View.NO_ID;
        JSONObject input = null;
        var ancestors = new JSONArray();
        if (!name.equals("settle")) {
          JSONArray point = action.getJSONArray("point");
          float x = (float) point.getDouble(0);
          float y = (float) point.getDouble(1);
          hit = TouchTargetHelper.findTargetTagForTouch(x, y, root);
          for (View target = root.findViewById(hit); target != null;
              target = target.getParent() instanceof View parent ? parent : null) {
            ancestors.put(target.getId());
          }
          long time = SystemClock.uptimeMillis();
          int phase = switch (name) {
            case "hover" -> MotionEvent.ACTION_HOVER_MOVE;
            case "down" -> MotionEvent.ACTION_DOWN;
            case "up" -> MotionEvent.ACTION_UP;
            default -> throw new AssertionError(name);
          };
          if (phase == MotionEvent.ACTION_DOWN) downTime = time;
          int[] origin = new int[2];
          root.getLocationInWindow(origin);
          int buttons = phase == MotionEvent.ACTION_DOWN ? MotionEvent.BUTTON_PRIMARY : 0;
          var motion = mouse(x + origin[0], y + origin[1], phase, buttons,
              phase == MotionEvent.ACTION_HOVER_MOVE ? time : downTime, time);
          input = new JSONObject().put("point", point).put("action", motion.getActionMasked())
              .put("buttons", motion.getButtonState()).put("source", motion.getSource())
              .put("tool", motion.getToolType(0)).put("downTime", motion.getDownTime());
          ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, motion));
        }
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(17));
        assertTrue(id, decor.hasWindowFocus());
        assertSame(id, activity.getWindow().getCurrentFocus(), root.findFocus());
        ToolbarFocusTest.write(directory.resolve(packet + "-receive.json"),
            projection.result(hit, false, true).put("input", input).put("hitAncestors", ancestors));
      }
    }
  }

  private static MotionEvent mouse(float x, float y, int action, int buttons, long downTime, long time) {
    var properties = new MotionEvent.PointerProperties();
    properties.id = 0;
    properties.toolType = MotionEvent.TOOL_TYPE_MOUSE;
    var coords = new MotionEvent.PointerCoords();
    coords.x = x;
    coords.y = y;
    coords.pressure = buttons == MotionEvent.BUTTON_PRIMARY ? 1 : 0;
    return MotionEvent.obtain(downTime, time, action, 1,
        new MotionEvent.PointerProperties[]{properties}, new MotionEvent.PointerCoords[]{coords},
        0, buttons, 1, 1, 0, 0, InputDevice.SOURCE_MOUSE, 0);
  }
}
