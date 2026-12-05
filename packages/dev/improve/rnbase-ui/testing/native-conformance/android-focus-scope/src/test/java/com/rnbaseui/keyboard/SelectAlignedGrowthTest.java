package com.rnbaseui.keyboard;

import static com.rnbaseui.keyboard.SelectArrowGeometryTest.frame;
import static com.rnbaseui.keyboard.SelectArrowGeometryTest.layoutEvent;
import static com.rnbaseui.keyboard.SelectArrowGeometryTest.rect;
import static com.rnbaseui.keyboard.SelectArrowGeometryTest.scroll;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.graphics.Rect;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.PixelUtil;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.scroll.ReactScrollView;
import java.nio.file.Path;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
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
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h760dp-mdpi", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
})
public class SelectAlignedGrowthTest {
  @Test public void replayKeyboardGrowthInTheWindow() throws Exception {
    String path = System.getProperty("rnbase.selectArrowGeometryExchange");
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    Path exchange = Path.of(path);
    JSONArray trials = ToolbarFocusTest.read(exchange.resolve("growth-scenarios.json"), 300).getJSONArray("ids");
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableImperativeFocus() { return true; }
      @Override public boolean enableImperativeEvents() { return true; }
    });
    for (int index = 0; index < trials.length(); index++) replay(exchange, trials.getString(index));
  }

  private static void replay(Path exchange, String id) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      var activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      assertEquals(1f, PixelUtil.getDisplayMetricDensity(), 0);
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "SelectAlignedGrowth", 1);
      var root = PopupFinalFocusTest.inputRoot(context, false);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      var decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new ToolbarFocusTest.Projection(context, root, true);
      Map<Integer, Rect> layouts = new HashMap<>();
      KeyEvent held = null;
      PopupFinalFocusTest.collectEvents(true);

      for (int step = 0; ; step++) {
        String prefix = id + "-" + step;
        var request = ToolbarFocusTest.read(exchange.resolve(prefix + "-request.json"), step == 0 ? 300 : 45);
        String action = request.getString("action");
        if (action.equals("done")) return;
        projection.mount(request.getJSONObject("tree"));
        for (View view : projection.mounted.values()) {
          view.setVisibility("none".equals(projection.previous.get(view.getId()).optString("display"))
              ? View.GONE : View.VISIBLE);
        }
        View positioner = root.findViewById(request.optInt("positioner", View.NO_ID));
        var popup = (ReactScrollView) root.findViewById(request.optInt("popup", View.NO_ID));
        int maxHeight = request.getInt("maxHeight");
        frame(root, 0, 0, 400, 720);
        for (int index = 0; index < root.getChildCount(); index++) {
          place(projection, root.getChildAt(index), positioner, popup, maxHeight, 400, 720);
        }
        var events = new JSONArray();
        if (positioner != null && popup != null) {
          recordLayout(positioner, layouts, events);
          recordLayout(popup, layouts, events);
          recordLayout(popup.getChildAt(0), layouts, events);
        }

        var receipts = new JSONArray();
        var commands = request.getJSONArray("commands");
        for (int index = 0; index < commands.length(); index++) {
          var command = commands.getJSONObject(index);
          if (command.getString("name").equals("scrollTo")) {
            var scroller = (ReactScrollView) root.findViewById(command.getInt("tag"));
            assertSame(popup, scroller);
            var args = command.getJSONArray("args");
            scroll(projection.scrollViews, scroller, args.getDouble(0), args.getDouble(1),
                args.getBoolean(2), "reveal", receipts);
          } else {
            projection.applyCommands(new JSONArray().put(command));
          }
        }
        int focusBefore = focusTag(decor);
        if (action.equals("focus")) {
          View trigger = root.findViewById(request.getInt("trigger"));
          assertNotNull(trigger);
          assertTrue(trigger.requestFocus());
        } else if (action.equals("down")) {
          long now = SystemClock.uptimeMillis();
          held = new KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DPAD_DOWN,
              0, 0, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
          dispatch(window, held);
        } else if (action.equals("up")) {
          assertNotNull(held);
          dispatch(window, KeyEvent.changeAction(held, KeyEvent.ACTION_UP));
          held = null;
        }
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(17));
        assertTrue(decor.hasWindowFocus());
        assertSame(activity.getWindow().getCurrentFocus(), decor.findFocus());
        var nativeEvents = PopupFinalFocusTest.collectEvents(true);
        for (int index = 0; index < nativeEvents.length(); index++) events.put(nativeEvents.get(index));
        var bounds = new JSONObject();
        var visible = new JSONObject();
        var viewportClip = new Rect();
        if (popup != null) assertTrue(popup.getGlobalVisibleRect(viewportClip));
        for (View view : projection.mounted.values()) {
          if (!view.isAttachedToWindow()) continue;
          int[] position = new int[2];
          view.getLocationInWindow(position);
          String tag = Integer.toString(view.getId());
          bounds.put(tag, rect(position[0], position[1], view.getWidth(), view.getHeight(), 1));
          if (popup == null || !projection.previous.get(view.getId()).optString("testID").startsWith("item-")) continue;
          var clip = new Rect();
          if (view.isShown() && view.getGlobalVisibleRect(clip) && clip.intersect(viewportClip)) {
            visible.put(tag, rect(clip.left, clip.top, clip.width(), clip.height(), 1));
          }
        }
        ToolbarFocusTest.write(exchange.resolve(prefix + "-result.json"), new JSONObject()
            .put("focusBefore", focusBefore).put("focus", focusTag(decor)).put("bounds", bounds)
            .put("visible", visible).put("events", events).put("receipts", receipts)
            .put("offset", popup == null ? 0 : popup.getScrollY())
            .put("content", popup == null ? 0 : popup.getChildAt(0).getHeight())
            .put("viewport", popup == null ? 0 : popup.getHeight()));
      }
    }
  }

  private static void place(ToolbarFocusTest.Projection projection, View view, View positioner,
      ReactScrollView popup, int maxHeight, int width, int height) {
    var props = projection.previous.get(view.getId());
    String id = props.optString("testID");
    int left = 0;
    int top = 0;
    if (view == positioner) {
      left = props.optInt("left", 20);
      top = props.optInt("top", 320);
      width = 180;
      height = props.optInt("height", maxHeight);
    } else if (id.equals("trigger")) {
      left = 20;
      top = 530;
      width = 120;
      height = 30;
    } else if (id.equals("value") || id.startsWith("label-")) {
      left = 4;
      top = 6;
      width = 72;
      height = 18;
    } else if (id.startsWith("item-")) {
      top = 30 * Integer.parseInt(id.substring(5));
      height = 30;
    } else if (view.getParent() == popup) {
      height = 900;
    } else if (view instanceof RnbaseHardwareKeyScope scope && scope.getChildCount() == 0) {
      width = height = 0;
    }
    if (view instanceof ViewGroup group) {
      for (int index = 0; index < group.getChildCount(); index++) {
        place(projection, group.getChildAt(index), positioner, popup, maxHeight, width, height);
      }
    }
    frame(view, left, top, width, height);
  }

  private static void recordLayout(View view, Map<Integer, Rect> layouts, JSONArray events) throws Exception {
    var current = new Rect(view.getLeft(), view.getTop(), view.getRight(), view.getBottom());
    if (!current.equals(layouts.put(view.getId(), current))) events.put(layoutEvent(view));
  }

  private static int focusTag(View decor) {
    View focused = decor.findFocus();
    return focused == null ? View.NO_ID : focused.getId();
  }

  private static void dispatch(Object window, KeyEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
  }
}
