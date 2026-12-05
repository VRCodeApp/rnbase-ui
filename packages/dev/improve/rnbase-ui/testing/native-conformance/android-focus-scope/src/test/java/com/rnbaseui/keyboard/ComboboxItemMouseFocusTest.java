package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputEvent;
import android.view.MotionEvent;
import android.view.View;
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
import com.facebook.react.views.textinput.ReactEditText;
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
public class ComboboxItemMouseFocusTest {
  @Test public void dispatchOptionAndControlMouseInputInWindow() throws Exception {
    String exchange = System.getProperty("rnbase.comboboxItemMouseFocusExchange");
    Assume.assumeNotNull(exchange);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableImperativeFocus() { return true; }
      @Override public boolean enableImperativeEvents() { return true; }
    });
    ReactFeatureFlags.dispatchPointerEvents = true;
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Activity activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "ComboboxItemMouseFocus", 1);
      var root = PopupFinalFocusTest.inputRoot(context, false);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      var decor = activity.getWindow().getDecorView();
      var window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      assertTrue(decor.hasWindowFocus());
      var projection = new PopupListScrollTest.Projection(context, root, true) {
        @Override void layout(View view, int left, int top, int width, int height) throws Exception {
          if ("popup".equals(previous.get(view.getId()).optString("testID"))) height = 150;
          super.layout(view, left, top, width, height);
        }
      };
      var focusChanges = new JSONArray[1];
      decor.getViewTreeObserver().addOnGlobalFocusChangeListener((before, after) ->
          focusChanges[0].put(new JSONArray().put(tag(before)).put(tag(after))));
      focusChanges[0] = new JSONArray();
      Path directory = Path.of(exchange);
      int heldTarget = View.NO_ID;
      long downTime = 0;
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
      for (int step = 0; ; step++) {
        String prefix = "option-focus-" + step;
        var request = ToolbarFocusTest.read(directory.resolve(prefix + "-send.json"), 75);
        String action = request.getString("action");
        if (action.equals("done")) break;
        focusChanges[0] = new JSONArray();
        projection.layoutEvents = new JSONArray();
        projection.rejectedCommands = new JSONArray();
        projection.apply(request);
        int focusBefore = tag(decor.findFocus());
        View target = root.findViewById(request.optInt("target", View.NO_ID));
        int hit = View.NO_ID;
        var input = new JSONObject();
        if (!action.equals("settle")) {
          assertNotNull("Missing mounted target for " + action, target);
          assertTrue("Target is visible and measured", target.isShown()
              && target.getWidth() > 0 && target.getHeight() > 0);
          int phase = switch (action) {
            case "down" -> MotionEvent.ACTION_DOWN;
            case "up" -> MotionEvent.ACTION_UP;
            case "cancel" -> MotionEvent.ACTION_CANCEL;
            default -> throw new AssertionError(action);
          };
          if (phase == MotionEvent.ACTION_DOWN) {
            assertEquals(View.NO_ID, heldTarget);
            downTime = SystemClock.uptimeMillis();
            heldTarget = target.getId();
          } else {
            assertEquals(heldTarget, target.getId());
            heldTarget = View.NO_ID;
          }
          int[] origin = new int[2];
          int[] location = new int[2];
          root.getLocationInWindow(origin);
          target.getLocationInWindow(location);
          float x = location[0] + target.getWidth() / 2f;
          float y = location[1] + target.getHeight() / 2f;
          hit = TouchTargetHelper.findTargetTagForTouch(x - origin[0], y - origin[1], root);
          PopupFinalFocusTest.pointer(window, target, phase, downTime, MotionEvent.TOOL_TYPE_MOUSE);
          input.put("action", MotionEvent.actionToString(phase)).put("x", x).put("y", y)
              .put("downTime", downTime);
        }
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(17));
        var editor = (ReactEditText) root.findViewById(request.getInt("editor"));
        var row = root.findViewById(request.optInt("option", View.NO_ID));
        var result = projection.result(hit, true, false).put("input", input)
            .put("focusBefore", focusBefore).put("focusChanges", focusChanges[0])
            .put("editorText", editor.getText().toString()).put("heldTarget", heldTarget)
            .put("inTouchMode", decor.isInTouchMode());
        if (target != null) {
          result.put("targetFocusable", target.isFocusable());
          result.put("targetClass", target.getClass().getSimpleName());
        }
        if (row != null) {
          result.put("optionFocusable", row.isFocusable())
              .put("optionFocusableInTouchMode", row.isFocusableInTouchMode());
        }
        ToolbarFocusTest.write(directory.resolve(prefix + "-receive.json"), result);
      }
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = false;
    }
  }

  private static int tag(View view) {
    return view == null ? View.NO_ID : view.getId();
  }
}
