package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.View;
import android.view.accessibility.AccessibilityNodeInfo;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.runtime.ReactHostImpl;
import com.facebook.react.runtime.ReactSurfaceImpl;
import com.facebook.react.runtime.ReactSurfaceView;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Assume;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.shadow.api.Shadow;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    SliderHardwareKeyTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
    SliderKeyReplayTest.SurfaceBoundary.class, SliderKeyReplayTest.HostBoundary.class,
    TabsRovingTest.LegacyTvEventBoundary.class,
})
public class SliderKeyReplayTest {
  private static final Map<String, Integer> KEYS = Map.of(
      "ArrowLeft", KeyEvent.KEYCODE_DPAD_LEFT, "ArrowRight", KeyEvent.KEYCODE_DPAD_RIGHT,
      "ArrowUp", KeyEvent.KEYCODE_DPAD_UP, "ArrowDown", KeyEvent.KEYCODE_DPAD_DOWN,
      "PageUp", KeyEvent.KEYCODE_PAGE_UP, "PageDown", KeyEvent.KEYCODE_PAGE_DOWN,
      "Home", KeyEvent.KEYCODE_MOVE_HOME, "End", KeyEvent.KEYCODE_MOVE_END,
      "Tab", KeyEvent.KEYCODE_TAB, "Enter", KeyEvent.KEYCODE_ENTER);

  private ReactViewManager views;
  private ReactViewManager controls;
  private RnbaseHardwareKeyScopeManager scopes;
  private final Map<String, View> named = new HashMap<>();
  private final Map<Integer, JSONObject> appliedProps = new HashMap<>();
  private boolean recordFocus;
  private static BridgeReactContext app;

  @Implements(value = ReactSurfaceImpl.class, isInAndroidSdk = false)
  public static class SurfaceBoundary {
    @Implementation protected boolean isAttached$ReactAndroid() { return true; }
    @Implementation protected int getSurfaceID() { return 1; }
    @Implementation protected ReactHostImpl getReactHost$ReactAndroid() {
      return Shadow.newInstanceOf(ReactHostImpl.class);
    }
    @Implementation protected void updateLayoutSpecs$ReactAndroid(int w, int h, int x, int y) {}
    @Implementation protected EventDispatcher getEventDispatcher$ReactAndroid() {
      return SliderHardwareKeyTest.EventBridge.getEventDispatcher(app);
    }
  }

  @Implements(value = ReactHostImpl.class, isInAndroidSdk = false)
  public static class HostBoundary {
    @Implementation protected ReactContext getCurrentReactContext() { return app; }
    @Implementation protected boolean isInstanceInitialized() { return false; }
  }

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
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableImperativeFocus() { return true; }
      @Override public boolean enableKeyEvents() {
        return Boolean.getBoolean("rnbase.sliderGenericKeys");
      }
    });
    views = new ReactViewManager();
    scopes = new RnbaseHardwareKeyScopeManager();
    SliderHardwareKeyTest.EventBridge.available = true;
    for (Path plan : plans) {
      var fixture = new JSONObject(Files.readString(plan));
      var events = replay(fixture);
      Files.writeString(Path.of(plan.toString().replace("-tree.json", "-events.json")),
          events.toString());
    }
  }

  private JSONArray replay(JSONObject fixture) throws Exception {
    recordFocus = fixture.optBoolean("nativeFocusEvents");
    named.clear();
    appliedProps.clear();
    var results = new JSONArray();
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      var decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      if (fixture.isNull("initialFocus")) {
        ReflectionHelpers.callInstanceMethod(window, "ensureTouchModeLocally",
            ClassParameter.from(boolean.class, true));
      }
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      app = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(app, activity, "SliderReplay", 1);
      // Resolve the manager from the packed package so the same fixture can mount
      // the original archive as well as a build with the control manager.
      controls = new RnbaseHardwareKeyboardPackage().createViewManagers(app)
          .stream().filter(manager -> manager.getName().equals("RnbaseSliderControl"))
          .map(ReactViewManager.class::cast).findFirst().orElse(null);
      String bridge = fixture.optString("manager", "current");
      assertEquals("Packed thumb registration capability",
          !bridge.equals("legacy"), scopes.getNativeProps().containsKey("sliderThumb"));
      assertEquals("Packed control manager capability", bridge.equals("current"), controls != null);
      var root = commit(context, fixture.getJSONObject("tree"), null);
      var surface = new ReactSurfaceView(context, Shadow.newInstanceOf(ReactSurfaceImpl.class));
      surface.setId(1);
      surface.setRootViewTag(1);
      surface.addView(root, 240, 360);
      activity.setContentView(surface);
      controller.windowFocusChanged(true);
      layout(root, 0);
      shadowOf(Looper.getMainLooper()).idle();
      if (fixture.isNull("initialFocus")) {
        assertEquals("No initial input focus", null, decor.findFocus());
      } else {
        assertTrue("Initial outside focus",
            named.get(fixture.getString("initialFocus")).requestFocusFromTouch());
      }
      var actions = fixture.getJSONArray("actions");
      long enterDownTime = 0;
      for (int i = 0; i < actions.length(); i++) {
        var action = actions.getJSONObject(i);
        String before = focused(decor);
        var checkpoint = new JSONObject();
        if (recordFocus) checkpoint.put("beforeTag", focusTag(decor));
        var events = SliderHardwareKeyTest.EventBridge.events;
        events.clear();
        String kind = action.getString("kind");
        String target = action.isNull("target") ? null : action.getString("target");
        switch (kind) {
          case "focus":
            views.receiveCommand((ReactViewGroup) named.get(target), "focus", null);
            break;
          case "tab":
            press(window, "Tab", action.optBoolean("shiftKey"));
            break;
          case "key":
            assertEquals(fixture.getString("title"), target, before);
            press(window, action.getString("key"), action.optBoolean("shiftKey"));
            break;
          case "enter":
            assertEquals(fixture.getString("title"), target, before);
            String phase = action.getString("phase");
            if (phase.equals("down")) enterDownTime = SystemClock.uptimeMillis();
            int repeat = phase.equals("repeat") ? 1 : 0;
            int keyAction = phase.equals("down") || repeat != 0
                ? KeyEvent.ACTION_DOWN : KeyEvent.ACTION_UP;
            int flags = phase.equals("cancel") ? KeyEvent.FLAG_CANCELED : 0;
            dispatch(window, new KeyEvent(enterDownTime, SystemClock.uptimeMillis(), keyAction,
                KeyEvent.KEYCODE_ENTER, repeat, 0, 1, 0, flags, InputDevice.SOURCE_KEYBOARD));
            break;
          case "adjust":
            var thumb = named.get(target);
            var info = thumb.createAccessibilityNodeInfo();
            assertEquals("android.widget.SeekBar", info.getClassName().toString());
            assertEquals(action.getInt("value"), info.getRangeInfo().getCurrent(), 0);
            int id = switch (action.getString("actionName")) {
              case "increment" -> AccessibilityNodeInfo.ACTION_SCROLL_FORWARD;
              case "decrement" -> AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD;
              default -> throw new AssertionError(action);
            };
            thumb.performAccessibilityAction(id, null);
            target = before;
            break;
          case "render":
            named.clear();
            assertEquals(root, commit(context, action.getJSONObject("tree"), root));
            layout(root, 0);
            shadowOf(Looper.getMainLooper()).idle();
            if (recordFocus) {
              checkpoint.put("afterProps", jsonFocus(decor)).put("afterPropsTag", focusTag(decor));
              var commands = action.getJSONArray("commands");
              for (int j = 0; j < commands.length(); j++) {
                var command = commands.getJSONObject(j);
                assertEquals("blur", command.getString("name"));
                assertEquals(0, command.getJSONArray("args").length());
                ReactViewGroup commandHost = root.findViewById(command.getInt("tag"));
                assertTrue("Missing command host", commandHost != null);
                views.receiveCommand(commandHost, "blur", null);
                shadowOf(Looper.getMainLooper()).idle();
              }
            }
            break;
          default:
            throw new AssertionError(action);
        }
        String after = focused(decor);
        if (recordFocus) checkpoint.put("afterTag", focusTag(decor));
        else assertEquals(fixture.getString("title") + " " + action, target, after);
        var serialized = new JSONArray();
        for (var event : events) {
          assertEquals(1, event.getSurfaceId());
          var data = event.internal_getEventData$ReactAndroid();
          serialized.put(new JSONObject().put("type", event.getEventName())
              .put("tag", event.getViewTag())
              .put("payload", data == null ? new JSONObject() : new JSONObject(data.toHashMap())));
        }
        results.put(checkpoint.put("action", action)
            .put("before", before == null ? JSONObject.NULL : before)
            .put("after", after == null ? JSONObject.NULL : after).put("events", serialized));
      }
    } finally {
      app = null;
    }
    return results;
  }

  private static Object focusTag(View decor) {
    View focus = decor.findFocus();
    return focus == null ? JSONObject.NULL : focus.getId();
  }

  private Object jsonFocus(View decor) {
    String focus = focused(decor);
    return focus == null ? JSONObject.NULL : focus;
  }

  private String focused(View decor) {
    View focus = decor.findFocus();
    if (focus == null) return null;
    return named.entrySet().stream().filter(entry -> entry.getValue() == focus)
        .map(Map.Entry::getKey).findFirst().orElseGet(() -> {
          if (!recordFocus) throw new AssertionError("Unnamed focused View " + focus.getId());
          return "tag:" + focus.getId();
        });
  }

  private ReactViewGroup commit(ThemedReactContext context, JSONObject node, ReactViewGroup host)
      throws Exception {
    var props = node.getJSONObject("props");
    int tag = node.getInt("tag");
    String component = node.getString("name");
    if (component.equals("RnbaseHardwareKeyScope")) {
      if (host == null) {
        host = (ReactViewGroup) scopes.createViewInstance(context);
        host.setId(tag);
        host.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
      }
      if (changed(tag, props)) {
        var registration = JavaOnlyMap.of("inputTag", props.getInt("inputTag"),
            "sliderThumb", props.optBoolean("sliderThumb"));
        if (scopes.getNativeProps().containsKey("skipKeyboardTab")) {
          registration.putBoolean("skipKeyboardTab", props.optBoolean("skipKeyboardTab"));
        }
        if (scopes.getNativeProps().containsKey("sliderTabOnly")) {
          registration.putBoolean("sliderTabOnly", props.optBoolean("sliderTabOnly"));
        }
        scopes.updateProperties(host, new ReactStylesDiffMap(registration));
      }
      return host;
    }
    ReactViewManager manager = switch (component) {
      case "RCTView" -> views;
      case "RnbaseSliderControl" -> controls;
      default -> throw new AssertionError(component);
    };
    assertTrue("Missing manager for " + component, manager != null);
    if (host == null) {
      if (recordFocus) {
        host = manager.createView(tag, context, null, null, new JSResponderHandler());
      } else {
        host = manager.createViewInstance(context);
        host.setId(tag);
      }
    }
    var previous = recordFocus ? appliedProps.get(tag) : null;
    if (changed(tag, props)) updateHost(manager, host, props, previous);
    String name = props.optString("testID");
    if (!name.isEmpty()) named.put(name, host);
    var children = node.getJSONArray("children");
    for (int i = host.getChildCount() - 1; i >= 0; i--) {
      int childTag = host.getChildAt(i).getId();
      boolean present = false;
      for (int j = 0; j < children.length(); j++) {
        if (children.getJSONObject(j).getInt("tag") == childTag) present = true;
      }
      if (!present) host.removeViewAt(i);
    }
    for (int i = 0; i < children.length(); i++) {
      var childNode = children.getJSONObject(i);
      var current = (ReactViewGroup) host.getChildAt(i);
      if (current != null) assertEquals("Existing Fabric child", childNode.getInt("tag"), current.getId());
      var child = commit(context, childNode, current);
      if (current == null) host.addView(child, i);
    }
    return host;
  }

  private boolean changed(int tag, JSONObject props) {
    var previous = appliedProps.put(tag, props);
    return previous == null || !previous.toString().equals(props.toString());
  }

  private static void updateHost(ReactViewManager manager, ReactViewGroup host, JSONObject props,
      JSONObject previous) throws Exception {
    var update = new JavaOnlyMap();
    for (String name : List.of("focusable", "accessible")) {
      if (changedProp(previous, props, name)) update.putBoolean(name, props.optBoolean(name));
    }
    if (props.has("accessibilityRole") && changedProp(previous, props, "accessibilityRole")) {
      update.putString("accessibilityRole", props.getString("accessibilityRole"));
    }
    if (props.has("accessibilityState") && changedProp(previous, props, "accessibilityState")) {
      update.putMap("accessibilityState", JavaOnlyMap.of("disabled",
          props.getJSONObject("accessibilityState").optBoolean("disabled")));
    }
    var actions = props.optJSONArray("accessibilityActions");
    if (actions != null && changedProp(previous, props, "accessibilityActions")) {
      var nativeActions = new JavaOnlyArray();
      for (int i = 0; i < actions.length(); i++) {
        nativeActions.pushMap(JavaOnlyMap.of("name", actions.getJSONObject(i).getString("name")));
      }
      update.putArray("accessibilityActions", nativeActions);
    }
    var value = props.optJSONObject("accessibilityValue");
    if (value != null && changedProp(previous, props, "accessibilityValue")) {
      var range = new JavaOnlyMap();
      for (String bound : new String[] {"min", "max", "now"}) {
        if (value.has(bound)) range.putDouble(bound, value.getDouble(bound));
      }
      update.putMap("accessibilityValue", range);
    }
    manager.updateProperties(host, new ReactStylesDiffMap(update));
  }

  private static boolean changedProp(JSONObject previous, JSONObject next, String key) {
    return previous == null || !Objects.equals(previous.optString(key), next.optString(key));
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
      dispatch(window, phase);
    }
  }

  private static void dispatch(Object window, KeyEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent",
        ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }
}
