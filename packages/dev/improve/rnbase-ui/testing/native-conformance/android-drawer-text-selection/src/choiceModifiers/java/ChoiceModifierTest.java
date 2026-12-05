import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.os.SystemClock;
import android.view.Choreographer.FrameCallback;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import com.facebook.jni.HybridData;
import com.facebook.react.ReactPackageTurboModuleManagerDelegate;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.ChoreographerProvider;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsOverrides_RNOSS_Stable_Android;
import com.facebook.react.internal.turbomodule.core.TurboModuleInteropUtils;
import com.facebook.react.modules.core.ReactChoreographer;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewManager;
import com.facebook.soloader.SoLoader;
import com.rnbaseui.keyboard.RnbaseHardwareKeyboardPackage;
import com.rnbaseui.keyboard.RnbaseMouseModifiers;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.shadows.ShadowUiAutomation;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp", shadows = {
    ReactInputTestRoot.MapFactory.class, DrawerSelectionTest.MouseCursor.class,
    ChoiceModifierTest.LibraryLoader.class
})
public class ChoiceModifierTest {
  private static final String MODULE = "RnbaseMouseModifiers";

  public static class ChoiceActivity extends Activity {
    int shiftState;
    int shiftTransitions;

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
      if (event.getKeyCode() == KeyEvent.KEYCODE_SHIFT_LEFT) {
        shiftState = event.getAction() == KeyEvent.ACTION_DOWN ? KeyEvent.META_SHIFT_ON : 0;
        shiftTransitions++;
      }
      return super.dispatchKeyEvent(event);
    }
  }

  @Implements(value = SoLoader.class, isInAndroidSdk = false)
  public static class LibraryLoader {
    @Implementation protected static boolean loadLibrary(String name) { return true; }
  }

  // Exercise the actual Java package resolver without starting a C++/Hermes instance.
  private static class PackageDelegate extends ReactPackageTurboModuleManagerDelegate {
    PackageDelegate(ReactApplicationContext context) {
      super(context, List.of(new RnbaseHardwareKeyboardPackage()));
    }

    @Override protected HybridData initHybrid() { return null; }
  }

  @Test public void mountedChoiceReleaseModifiers() throws Exception {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsOverrides_RNOSS_Stable_Android());
    assertFalse(ReactFeatureFlags.dispatchPointerEvents);
    // The dispatcher delivers these events synchronously. The JVM has no JS batch consumer,
    // and Robolectric's simulated vsync can keep the dispatcher posting frames without advancing time.
    ReactChoreographer.initialize(() -> new ChoreographerProvider.Choreographer() {
      @Override public void postFrameCallback(FrameCallback callback) {}
      @Override public void removeFrameCallback(FrameCallback callback) {}
    });
    JSONObject hosts = new JSONObject(Files.readString(Path.of(System.getProperty("choice.modifier.hosts"))));
    int surface = hosts.getInt("surface");
    var cases = hosts.getJSONObject("cases");
    JSONObject recorded = new JSONObject();
    for (boolean enabled : List.of(false, true)) {
      try (var controller = Robolectric.buildActivity(ChoiceActivity.class).setup().visible()) {
        var activity = controller.get();
        DisplayMetricsHolder.initDisplayMetrics(activity);
        var app = new ReactInputTestRoot.Context(activity);
        var context = new ThemedReactContext(app, activity, "Choice", surface);
        var root = new ReactInputTestRoot(context, surface, app);
        try (AutoCloseable dispatcherLifecycle = app::onHostDestroy) {
          activity.setContentView(root);
          controller.windowFocusChanged(true);
          DrawerSelectionTest.idle(100);
          if (enabled) root.enablePointerEvents();

          var delegate = new PackageDelegate(app);
          assertTrue(delegate.unstable_isLegacyModuleRegistered(MODULE));
          assertFalse(delegate.unstable_isModuleRegistered(MODULE));
          assertNull(delegate.getModule(MODULE));
          var module = (RnbaseMouseModifiers) delegate.getLegacyModule(MODULE);
          assertNotNull(module);
          var methods = TurboModuleInteropUtils.getMethodDescriptorsFromModule(module);
          var method = methods.stream().filter(entry -> entry.methodName.equals("consumeReleaseModifiers"))
              .findFirst().orElseThrow();
          assertEquals("(DDDD)D", method.jniSignature);
          assertEquals("NumberKind", method.jsiReturnKind);
          assertEquals(4, method.jsArgCount);
          module.initialize();

          View last = null;
          for (var keys = cases.keys(); keys.hasNext();) {
            String id = keys.next();
            String[] parts = id.split("/");
            if (enabled != parts[1].equals("pointer")) continue;
            var host = cases.getJSONObject(id);
            if (last != null && last.hasFocus()) last.clearFocus();
            root.removeAllViews();
            var manager = new ReactViewManager();
            var parent = manager.createView(host.getInt("parent"), context, null, null, new JSResponderHandler());
            var target = manager.createView(host.getInt("target"), context, null, null, new JSResponderHandler());
            target.setClickable(true);
            parent.addView(target);
            root.addView(parent);
            parent.layout(0, 0, 280, 120);
            target.layout(0, 0, 200, 100);
            if (host.has("descendant")) {
              var child = manager.createView(host.getInt("descendant"), context, null, null, new JSResponderHandler());
              target.addView(child);
              child.layout(0, 0, 140, 90);
              target = child;
            }
            // The previous host can blur while this fixture replaces the mounted branch.
            root.takeEvents();
            if (parts[2].equals("keyboard")) {
              target.setFocusableInTouchMode(true);
              assertTrue(target.requestFocusFromTouch());
              root.takeEvents();
              long now = SystemClock.uptimeMillis();
              root.dispatchFocusedKey(new KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_SPACE, 0));
              root.dispatchFocusedKey(new KeyEvent(now, now, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_SPACE, 0));
              var events = root.takeEvents();
              assertPhases(events, List.of("topKeyDown", "topKeyUp"), target.getId());
              recorded.put(id, new JSONObject().put("events", events));
            } else {
              recorded.put(id, capture(activity, root, module, target, parts[2], enabled));
            }
            last = target;
          }
          assertNotNull(last);
          checkPendingReleases(activity, root, module, last);
        }
      } finally {
        ReactFeatureFlags.dispatchPointerEvents = false;
      }
    }
    assertEquals(cases.length(), recorded.length());
    var result = new JSONObject().put("surface", surface).put("cases", recorded)
        .put("legacyMethod", "consumeReleaseModifiers(DDDD)D/NumberKind")
        .put("pendingReleases", "exact, one-shot, bounded, instance-local and invalidated");
    Files.writeString(Path.of(System.getProperty("choice.modifier.events")), result.toString(2));
  }

  private static JSONObject capture(ChoiceActivity activity, ReactInputTestRoot root,
      RnbaseMouseModifiers module, View target, String scenario, boolean enabled) throws Exception {
    int shift = KeyEvent.META_SHIFT_ON;
    int downState = List.of("plain", "shift-pressed", "control", "alt", "meta").contains(scenario)
        ? 0 : shift;
    int upState = switch (scenario) {
      case "plain", "shift-released" -> 0;
      case "control" -> KeyEvent.META_CTRL_RIGHT_ON;
      case "alt" -> KeyEvent.META_ALT_LEFT_ON;
      case "meta" -> KeyEvent.META_META_RIGHT_ON;
      default -> shift;
    };
    boolean finger = scenario.equals("finger");
    JSONArray events;
    if (scenario.equals("shift-held")) {
      long down = SystemClock.uptimeMillis();
      int before = activity.shiftTransitions;
      assertEquals(0, activity.shiftState);
      ShadowUiAutomation.injectInputEvent(new KeyEvent(down, down, KeyEvent.ACTION_DOWN,
          KeyEvent.KEYCODE_SHIFT_LEFT, 0, shift));
      assertEquals(before + 1, activity.shiftTransitions);
      assertEquals(shift, activity.shiftState);
      root.takeEvents();
      // Android's injected mouse events carry their own meta state.
      events = press(root, target, false, activity.shiftState, activity.shiftState);
      ShadowUiAutomation.injectInputEvent(new KeyEvent(down, SystemClock.uptimeMillis(),
          KeyEvent.ACTION_UP, KeyEvent.KEYCODE_SHIFT_LEFT, 0));
      assertEquals(before + 2, activity.shiftTransitions);
      assertEquals(0, activity.shiftState);
      root.takeEvents();
    } else {
      events = press(root, target, finger, downState, upState);
    }
    assertPhases(events, enabled
        ? List.of("topTouchStart", "topPointerDown", "topTouchEnd", "topPointerUp", "topClick")
        : List.of("topTouchStart", "topTouchEnd"), target.getId());
    var end = touchEnd(events);
    assertFalse(end.has("shiftKey"));
    assertEquals(root.getRootViewTag(), end.getInt("targetSurface"));
    assertEquals(target.getId(), end.getJSONArray("changedTouches").getJSONObject(0).getInt("target"));
    if (enabled) {
      var pointerDown = events.getJSONObject(1).getJSONObject("payload");
      var pointerUp = events.getJSONObject(3).getJSONObject("payload");
      var click = events.getJSONObject(4).getJSONObject("payload");
      assertEquals(finger ? "touch" : "mouse", click.getString("pointerType"));
      assertEquals(downState == shift, pointerDown.getBoolean("shiftKey"));
      assertEquals(upState == shift, pointerUp.getBoolean("shiftKey"));
      assertEquals(end.getInt("identifier"), click.getInt("pointerId"));
      assertEquals(end.getLong("timestamp"), click.getLong("timestamp"));
    }
    int bits = (int) consume(module, end);
    int expected = switch (scenario) {
      case "finger" -> -1;
      case "plain", "shift-released" -> 0;
      case "control" -> 2;
      case "alt" -> 4;
      case "meta" -> 8;
      default -> 1;
    };
    assertEquals(expected, bits);
    assertEquals(-1, consume(module, end), 0);
    return new JSONObject().put("events", events).put("modifiers", bits);
  }

  private static void checkPendingReleases(Activity activity, ReactInputTestRoot root,
      RnbaseMouseModifiers module, View target) throws Exception {
    JSONObject late = touchEnd(press(root, target, false, 0, KeyEvent.META_SHIFT_ON));
    JSONObject later = touchEnd(press(root, target, false, KeyEvent.META_SHIFT_ON, 0));
    int surface = late.getInt("targetSurface");
    int tag = late.getInt("target");
    int pointer = late.getInt("identifier");
    long timestamp = late.getLong("timestamp");
    assertEquals(-1, module.consumeReleaseModifiers(surface + 1, tag, pointer, timestamp), 0);
    assertEquals(-1, module.consumeReleaseModifiers(surface, tag + 1, pointer, timestamp), 0);
    assertEquals(-1, module.consumeReleaseModifiers(surface, tag, pointer + 1, timestamp), 0);
    assertEquals(-1, module.consumeReleaseModifiers(surface, tag, pointer, timestamp - 1), 0);
    var separateApp = new ReactInputTestRoot.Context(activity);
    var separateModule = new RnbaseMouseModifiers(separateApp);
    separateModule.initialize();
    assertEquals(-1, consume(separateModule, late), 0);
    assertEquals(0, consume(module, later), 0);
    assertEquals(1, consume(module, late), 0);

    JSONObject stale = touchEnd(press(root, target, false, 0, KeyEvent.META_SHIFT_ON));
    JSONObject newest = null;
    for (int i = 0; i < 32; i++) newest = touchEnd(press(root, target, false, 0, 0));
    assertEquals(-1, consume(module, stale), 0);
    assertEquals(0, consume(module, newest), 0);

    JSONObject pending = touchEnd(press(root, target, false, 0, KeyEvent.META_SHIFT_ON));
    module.invalidate();
    assertEquals(-1, consume(module, pending), 0);
    assertEquals(-1, consume(module, touchEnd(press(root, target, false, 0, KeyEvent.META_SHIFT_ON))), 0);
    separateModule.invalidate();
  }

  private static JSONArray press(ReactInputTestRoot root, View target, boolean finger, int downState, int upState) {
    int[] location = new int[2];
    target.getLocationOnScreen(location);
    float x = location[0] + 30;
    float y = location[1] + 25;
    long down = SystemClock.uptimeMillis();
    sendContact(down, MotionEvent.ACTION_DOWN, x, y, finger, downState);
    DrawerSelectionTest.idle(40);
    sendContact(down, MotionEvent.ACTION_UP, x, y, finger, upState);
    DrawerSelectionTest.idle(40);
    return root.takeEvents();
  }

  private static void sendContact(long down, int action, float x, float y, boolean finger, int state) {
    if (!finger) {
      DrawerSelectionTest.mouse(down, action, x, y, state);
      return;
    }
    var pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = MotionEvent.TOOL_TYPE_FINGER;
    var coords = new MotionEvent.PointerCoords();
    coords.x = x;
    coords.y = y;
    coords.pressure = action == MotionEvent.ACTION_UP ? 0 : 1;
    var event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, 1,
        new MotionEvent.PointerProperties[] { pointer }, new MotionEvent.PointerCoords[] { coords },
        state, 0, 1, 1, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0);
    try {
      assertTrue(ShadowUiAutomation.injectInputEvent(event));
    } finally {
      event.recycle();
    }
  }

  private static JSONObject touchEnd(JSONArray events) throws Exception {
    for (int i = 0; i < events.length(); i++) {
      var event = events.getJSONObject(i);
      if (event.getString("type").equals("topTouchEnd")) return event.getJSONObject("payload");
    }
    throw new AssertionError("Missing TouchEvent.END: " + events);
  }

  private static double consume(RnbaseMouseModifiers module, JSONObject payload) throws Exception {
    return module.consumeReleaseModifiers(payload.getInt("targetSurface"), payload.getInt("target"),
        payload.getInt("identifier"), payload.getLong("timestamp"));
  }

  private static void assertPhases(JSONArray events, List<String> phases, int target) throws Exception {
    assertEquals(events.toString(), phases.size(), events.length());
    for (int i = 0; i < phases.size(); i++) {
      var event = events.getJSONObject(i);
      assertEquals(phases.get(i), event.getString("type"));
      assertEquals(target, event.getJSONObject("payload").getInt("target"));
    }
  }
}
