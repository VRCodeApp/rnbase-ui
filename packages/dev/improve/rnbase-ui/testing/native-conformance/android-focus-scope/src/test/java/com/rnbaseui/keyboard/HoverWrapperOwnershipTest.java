package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.graphics.Rect;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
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
public class HoverWrapperOwnershipTest {
  @Test public void dispatchesStockMouseHoverBetweenWrapperChildren() throws Exception {
    exchange("rnbase.hoverWrapperOwnershipExchange", false);
  }

  @Test public void dispatchesTooltipHoverAndFocusOnStockViews() throws Exception {
    exchange("rnbase.tooltipDisabledTargetExchange", true);
  }

  @Test public void measuresSharedPopupGeometry() throws Exception {
    exchange("rnbase.sharedPopupGeometryExchange", false);
  }

  private static void exchange(String property, boolean focusEvents) throws Exception {
    String path = System.getProperty(property);
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    if (focusEvents) {
      ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
        @Override public boolean enableImperativeEvents() { return true; }
      });
    }
    assertFalse(ReactNativeFeatureFlags.enableKeyEvents());
    assertEquals(focusEvents, ReactNativeFeatureFlags.enableImperativeEvents());
    assertFalse(ReactNativeFeatureFlags.enableImperativeFocus());
    boolean wasEnabled = ReactFeatureFlags.dispatchPointerEvents;
    ReactFeatureFlags.dispatchPointerEvents = true;
    Path directory = Path.of(path);
    try {
      ToolbarFocusTest.write(directory.resolve("android-ready.json"), new JSONObject());
      JSONArray ids = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 240).getJSONArray("ids");
      for (int i = 0; i < ids.length(); i++) replay(directory, ids.getString(i));
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = wasEnabled;
    }
  }

  private static void replay(Path directory, String id) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      var activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "Hover wrapper ownership", 1);
      var root = PopupFinalFocusTest.inputRoot(context);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      var projection = new ToolbarFocusTest.Projection(context, root, true);
      PopupFinalFocusTest.collectEvents(true);
      for (int step = 0; ; step++) {
        String name = id + "-" + step;
        var request = ToolbarFocusTest.read(directory.resolve(name + "-send.json"), 120);
        if (request.optBoolean("done")) return;
        var tree = request.getJSONObject("tree");
        projection.mount(tree);
        layout(root.findViewById(tree.getInt("tag")), tree, 0, 0);
        JSONArray point = request.optJSONArray("point");
        var result = new JSONObject();
        if (point != null) {
          float x = (float) point.getDouble(0);
          float y = (float) point.getDouble(1);
          int hit = TouchTargetHelper.findTargetTagForTouch(x, y, root);
          var ancestors = new JSONArray();
          for (View view = root.findViewById(hit); view != null;
              view = view.getParent() instanceof View parent ? parent : null) {
            ancestors.put(view.getId());
          }
          int[] origin = new int[2];
          root.getLocationInWindow(origin);
          MotionEvent motion = hover(x + origin[0], y + origin[1],
              request.optBoolean("enter") ? MotionEvent.ACTION_HOVER_ENTER : MotionEvent.ACTION_HOVER_MOVE);
          result.put("point", point).put("hit", hit).put("ancestors", ancestors)
              .put("rootOrigin", new JSONArray().put(origin[0]).put(origin[1]))
              .put("motion", new JSONArray().put(motion.getActionMasked()).put(motion.getSource())
                  .put(motion.getToolType(0)).put(motion.getButtonState()));
          ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, motion));
        }
        if (request.has("focus")) {
          View target = root.findViewById(request.getInt("focus"));
          assertTrue(target != null && target.isAttachedToWindow() && target.isShown());
          result.put("focusAccepted", target.requestFocus());
        }
        if (request.has("activate")) {
          View target = root.findViewById(request.getInt("activate"));
          assertTrue(target != null && target.isAttachedToWindow() && target.isShown());
          assertTrue("stock activation", target.performClick());
        }
        shadowOf(Looper.getMainLooper()).idle();
        assertTrue(decor.hasWindowFocus());
        assertSame(root.findFocus(), activity.getWindow().getCurrentFocus());
        if (request.optBoolean("inspectFocus")) {
          View focused = root.findFocus();
          result.put("focus", focused == null ? View.NO_ID : focused.getId());
        }
        JSONArray measure = request.optJSONArray("measure");
        if (measure != null) {
          var bounds = new JSONObject();
          for (int index = 0; index < measure.length(); index++) {
            int tag = measure.getInt(index);
            View view = root.findViewById(tag);
            if (view == null) continue;
            int[] location = new int[2];
            view.getLocationInWindow(location);
            var clip = new Rect();
            float opacity = 1;
            for (View ancestor = view; ancestor != null;
                ancestor = ancestor.getParent() instanceof View parent ? parent : null) {
              opacity *= ancestor.getAlpha();
            }
            boolean visible = opacity > 0 && view.isShown() && view.getGlobalVisibleRect(clip);
            var observation = new JSONObject()
                .put("bounds", new JSONArray().put(location[0]).put(location[1])
                    .put(view.getWidth()).put(view.getHeight()))
                .put("visible", visible ? new JSONArray().put(clip.left).put(clip.top)
                    .put(clip.width()).put(clip.height()) : JSONObject.NULL)
                .put("identity", System.identityHashCode(view));
            if (request.optBoolean("inspectFocus")) {
              var node = view.createAccessibilityNodeInfo();
              observation.put("enabled", view.isEnabled()).put("focusable", view.isFocusable())
                  .put("focused", view.isFocused()).put("axEnabled", node.isEnabled())
                  .put("axClickable", node.isClickable());
            }
            bounds.put(String.valueOf(tag), observation);
          }
          result.put("bounds", bounds).put("density", activity.getResources().getDisplayMetrics().density);
        }
        ToolbarFocusTest.write(directory.resolve(name + "-receive.json"),
            result.put("events", PopupFinalFocusTest.collectEvents(true)));
      }
    }
  }

  private static void layout(View view, JSONObject spec, int parentLeft, int parentTop) throws Exception {
    JSONArray rect = spec.getJSONArray("rect");
    int left = rect.getInt(0);
    int top = rect.getInt(1);
    int width = rect.getInt(2);
    int height = rect.getInt(3);
    var props = spec.getJSONObject("props");
    view.setVisibility(props.optString("display").equals("none") ? View.GONE : View.VISIBLE);
    view.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
    view.layout(left - parentLeft, top - parentTop, left - parentLeft + width, top - parentTop + height);
    JSONArray children = spec.getJSONArray("children");
    if (view instanceof ViewGroup group) {
      for (int i = 0; i < children.length(); i++) {
        layout(group.getChildAt(i), children.getJSONObject(i), left, top);
      }
    }
  }

  private static MotionEvent hover(float x, float y, int action) {
    var pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = MotionEvent.TOOL_TYPE_MOUSE;
    var coords = new MotionEvent.PointerCoords();
    coords.x = x;
    coords.y = y;
    long now = SystemClock.uptimeMillis();
    return MotionEvent.obtain(now, now, action, 1,
        new MotionEvent.PointerProperties[]{pointer}, new MotionEvent.PointerCoords[]{coords},
        0, 0, 1, 1, 0, 0, InputDevice.SOURCE_MOUSE, 0);
  }
}
