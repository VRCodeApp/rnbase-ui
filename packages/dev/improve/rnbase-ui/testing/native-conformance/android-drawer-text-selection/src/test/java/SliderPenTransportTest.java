import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.MotionEvent;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewManager;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowUiAutomation;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp", shadows = ReactInputTestRoot.MapFactory.class)
public class SliderPenTransportTest {
  private static void idle(long millis) {
    shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(millis));
  }

  private static void stylus(long down, int action, float x, float y) {
    var properties = new MotionEvent.PointerProperties();
    properties.id = 7;
    properties.toolType = MotionEvent.TOOL_TYPE_STYLUS;
    var coords = new MotionEvent.PointerCoords();
    coords.x = x;
    coords.y = y;
    coords.pressure = action == MotionEvent.ACTION_CANCEL ? 0f : 0.8f;
    var motion = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, 1,
        new MotionEvent.PointerProperties[]{properties}, new MotionEvent.PointerCoords[]{coords},
        0, 0, 1, 1, 0, 0, InputDevice.SOURCE_STYLUS, 0);
    try {
      assertTrue(ShadowUiAutomation.injectInputEvent(motion));
    } finally {
      motion.recycle();
    }
    idle(40);
  }

  @Test
  public void stockPenDispatch() throws Exception {
    assertFalse(ReactFeatureFlags.dispatchPointerEvents);
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Activity activity = controller.get();
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var app = new ReactInputTestRoot.Context(activity);
      var context = new ThemedReactContext(app, activity, "Slider", 1);
      var root = new ReactInputTestRoot(context, 1);
      var views = new ReactViewManager();
      var control = views.createView(8, context, null, null, new JSResponderHandler());
      views.setPointerMove(control, true);
      control.setClickable(true);
      root.addView(control);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      idle(100);
      control.layout(0, 0, 200, 100);
      int[] xy = new int[2];
      control.getLocationOnScreen(xy);
      float density = activity.getResources().getDisplayMetrics().density;
      JSONObject result = new JSONObject().put("density", density).put("tag", control.getId());
      try {
        for (var mode : List.of("default", "enabled")) {
          if (mode.equals("enabled")) root.enablePointerEvents();
          long down = SystemClock.uptimeMillis();
          stylus(down, MotionEvent.ACTION_DOWN, xy[0] + 40 * density, xy[1] + 10 * density);
          stylus(down, MotionEvent.ACTION_MOVE, xy[0] + 70 * density, xy[1] + 10 * density);
          stylus(down, MotionEvent.ACTION_CANCEL, xy[0] + 70 * density, xy[1] + 10 * density);
          var events = root.takeEvents();
          String[] phases = mode.equals("default")
              ? new String[]{"topTouchStart", "topTouchMove", "topTouchCancel"}
              : new String[]{"topTouchStart", "topPointerDown", "topTouchMove", "topPointerMove",
                  "topTouchCancel", "topPointerCancel"};
          assertEquals(phases.length, events.length());
          for (int i = 0; i < phases.length; i++) {
            var event = events.getJSONObject(i);
            assertEquals(phases[i], event.getString("type"));
            var payload = event.getJSONObject("payload");
            assertEquals(control.getId(), payload.getInt("target"));
            if (phases[i].startsWith("topPointer")) {
              assertEquals("pen", payload.getString("pointerType"));
              assertEquals(7, payload.getInt("pointerId"));
              assertEquals(-1, payload.getInt("button"));
              assertEquals(0, payload.getInt("buttons"));
            }
          }
          result.put(mode, events);
        }
      } finally {
        ReactFeatureFlags.dispatchPointerEvents = false;
      }
      Files.writeString(Path.of(System.getProperty("slider.pen.events")), result.toString(2));
    }
  }
}
