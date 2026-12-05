import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.FrameLayout;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.RootViewUtil;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w600dp-h720dp-mdpi",
    shadows = {ReactInputTestRoot.MapFactory.class, DrawerSelectionTest.MouseCursor.class})
public class MountedHoverTest {
  private ReactViewManager manager;
  private final JSResponderHandler responder = new JSResponderHandler();
  private final Map<Integer, ReactViewGroup> views = new HashMap<>();
  private ThemedReactContext context;

  @Test public void exchangeMountedHoverEvents() throws Exception {
    var directory = Path.of(System.getProperty("mounted.hover.exchange"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    manager = new ReactViewManager();
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      var activity = controller.get();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      assertEquals(1f, activity.getResources().getDisplayMetrics().density, 0f);
      context = new ThemedReactContext(new ReactInputTestRoot.Context(activity), activity, "MountedHover", 1);
      var root = new ReactInputTestRoot(context, 1);
      var window = new FrameLayout(activity);
      var layout = new FrameLayout.LayoutParams(400, 400);
      layout.leftMargin = 17;
      layout.topMargin = 31;
      window.addView(root, layout);
      activity.setContentView(window);
      controller.windowFocusChanged(true);
      DrawerSelectionTest.idle(100);
      var origin = RootViewUtil.getViewportOffset(root);
      assertTrue(origin.x > 0 && origin.y > 0);
      respond(directory, "surface", new JSONObject().put("x", origin.x).put("y", origin.y));
      for (int step = 0; ; step++) {
        var request = read(directory.resolve("request-" + step + ".json"), step == 0 ? 300 : 60);
        if (request.optBoolean("done")) break;
        if (request.optBoolean("reset")) {
          root.removeAllViews();
          views.clear();
          root.enablePointerEvents();
        }
        DrawerSelectionTest.idle(request.getInt("elapsed"));
        var visited = new HashMap<Integer, ReactViewGroup>();
        boolean measure = request.optBoolean("measure");
        mount(root, request.getJSONObject("tree"), 0, 0, 0, visited, measure);
        views.keySet().retainAll(visited.keySet());
        var response = new JSONObject();
        if (measure) {
          int[] rootLocation = new int[2];
          root.getLocationInWindow(rootLocation);
          var frames = new JSONObject();
          for (var entry : visited.entrySet()) {
            var view = entry.getValue();
            int[] location = new int[2];
            view.getLocationInWindow(location);
            frames.put(entry.getKey().toString(), new JSONObject()
                .put("local", bounds(view.getLeft(), view.getTop(), view))
                .put("root", bounds(location[0] - rootLocation[0], location[1] - rootLocation[1], view))
                .put("window", bounds(location[0], location[1], view))
                .put("shown", view.isShown()));
          }
          response.put("frames", frames);
        }
        if (request.has("x")) {
          float x = request.getInt("x");
          float y = request.getInt("y");
          response.put("hit", TouchTargetHelper.findTargetTagForTouch(x, y, root));
          hover(root, request.optBoolean("windowMotion") ? activity.getWindow() : null,
              x, y, measure ? response : null);
        }
        if (request.has("observe")) {
          ReactViewGroup view = views.get(request.getInt("observe"));
          assertTrue("Current mounted host", view != null && view.isAttachedToWindow());
          float effectiveAlpha = 1;
          for (View ancestor = view; ancestor != root; ancestor = (View) ancestor.getParent()) {
            effectiveAlpha *= ancestor.getAlpha();
          }
          int[] location = new int[2];
          view.getLocationInWindow(location);
          response.put("observation", new JSONObject().put("tag", view.getId())
              .put("className", view.getClass().getSimpleName()).put("alpha", view.getAlpha())
              .put("effectiveAlpha", effectiveAlpha).put("shown", view.isShown())
              .put("bounds", new JSONArray().put(location[0]).put(location[1])
                  .put(view.getWidth()).put(view.getHeight())));
        }
        respond(directory, "response-" + step, response.put("events", root.takeEvents()));
      }
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = false;
    }
  }

  private static JSONArray bounds(int x, int y, View view) {
    return new JSONArray().put(x).put(y).put(view.getWidth()).put(view.getHeight());
  }

  private void mount(ViewGroup parent, JSONObject node, int index, int parentX, int parentY,
      Map<Integer, ReactViewGroup> visited, boolean measure) throws Exception {
    assertEquals("RCTView", node.getString("name"));
    int tag = node.getInt("tag");
    ReactViewGroup view = views.computeIfAbsent(tag,
        key -> manager.createView(key, context, null, null, responder));
    visited.put(tag, view);
    if (view.getParent() != parent || parent.indexOfChild(view) != index) {
      if (view.getParent() instanceof ViewGroup oldParent) oldParent.removeView(view);
      parent.addView(view, index);
    }
    var listeners = node.getJSONObject("listeners");
    manager.setOpacity(view, (float) node.optDouble("opacity", 1));
    manager.setPointerEvents(view, node.optString("pointerEvents", "auto"));
    manager.setPointerEnter(view, listeners.optBoolean("onPointerEnter"));
    manager.setPointerEnterCapture(view, listeners.optBoolean("onPointerEnterCapture"));
    manager.setPointerLeave(view, listeners.optBoolean("onPointerLeave"));
    manager.setPointerLeaveCapture(view, listeners.optBoolean("onPointerLeaveCapture"));
    manager.setPointerMove(view, listeners.optBoolean("onPointerMove"));
    manager.setPointerMoveCapture(view, listeners.optBoolean("onPointerMoveCapture"));
    manager.setPointerOver(view, listeners.optBoolean("onPointerOver"));
    manager.setPointerOverCapture(view, listeners.optBoolean("onPointerOverCapture"));
    var rect = node.getJSONArray("rect");
    int x = rect.getInt(0);
    int y = rect.getInt(1);
    int width = rect.getInt(2);
    int height = rect.getInt(3);
    if (measure) {
      view.setVisibility(node.optBoolean("hidden") ? View.GONE : View.VISIBLE);
      view.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
    }
    view.layout(x - parentX, y - parentY, x - parentX + width, y - parentY + height);
    JSONArray children = node.getJSONArray("children");
    for (int i = 0; i < children.length(); i++) {
      mount(view, children.getJSONObject(i), i, x, y, visited, measure);
    }
    while (view.getChildCount() > children.length()) view.removeViewAt(children.length());
  }

  private static void hover(ReactInputTestRoot root, Window window, float x, float y, JSONObject response)
      throws Exception {
    var pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = MotionEvent.TOOL_TYPE_MOUSE;
    var coords = new MotionEvent.PointerCoords();
    coords.x = x;
    coords.y = y;
    if (window != null) {
      int[] location = new int[2];
      root.getLocationInWindow(location);
      coords.x += location[0];
      coords.y += location[1];
    }
    long now = SystemClock.uptimeMillis();
    var event = MotionEvent.obtain(now, now, MotionEvent.ACTION_HOVER_MOVE, 1,
        new MotionEvent.PointerProperties[] { pointer }, new MotionEvent.PointerCoords[] { coords },
        0, 0, 1, 1, 0, 0, InputDevice.SOURCE_MOUSE, 0);
    try {
      if (response != null) {
        response.put("motion", new JSONObject().put("pointerId", event.getPointerId(0))
            .put("toolType", event.getToolType(0)).put("source", event.getSource())
            .put("action", event.getActionMasked()).put("buttons", event.getButtonState())
            .put("x", event.getX()).put("y", event.getY()).put("time", event.getEventTime()));
      }
      if (window == null) {
        root.dispatchGenericMotionEvent(event);
      } else {
        window.superDispatchGenericMotionEvent(event);
      }
    } finally {
      event.recycle();
    }
  }

  private static JSONObject read(Path file, int timeoutSeconds) throws Exception {
    long end = System.nanoTime() + timeoutSeconds * 1_000_000_000L;
    while (!Files.exists(file) && System.nanoTime() < end) Thread.sleep(10);
    assertTrue("Missing exchange request " + file, Files.exists(file));
    return new JSONObject(Files.readString(file));
  }

  private static void respond(Path directory, String name, JSONObject response) throws Exception {
    var temporary = directory.resolve(name + ".tmp");
    Files.writeString(temporary, response.toString());
    Files.move(temporary, directory.resolve(name + ".json"), StandardCopyOption.ATOMIC_MOVE);
  }
}
