package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.View;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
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
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    SliderHardwareKeyTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class SliderKeyReplayTest {
  private static final String REGISTRATION = "slider-keys-";
  private static final Map<String, Integer> KEYS = Map.of(
      "ArrowLeft", KeyEvent.KEYCODE_DPAD_LEFT, "ArrowRight", KeyEvent.KEYCODE_DPAD_RIGHT,
      "ArrowUp", KeyEvent.KEYCODE_DPAD_UP, "ArrowDown", KeyEvent.KEYCODE_DPAD_DOWN,
      "PageUp", KeyEvent.KEYCODE_PAGE_UP, "PageDown", KeyEvent.KEYCODE_PAGE_DOWN,
      "Home", KeyEvent.KEYCODE_MOVE_HOME, "End", KeyEvent.KEYCODE_MOVE_END,
      "Tab", KeyEvent.KEYCODE_TAB, "Enter", KeyEvent.KEYCODE_ENTER);

  private ReactViewManager views;
  private RnbaseHardwareKeyScopeManager scopes;
  private final Map<String, View> named = new HashMap<>();

  @Test public void replaysMountedSliderCases() throws Exception {
    String directory = System.getProperty("rnbase.sliderKeyExchange");
    Assume.assumeNotNull(directory);
    Path path = Path.of(directory);
    List<Path> plans;
    try (var entries = Files.list(path)) {
      plans = entries.filter(file -> file.toString().endsWith("-tree.json")).sorted().toList();
    }
    assertTrue("Missing Fabric case plans", !plans.isEmpty());
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    views = new ReactViewManager();
    scopes = new RnbaseHardwareKeyScopeManager();
    SliderHardwareKeyTest.EventBridge.available = true;
    assertTrue("Packed manager must support Slider registration",
        scopes.getNativeProps().containsKey("sliderThumb"));
    for (Path plan : plans) {
      var fixture = new JSONObject(Files.readString(plan));
      var events = replay(fixture);
      Files.writeString(Path.of(plan.toString().replace("-tree.json", "-events.json")),
          events.toString());
    }
  }

  private JSONArray replay(JSONObject fixture) throws Exception {
    named.clear();
    var results = new JSONArray();
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var app = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(app, activity, "SliderReplay", 1);
      var root = mount(context, fixture.getJSONObject("tree"));
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      layout(root, 0);
      shadowOf(Looper.getMainLooper()).idle();
      assertTrue("Initial outside focus", named.get("before").requestFocusFromTouch());
      var decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      var actions = fixture.getJSONArray("actions");
      for (int i = 0; i < actions.length(); i++) {
        var action = actions.getJSONObject(i);
        String before = focused(decor);
        var events = SliderHardwareKeyTest.EventBridge.events;
        events.clear();
        String kind = action.getString("kind");
        String target = action.getString("target");
        switch (kind) {
          case "focus":
            assertTrue(fixture.getString("title"), named.get(target).requestFocusFromTouch());
            break;
          case "tab":
            press(window, "Tab", action.optBoolean("shiftKey"));
            break;
          case "key":
            assertEquals(fixture.getString("title"), target, before);
            press(window, action.getString("key"), action.optBoolean("shiftKey"));
            break;
          default:
            throw new AssertionError(action);
        }
        String after = focused(decor);
        assertEquals(fixture.getString("title") + " " + action, target, after);
        var serialized = new JSONArray();
        for (var event : events) {
          assertEquals(1, event.getSurfaceId());
          var data = event.internal_getEventData$ReactAndroid();
          serialized.put(new JSONObject().put("type", event.getEventName())
              .put("tag", event.getViewTag())
              .put("payload", data == null ? new JSONObject() : new JSONObject(data.toHashMap())));
        }
        results.put(new JSONObject().put("action", action).put("before", before)
            .put("after", after).put("events", serialized));
      }
    }
    return results;
  }

  private String focused(View decor) {
    View focus = decor.findFocus();
    assertNotNull("Native input focus", focus);
    return named.entrySet().stream().filter(entry -> entry.getValue() == focus)
        .map(Map.Entry::getKey).findFirst().orElseThrow();
  }

  private ReactViewGroup mount(ThemedReactContext context, JSONObject node) throws Exception {
    var props = node.getJSONObject("props");
    String name = props.optString("testID");
    if (name.startsWith(REGISTRATION)) {
      var scope = (ReactViewGroup) scopes.createViewInstance(context);
      scope.setId(node.getInt("tag"));
      scopes.updateProperties(scope, new ReactStylesDiffMap(JavaOnlyMap.of(
          "inputTag", Integer.parseInt(name.substring(REGISTRATION.length())), "sliderThumb", true)));
      scope.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
      return scope;
    }
    var host = views.createViewInstance(context);
    host.setId(node.getInt("tag"));
    var update = JavaOnlyMap.of("focusable", props.optBoolean("focusable"),
        "accessible", props.optBoolean("accessible"));
    if (props.has("accessibilityRole")) {
      update.putString("accessibilityRole", props.getString("accessibilityRole"));
    }
    if (props.has("accessibilityState")) {
      update.putMap("accessibilityState", JavaOnlyMap.of("disabled",
          props.getJSONObject("accessibilityState").optBoolean("disabled")));
    }
    var value = props.optJSONObject("accessibilityValue");
    if (value != null) {
      var range = new JavaOnlyMap();
      for (String bound : new String[] {"min", "max", "now"}) {
        if (value.has(bound)) range.putDouble(bound, value.getDouble(bound));
      }
      update.putMap("accessibilityValue", range);
    }
    views.updateProperties(host, new ReactStylesDiffMap(update));
    if (!name.isEmpty()) named.put(name, host);
    var children = node.getJSONArray("children");
    for (int i = 0; i < children.length(); i++) {
      host.addView(mount(context, children.getJSONObject(i)));
    }
    return host;
  }

  // Give stock FocusFinder deterministic visible siblings for the committed Fabric tree.
  private static int layout(ReactViewGroup view, int top) {
    if (view instanceof RnbaseHardwareKeyScope) {
      view.layout(0, top, 0, top);
      return 0;
    }
    int height = 0;
    for (int i = 0; i < view.getChildCount(); i++) {
      height += layout((ReactViewGroup) view.getChildAt(i), height);
    }
    height = Math.max(40, height);
    view.layout(0, top, 240, top + height);
    return height;
  }

  private static void press(Object window, String key, boolean shift) {
    long time = SystemClock.uptimeMillis();
    var down = new KeyEvent(time, time, KeyEvent.ACTION_DOWN, KEYS.get(key), 0,
        shift ? KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON : 0,
        1, 0, 0, InputDevice.SOURCE_KEYBOARD);
    for (KeyEvent phase : List.of(down, KeyEvent.changeAction(down, KeyEvent.ACTION_UP))) {
      ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent",
          ClassParameter.from(InputEvent.class, phase));
      shadowOf(Looper.getMainLooper()).idle();
    }
  }
}
