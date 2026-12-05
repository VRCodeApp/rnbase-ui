package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.graphics.Rect;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import java.nio.file.Path;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Assume;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w520dp-h760dp-mdpi", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
})
public class NavigationMenuSizingWindowTest {
  @Test public void mountsYogaFramesInAnAndroidWindow() throws Exception {
    String exchange = System.getProperty("rnbase.navigationSizingExchange");
    Assume.assumeNotNull(exchange);
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    Path directory = Path.of(exchange);
    var ids = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 180).getJSONArray("ids");
    for (int i = 0; i < ids.length(); i++) {
      replay(directory, ids.getString(i));
    }
  }

  private static void replay(Path directory, String id) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      var activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var react = new BridgeReactContext(activity) {
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "NavigationMenuSizing", 1);
      var root = PopupFinalFocusTest.inputRoot(context, false);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      var decor = activity.getWindow().getDecorView();
      var projection = new ToolbarFocusTest.Projection(context, root, true);
      projection.reconcileChildOrder = true;
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
      for (int i = 0; ; i++) {
        String packet = id + "-" + i;
        var request = ToolbarFocusTest.read(directory.resolve(packet + "-send.json"), 35);
        if (request.optBoolean("done")) break;
        var size = request.getJSONArray("window");
        int width = size.getInt(0);
        int height = size.getInt(1);
        projection.mount(request.getJSONObject("tree"));
        measureAndLayout(decor, 0, 0, width, height);
        measureAndLayout(root, 0, 0, width, height);
        var frames = request.getJSONObject("frames");
        mountFrames(root, projection, frames);
        var measured = new JSONObject();
        int[] origin = new int[2];
        root.getLocationInWindow(origin);
        observe(root, measured, origin);
        assertTrue(decor.hasWindowFocus());
        assertEquals(width, root.getMeasuredWidth());
        assertEquals(height, root.getMeasuredHeight());

        if (request.has("click")) {
          View target = root.findViewById(request.getInt("click"));
          assertTrue(id + " attached, visible stock target", target != null && target.isShown());
          assertTrue(id + " stock ReactViewManager click listener", target.performClick());
        }
        var events = PopupFinalFocusTest.collectEvents(true);
        ToolbarFocusTest.write(directory.resolve(packet + "-result.json"), new JSONObject()
            .put("window", pair(root.getMeasuredWidth(), root.getMeasuredHeight()))
            .put("frames", measured).put("events", events));
        shadowOf(Looper.getMainLooper()).idle();
      }
    }
  }

  private static void measureAndLayout(View view, int x, int y, int width, int height) {
    view.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
    view.layout(x, y, x + width, y + height);
  }

  private static void mountFrames(ViewGroup group, ToolbarFocusTest.Projection projection,
      JSONObject frames) throws Exception {
    for (int i = 0; i < group.getChildCount(); i++) {
      View view = group.getChildAt(i);
      int tag = view.getId();
      var box = frames.getJSONArray(Integer.toString(tag));
      view.setVisibility("none".equals(projection.previous.get(tag).optString("display"))
          ? View.GONE : View.VISIBLE);
      measureAndLayout(view, box.getInt(0), box.getInt(1), box.getInt(2), box.getInt(3));
      if (view instanceof ViewGroup children) mountFrames(children, projection, frames);
    }
  }

  private static void observe(ViewGroup group, JSONObject measured, int[] origin) throws Exception {
    for (int i = 0; i < group.getChildCount(); i++) {
      View view = group.getChildAt(i);
      var bounds = new Rect();
      int[] location = new int[2];
      view.getLocationInWindow(location);
      boolean shown = view.isShown();
      boolean visible = shown && view.getGlobalVisibleRect(bounds);
      int width = view.getWidth();
      int height = view.getHeight();
      measured.put(Integer.toString(view.getId()), new JSONObject()
          .put("local", box(view.getLeft(), view.getTop(), width, height))
          .put("window", box(location[0] - origin[0], location[1] - origin[1], width, height))
          .put("size", pair(view.getMeasuredWidth(), view.getMeasuredHeight()))
          .put("visible", visible ? box(bounds.left, bounds.top, bounds.width(), bounds.height()) : JSONObject.NULL)
          .put("shown", shown).put("identity", System.identityHashCode(view)));
      if (view instanceof ViewGroup children) observe(children, measured, origin);
    }
  }

  private static JSONArray pair(int x, int y) {
    return new JSONArray().put(x).put(y);
  }

  private static JSONArray box(int x, int y, int width, int height) {
    return pair(x, y).put(width).put(height);
  }
}
