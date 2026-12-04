import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;

import android.app.Activity;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewManager;
import com.facebook.react.views.textinput.ReactEditText;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp",
    shadows = {ReactInputTestRoot.MapFactory.class, DrawerSelectionTest.MouseCursor.class})
public class ChoiceClickTransportTest {
  @Test public void primaryMouseClick() throws Exception {
    assertFalse(ReactFeatureFlags.dispatchPointerEvents);
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      controller.setup().visible();
      Activity activity = controller.get();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var app = new ReactInputTestRoot.Context(activity);
      var context = new ThemedReactContext(app, activity, "Choice", 1);
      var root = new ReactInputTestRoot(context, 1);
      var view = new ReactViewManager().createView(8, context, null, null, new JSResponderHandler());
      view.setClickable(true);
      root.addView(view);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      DrawerSelectionTest.idle(100);
      view.layout(0, 0, 200, 100);
      int[] xy = new int[2];
      view.getLocationOnScreen(xy);
      JSONObject result = new JSONObject();
      for (boolean enabled : List.of(false, true)) {
        if (enabled) root.enablePointerEvents();
        long down = SystemClock.uptimeMillis();
        DrawerSelectionTest.mouse(down, MotionEvent.ACTION_DOWN, xy[0] + 30, xy[1] + 25);
        DrawerSelectionTest.idle(40);
        DrawerSelectionTest.mouse(down, MotionEvent.ACTION_UP, xy[0] + 30, xy[1] + 25);
        DrawerSelectionTest.idle(40);
        var events = root.takeEvents();
        var phases = enabled
            ? List.of("topTouchStart", "topPointerDown", "topTouchEnd", "topPointerUp", "topClick")
            : List.of("topTouchStart", "topTouchEnd");
        assertEquals(phases.size(), events.length());
        for (int i = 0; i < events.length(); i++) {
          assertEquals(phases.get(i), events.getJSONObject(i).getString("type"));
          assertEquals(view.getId(), events.getJSONObject(i).getJSONObject("payload").getInt("target"));
        }
        if (enabled) {
          var release = events.getJSONObject(2).getJSONObject("payload");
          var click = events.getJSONObject(4).getJSONObject("payload");
          assertEquals("mouse", click.getString("pointerType"));
          assertFalse(click.getBoolean("isPrimary"));
          assertEquals(release.getInt("identifier"), click.getInt("pointerId"));
          assertEquals(release.getLong("timestamp"), click.getLong("timestamp"));
        }
        result.put(enabled ? "enabled" : "default", events);
      }
      Files.writeString(Path.of(System.getProperty("choice.click.events")), result.toString(2));
      String modifierFile = System.getProperty("stepper.pointer.events");
      if (modifierFile != null) {
        var events = stepperModifiers(root, context, view, xy);
        Files.writeString(Path.of(modifierFile), events.toString(2));
      }
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = false;
    }
  }

  private static JSONObject stepperModifiers(ReactInputTestRoot root, ThemedReactContext context,
      View view, int[] xy) throws Exception {
    JSONObject presses = new JSONObject();
    for (int state : List.of(KeyEvent.META_SHIFT_ON, KeyEvent.META_ALT_ON, 0)) {
      long down = SystemClock.uptimeMillis();
      DrawerSelectionTest.mouse(down, MotionEvent.ACTION_DOWN, xy[0] + 30, xy[1] + 25, state);
      DrawerSelectionTest.idle(40);
      DrawerSelectionTest.mouse(down, MotionEvent.ACTION_UP, xy[0] + 30, xy[1] + 25, state);
      DrawerSelectionTest.idle(40);
      var events = root.takeEvents();
      var pointer = events.getJSONObject(1);
      assertEquals("topPointerDown", pointer.getString("type"));
      var payload = pointer.getJSONObject("payload");
      assertEquals(view.getId(), payload.getInt("target"));
      assertEquals("mouse", payload.getString("pointerType"));
      assertEquals(0, payload.getInt("button"));
      assertEquals(state == KeyEvent.META_SHIFT_ON, payload.getBoolean("shiftKey"));
      assertEquals(state == KeyEvent.META_ALT_ON, payload.getBoolean("altKey"));
      String modifier = state == 0 ? "plain" : state == KeyEvent.META_ALT_ON ? "alt" : "shift";
      presses.put(modifier, pointer);
    }
    view.setFocusableInTouchMode(true);
    view.requestFocusFromTouch();
    assertEquals(view, root.findFocus());
    presses.put("altDown", modifierKey(root, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ALT_LEFT,
        KeyEvent.META_ALT_ON, view.getId()));

    var input = new ReactEditText(context);
    input.setId(12);
    root.addView(input);
    input.layout(0, 120, 200, 190);
    input.requestFocusFromJS();
    assertEquals(input, root.findFocus());
    presses.put("altUp", modifierKey(root, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_ALT_LEFT, 0, input.getId()));
    presses.put("shiftUp", modifierKey(root, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_SHIFT_LEFT,
        KeyEvent.META_SHIFT_ON, input.getId()));
    return presses;
  }

  private static JSONObject modifierKey(ReactInputTestRoot root, int action, int code, int state,
      int target) throws Exception {
    long now = SystemClock.uptimeMillis();
    root.dispatchFocusedKey(new KeyEvent(now, now, action, code, 0, state));
    var events = root.takeEvents();
    assertEquals(1, events.length());
    var event = events.getJSONObject(0);
    assertEquals(action == KeyEvent.ACTION_DOWN ? "topKeyDown" : "topKeyUp", event.getString("type"));
    var payload = event.getJSONObject("payload");
    assertEquals(target, payload.getInt("target"));
    assertEquals(state == KeyEvent.META_SHIFT_ON, payload.getBoolean("shiftKey"));
    assertEquals(state == KeyEvent.META_ALT_ON, payload.getBoolean("altKey"));
    return event;
  }
}
