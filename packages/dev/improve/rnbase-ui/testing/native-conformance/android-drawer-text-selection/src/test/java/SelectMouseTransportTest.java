import static org.junit.Assert.assertEquals;

import android.app.Activity;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.ViewGroup;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.scroll.ReactScrollViewManager;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp-mdpi",
    shadows = {ReactInputTestRoot.MapFactory.class, DrawerSelectionTest.MouseCursor.class})
public class SelectMouseTransportTest {
  private ReactViewManager views;
  private final JSResponderHandler responder = new JSResponderHandler();
  private final Map<Integer, String> ids = new LinkedHashMap<>();
  private ThemedReactContext context;
  private ReactInputTestRoot root;
  private int nextTag = 8;
  private int[] origin;

  @Test public void dispatchPinnedSelectGestures() throws Exception {
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    views = new ReactViewManager();
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Activity activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      context = new ThemedReactContext(new ReactInputTestRoot.Context(activity), activity, "Select", 1);
      root = new ReactInputTestRoot(context, 1);
      root.enablePointerEvents();
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      DrawerSelectionTest.idle(100);
      origin = new int[2];
      root.getLocationOnScreen(origin);

      JSONObject evidence = new JSONObject();
      evidence.put("quick", held(250, false, new int[] { 165 }, "one"));
      evidence.put("quick-aligned", held(250, true, new int[] { 140 }, "two"));
      evidence.put("drag", held(100, false, new int[] { 165, 167, 169, 171, 173 }, "one"));
      evidence.put("cross", held(100, true, new int[] { 137, 141, 145 }, "three"));
      evidence.put("small", held(100, true, new int[] { 140, 142 }, "two"));
      evidence.put("delay", held(500, true, new int[] { 140, 142 }, "two"));
      evidence.put("hover-disabled", held(500, false, new int[] { 205, 213 }, "two"));
      evidence.put("slip", held(100, false, new int[0], "background", 96, 120));
      evidence.put("outside", held(100, false, new int[0], "background", 94, 120));
      evidence.put("arrow", arrow(activity));
      Files.writeString(Path.of(System.getProperty("select.mouse.events")), evidence.toString());
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = false;
    }
  }

  private ReactViewGroup view(ViewGroup parent, String id, int x, int y, int w, int h) {
    var node = views.createView(nextTag, context, null, null, responder);
    ids.put(nextTag, id);
    nextTag += 2;
    views.setPointerMove(node, true);
    views.setPointerEnter(node, true);
    views.setPointerLeave(node, true);
    views.setClick(node, true);
    node.setClickable(true);
    parent.addView(node);
    node.layout(x, y, x + w, y + h);
    return node;
  }

  private JSONObject held(int duration, boolean aligned, int[] moves, String release) throws Exception {
    return held(duration, aligned, moves, release, 150, moves[moves.length - 1]);
  }

  private JSONObject held(int duration, boolean aligned, int[] moves, String release, int x, int y)
      throws Exception {
    resetSurface();
    var background = view(root, "background", 0, 0, 400, 680);
    view(background, "trigger", 100, 100, 100, 40);
    long down = SystemClock.uptimeMillis();
    var start = mouse(down, MotionEvent.ACTION_DOWN, 150, 120);
    JSONObject first = pointer(start, "topPointerDown", "trigger");

    // The Select popup attaches after the down event. Keep the source window and button held.
    if (aligned) {
      var popup = view(background, "popup", 100, 100, 100, 90);
      view(popup, "one", 0, 0, 100, 30);
      view(popup, "two", 0, 30, 100, 14);
      view(popup, "three", 0, 44, 100, 46);
    } else {
      var popup = view(background, "popup", 100, 160, 100, 120);
      view(popup, "one", 0, 0, 100, 40);
      view(popup, "two", 0, 40, 100, 40);
      view(popup, "three", 0, 80, 100, 40);
    }
    for (int move : moves) {
      DrawerSelectionTest.idle(8);
      append(start, mouse(down, MotionEvent.ACTION_MOVE, 150, move));
    }
    DrawerSelectionTest.idle(duration - 8 * moves.length);
    var end = mouse(down, MotionEvent.ACTION_UP, x, y);
    JSONObject last = pointer(end, "topPointerUp", release);
    assertEquals(duration, last.getLong("timestamp") - first.getLong("timestamp"));
    assertEquals(1, first.getInt("buttons"));
    assertEquals(0, last.getInt("buttons"));
    assertEquals(first.getInt("pointerId"), last.getInt("pointerId"));
    append(start, end);
    return new JSONObject().put("events", start);
  }

  private JSONObject arrow(Activity activity) throws Exception {
    resetSurface();
    var background = view(root, "background", 0, 0, 400, 680);
    var manager = new ReactScrollViewManager();
    var scroller = manager.createView(nextTag, context, null, null, responder);
    ids.put(nextTag, "list");
    nextTag += 2;
    background.addView(scroller);
    scroller.layout(100, 100, 300, 300);
    var contents = view(scroller, "contents", 0, 0, 200, 400);
    for (int index = 0; index < 10; index++) {
      view(contents, "item-" + index, 0, index * 40, 200, 40);
    }
    view(background, "down", 100, 280, 200, 20);
    var entered = hover(activity, 150, 284);
    pointer(entered, "topPointerMove", "down");
    var stationary = hover(activity, 150, 284);
    assertEquals(0, stationary.length());
    var moved = hover(activity, 151, 286);
    pointer(moved, "topPointerMove", "down");
    var leave = hover(activity, 320, 286);
    pointer(leave, "topPointerLeave", "down");

    assertEquals(0, scroller.getScrollY());
    manager.receiveCommand(scroller, "scrollTo", com.facebook.react.bridge.JavaOnlyArray.of(0, 40, false));
    assertEquals(40, scroller.getScrollY());
    var row = contents.getChildAt(5);
    int[] rowLocation = new int[2];
    row.getLocationOnScreen(rowLocation);
    assertEquals(origin[1] + 260, rowLocation[1]);
    return new JSONObject().put("entered", entered).put("stationary", stationary)
        .put("moved", moved).put("leave", leave)
        .put("viewport", scroller.getHeight()).put("content", contents.getHeight())
        .put("offsetAfterScrollTo40", scroller.getScrollY());
  }

  private void resetSurface() {
    root.removeAllViews();
    root.takeEvents();
    root.enablePointerEvents();
    ids.clear();
  }

  private JSONArray mouse(long down, int action, int x, int y) throws Exception {
    DrawerSelectionTest.mouse(down, action, origin[0] + x, origin[1] + y);
    return events();
  }

  private JSONArray hover(Activity activity, int x, int y) throws Exception {
    long now = SystemClock.uptimeMillis();
    var properties = new MotionEvent.PointerProperties();
    properties.id = 0;
    properties.toolType = MotionEvent.TOOL_TYPE_MOUSE;
    var coordinates = new MotionEvent.PointerCoords();
    coordinates.x = origin[0] + x;
    coordinates.y = origin[1] + y;
    var event = MotionEvent.obtain(now, now, MotionEvent.ACTION_HOVER_MOVE, 1,
        new MotionEvent.PointerProperties[] { properties }, new MotionEvent.PointerCoords[] { coordinates },
        0, 0, 1, 1, 0, 0, InputDevice.SOURCE_MOUSE, 0);
    try {
      activity.dispatchGenericMotionEvent(event);
    } finally {
      event.recycle();
    }
    return events();
  }

  private JSONArray events() throws Exception {
    JSONArray result = new JSONArray();
    JSONArray found = root.takeEvents();
    for (int i = 0; i < found.length(); i++) {
      JSONObject event = found.getJSONObject(i);
      String id = ids.get(event.getJSONObject("payload").getInt("target"));
      if (id != null) result.put(event.put("host", id));
    }
    return result;
  }

  private static JSONObject pointer(JSONArray events, String phase, String host) throws Exception {
    for (int i = 0; i < events.length(); i++) {
      JSONObject event = events.getJSONObject(i);
      if (phase.equals(event.getString("type")) && host.equals(event.getString("host"))) {
        var payload = event.getJSONObject("payload");
        assertEquals("mouse", payload.getString("pointerType"));
        return payload;
      }
    }
    throw new AssertionError("Missing " + host + " " + phase + ": " + events);
  }

  private static void append(JSONArray to, JSONArray from) throws Exception {
    for (int i = 0; i < from.length(); i++) to.put(from.getJSONObject(i));
  }
}
