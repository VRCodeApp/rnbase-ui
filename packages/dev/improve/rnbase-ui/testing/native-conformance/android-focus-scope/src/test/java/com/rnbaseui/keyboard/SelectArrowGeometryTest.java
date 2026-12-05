package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.graphics.Rect;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.PixelUtil;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.scroll.ReactScrollView;
import com.facebook.react.views.scroll.ReactScrollViewManager;
import java.nio.file.Path;
import java.time.Duration;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Assume;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp-mdpi", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class,
})
public class SelectArrowGeometryTest {
  @Test public void replayPublicArrowInTheActivity() throws Exception {
    String directory = System.getProperty("rnbase.selectArrowGeometryExchange");
    Assume.assumeNotNull(directory);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    Path exchange = Path.of(directory);
    JSONArray scenarios = ToolbarFocusTest.read(exchange.resolve("scenarios.json"), 300).getJSONArray("cases");
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    ReactFeatureFlags.dispatchPointerEvents = true;
    try {
      for (int index = 0; index < scenarios.length(); index++) {
        var scenario = scenarios.getJSONObject(index);
        RuntimeEnvironment.setQualifiers("w400dp-h720dp-" + scenario.getInt("dpi") + "dpi");
        replay(exchange, scenario.getString("id"), scenario.getInt("dpi"));
      }
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = false;
    }
  }

  private static void replay(Path exchange, String id, int dpi) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      var activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      float density = PixelUtil.getDisplayMetricDensity();
      assertEquals(dpi / 160f, density, 0);
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "SelectArrowGeometry", 1);
      var root = PopupFinalFocusTest.inputRoot(context, false);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      var projection = new ToolbarFocusTest.Projection(context, root, true);
      var manager = new ReactScrollViewManager();
      PopupFinalFocusTest.collectEvents(true);

      for (int index = 0; ; index++) {
        String prefix = id + "-" + index;
        var request = ToolbarFocusTest.read(exchange.resolve(prefix + "-request.json"), index == 0 ? 300 : 45);
        String action = request.getString("action");
        if (action.equals("done")) return;
        projection.mount(request.getJSONObject("tree"));
        var viewport = (ReactScrollView) root.findViewById(request.getInt("viewport"));
        var popup = (ReactScrollView) root.findViewById(request.getInt("popup"));
        View arrow = root.findViewById(request.getInt("arrow"));
        assertNotNull(viewport);
        assertNotNull(popup);
        assertNotNull(arrow);
        var scrollers = new JSONArray();
        for (var entry : projection.previous.entrySet()) {
          View view = projection.mounted.get(entry.getKey());
          if (view.isAttachedToWindow()) {
            view.setVisibility("none".equals(entry.getValue().optString("display")) ? View.GONE : View.VISIBLE);
            if (view instanceof ReactScrollView) scrollers.put(view.getId());
          }
        }

        var geometry = request.getJSONObject("geometry");
        int viewportHeight = px(geometry.getDouble("height"));
        int contentHeight = px(geometry.getDouble("content"));
        var originalItems = geometry.getJSONArray("rows");
        var content = (ViewGroup) viewport.getChildAt(0);
        var layoutEvents = new JSONArray();
        var receipts = new JSONArray();
        if (index == 0) {
          frame(root, 0, 0, px(400), px(690));
          for (int child = 0; child < root.getChildCount(); child++) {
            layout(projection, root.getChildAt(child), popup, viewport, viewportHeight, contentHeight, originalItems);
          }
          layoutEvents.put(layoutEvent(viewport)).put(layoutEvent(content));
          scroll(manager, viewport, 0, geometry.getDouble("offset"), false, "setup", receipts);
        }
        for (View view : projection.mounted.values()) {
          var props = projection.previous.get(view.getId());
          String testId = props.optString("testID");
          if ((testId.equals("up") || testId.equals("down")) && view.isAttachedToWindow()) {
            layoutArrow(view, props);
          }
        }

        var commands = request.getJSONArray("commands");
        for (int n = 0; n < commands.length(); n++) {
          var command = commands.getJSONObject(n);
          var target = (ReactScrollView) root.findViewById(command.getInt("tag"));
          assertNotNull("mounted command target", target);
          JSONArray args = command.getJSONArray("args");
          scroll(manager, target, args.getDouble(0), args.getDouble(1), args.getBoolean(2), "arrow", receipts);
        }
        if (action.equals("hover")) hover(activity, viewport, geometry.getString("direction"), viewportHeight);
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(20));
        var nativeEvents = PopupFinalFocusTest.collectEvents(true);
        for (int event = 0; event < nativeEvents.length(); event++) layoutEvents.put(nativeEvents.get(event));

        var bounds = new JSONObject();
        var visible = new JSONObject();
        var offsets = new JSONObject();
        var viewportClip = new Rect();
        assertTrue(viewport.getGlobalVisibleRect(viewportClip));
        for (View view : projection.mounted.values()) {
          if (!view.isAttachedToWindow()) continue;
          int[] position = new int[2];
          view.getLocationInWindow(position);
          String tag = Integer.toString(view.getId());
          bounds.put(tag, rect(position[0], position[1], view.getWidth(), view.getHeight(), density));
          if (view instanceof ReactScrollView scroller) offsets.put(tag, scroller.getScrollY());
          var clip = new Rect();
          if (view.isShown() && view.getGlobalVisibleRect(clip)) {
            // RN applies overflow clipping while drawing. Android's global rect can include offscreen rows.
            String testId = projection.previous.get(view.getId()).optString("testID");
            if ((testId.startsWith("item-") || testId.equals("up") || testId.equals("down"))
                && !clip.intersect(viewportClip)) continue;
            visible.put(tag, rect(clip.left, clip.top, clip.width(), clip.height(), density));
          }
        }
        assertTrue(activity.getWindow().getDecorView().hasWindowFocus());
        ToolbarFocusTest.write(exchange.resolve(prefix + "-result.json"), new JSONObject()
            .put("bounds", bounds).put("visible", visible).put("events", layoutEvents).put("offsets", offsets)
            .put("density", density).put("scrollers", scrollers).put("kind", viewport.getClass().getSimpleName())
            .put("viewportPx", viewport.getHeight()).put("contentPx", content.getHeight())
            .put("offsetPx", viewport.getScrollY()).put("receipts", receipts));
      }
    }
  }

  private static void layout(ToolbarFocusTest.Projection projection, View view, ReactScrollView popup,
      ReactScrollView viewport, int height, int content, JSONArray rows) throws Exception {
    String id = projection.previous.get(view.getId()).optString("testID");
    int left = 0;
    int top = 0;
    int width = px(200);
    int viewHeight = height;
    if (view == popup) {
      left = px(40);
      top = px(75);
    } else if (id.equals("up") || id.equals("down")) {
      // Arrow positioning depends on the mounted content parent's height.
      return;
    } else if (id.startsWith("item-")) {
      JSONArray row = rows.getJSONArray(Integer.parseInt(id.substring(5)));
      top = px(row.getDouble(0));
      viewHeight = px(row.getDouble(0) + row.getDouble(1)) - top;
    } else if (view.getParent() == viewport || id.equals("spacer")) {
      viewHeight = content;
    } else if (id.equals("trigger")) {
      viewHeight = px(36);
    } else if (view instanceof RnbaseHardwareKeyScope scope && scope.getChildCount() == 0) {
      width = viewHeight = 0;
    } else if (view != viewport && view.getParent() != popup) {
      width = px(400);
      viewHeight = px(690);
    }
    if (view instanceof ViewGroup group) {
      for (int index = 0; index < group.getChildCount(); index++) {
        layout(projection, group.getChildAt(index), popup, viewport, height, content, rows);
      }
    }
    frame(view, left, top, width, viewHeight);
  }

  static void frame(View view, int left, int top, int width, int height) {
    view.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
    view.layout(left, top, left + width, top + height);
  }

  static JSONObject layoutEvent(View view) throws Exception {
    float density = PixelUtil.getDisplayMetricDensity();
    var layout = new JSONObject().put("x", view.getLeft() / density).put("y", view.getTop() / density)
        .put("width", view.getWidth() / density).put("height", view.getHeight() / density);
    return new JSONObject().put("tag", view.getId()).put("type", "topLayout")
        .put("payload", new JSONObject().put("layout", layout));
  }

  private static int px(double dp) {
    return Math.round(PixelUtil.toPixelFromDIP(dp));
  }

  private static void layoutArrow(View arrow, JSONObject props) {
    boolean shown = arrow.getVisibility() == View.VISIBLE;
    int top = props.has("top") ? px(props.optDouble("top"))
        : ((View) arrow.getParent()).getHeight() - px(12) - px(props.optDouble("bottom", 0));
    frame(arrow, 0, top, shown ? px(200) : 0, shown ? px(12) : 0);
  }

  static JSONArray rect(int x, int y, int width, int height, float density) throws Exception {
    return new JSONArray().put(x / (double) density).put(y / (double) density)
        .put(width / (double) density).put(height / (double) density);
  }

  static void scroll(ReactScrollViewManager manager, ReactScrollView target, double x,
      double y, boolean animated, String origin, JSONArray receipts) throws Exception {
    int before = target.getScrollY();
    manager.receiveCommand(target, "scrollTo", JavaOnlyArray.of(x, y, animated));
    receipts.put(new JSONObject().put("origin", origin).put("tag", target.getId())
        .put("args", new JSONArray().put(x).put(y).put(animated))
        .put("beforePx", before).put("afterPx", target.getScrollY()));
  }

  private static void hover(Activity activity, View viewport, String direction, int viewportHeight) {
    int[] position = new int[2];
    viewport.getLocationInWindow(position);
    var pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = MotionEvent.TOOL_TYPE_MOUSE;
    var coords = new MotionEvent.PointerCoords();
    coords.x = position[0] + px(40);
    coords.y = position[1] + px(4) + (direction.equals("up") ? 0 : viewportHeight - px(12));
    long now = SystemClock.uptimeMillis();
    var motion = MotionEvent.obtain(now, now, MotionEvent.ACTION_HOVER_MOVE, 1,
        new MotionEvent.PointerProperties[]{pointer}, new MotionEvent.PointerCoords[]{coords},
        0, 0, 1, 1, 0, 0, InputDevice.SOURCE_MOUSE, 0);
    try {
      activity.dispatchGenericMotionEvent(motion);
    } finally {
      motion.recycle();
    }
  }
}
