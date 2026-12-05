package com.rnbaseui.keyboard;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.graphics.Rect;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.scroll.ReactHorizontalScrollView;
import com.facebook.react.views.scroll.ReactScrollView;
import java.nio.file.Path;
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

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h400dp-mdpi", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
})
public class VisuallyHiddenWindowTest {
  @Test public void measuresPackedHiddenStylesInStockScrollViews() throws Exception {
    String path = System.getProperty("rnbase.visuallyHiddenExchange");
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    Path directory = Path.of(path);
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    for (int index = 0; ; index++) {
      var request = ToolbarFocusTest.read(directory.resolve(index + "-request.json"), 90);
      if (request.optBoolean("done")) return;
      ToolbarFocusTest.write(directory.resolve(index + "-response.json"),
          new JSONObject().put("frames", replay(request)));
    }
  }

  private static JSONArray replay(JSONObject request) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      var activity = controller.get();
      activity.getApplicationInfo().flags |= ApplicationInfo.FLAG_SUPPORTS_RTL;
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "Visually hidden geometry", 1);
      var root = PopupFinalFocusTest.inputRoot(context);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      root.setFocusableInTouchMode(true);
      assertTrue(root.requestFocus());

      var projection = new ToolbarFocusTest.Projection(context, root, true, true);
      var tree = request.getJSONObject("tree");
      var translations = new HashMap<Integer, Float>();
      projectTranslations(tree, translations);
      projection.mount(tree);
      for (var entry : translations.entrySet()) {
        projection.mounted.get(entry.getKey()).setTranslationY(entry.getValue());
      }
      for (var entry : projection.previous.entrySet()) {
        String direction = entry.getValue().optString("direction");
        if (!direction.isEmpty()) {
          projection.mounted.get(entry.getKey()).setLayoutDirection(
              direction.equals("rtl") ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
        }
      }
      var decor = activity.getWindow().getDecorView();
      NavigationMenuSizingWindowTest.measureAndLayout(decor, 0, 0, 400, 400);
      NavigationMenuSizingWindowTest.measureAndLayout(root, 0, 0, 400, 400);
      NavigationMenuSizingWindowTest.mountFrames(root, projection, request.getJSONObject("frames"));
      shadowOf(Looper.getMainLooper()).idle();
      assertSame(root, root.findFocus());
      assertTrue(decor.hasWindowFocus());
      PopupFinalFocusTest.collectEvents(true);
      var frames = new JSONArray().put(observe(root, request));
      var commands = request.getJSONArray("commands");
      for (int step = 0; step < commands.length(); step++) {
        var batch = commands.getJSONArray(step);
        int target = batch.getJSONObject(0).getInt("tag");
        assertTrue(projection.mounted.get(target).isAttachedToWindow());
        projection.applyCommands(batch);
        frames.put(observe(root, request));
      }
      return frames;
    }
  }

  private static void projectTranslations(JSONObject node, Map<Integer, Float> translations)
      throws Exception {
    // The Android JNI transform parser is unavailable here. Apply the committed translation
    // through Android View before measuring the real translated host.
    var transform = (JSONArray) node.getJSONObject("props").remove("transform");
    if (transform != null) {
      assertEquals(1, transform.length());
      translations.put(node.getInt("tag"), (float) transform.getJSONObject(0).getDouble("translateY"));
    }
    var children = node.getJSONArray("children");
    for (int i = 0; i < children.length(); i++) projectTranslations(children.getJSONObject(i), translations);
  }

  private static JSONObject observe(ViewGroup root, JSONObject request) throws Exception {
    var observation = request.getJSONObject("observations");
    var bounds = new JSONObject();
    int[] origin = new int[2];
    root.getLocationInWindow(origin);
    for (var names = observation.keys(); names.hasNext();) {
      String name = names.next();
      View target = root.findViewById(observation.getInt(name));
      assertTrue(target != null && target.isAttachedToWindow());
      int[] location = new int[2];
      target.getLocationInWindow(location);
      bounds.put(name, new JSONObject()
          .put("tag", target.getId())
          .put("window", pair(location[0] - origin[0], location[1] - origin[1])
              .put(target.getWidth()).put(target.getHeight()))
          .put("local", pair(target.getLeft(), target.getTop()).put(target.getWidth()).put(target.getHeight()))
          .put("visible", target.getGlobalVisibleRect(new Rect()))
          .put("direction", target.getLayoutDirection()));
    }
    var focus = root.findFocus();
    var frame = new JSONObject().put("density", root.getResources().getDisplayMetrics().density)
        .put("bounds", bounds).put("focus", focus == null ? -1 : focus.getId())
        .put("events", PopupFinalFocusTest.collectEvents(true));
    if (request.has("viewport")) {
      ViewGroup viewport = root.findViewById(request.getInt("viewport"));
      assertTrue(viewport instanceof ReactHorizontalScrollView || viewport instanceof ReactScrollView);
      assertEquals(1, viewport.getChildCount());
      View content = viewport.getChildAt(0);
      frame.put("scroll", new JSONObject().put("kind", viewport.getClass().getSimpleName())
          .put("viewport", pair(viewport.getWidth(), viewport.getHeight()))
          .put("content", pair(content.getWidth(), content.getHeight()))
          .put("offset", pair(viewport.getScrollX(), viewport.getScrollY()))
          .put("scrollable", new JSONArray().put(viewport.canScrollHorizontally(-1))
              .put(viewport.canScrollHorizontally(1))));
    }
    return frame;
  }

  private static JSONArray pair(int x, int y) {
    return new JSONArray().put(x).put(y);
  }
}
