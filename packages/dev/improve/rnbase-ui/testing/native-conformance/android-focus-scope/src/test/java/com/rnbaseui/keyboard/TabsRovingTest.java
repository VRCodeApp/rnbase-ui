package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.View;
import android.widget.FrameLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.runtime.ReactHostImpl;
import com.facebook.react.runtime.ReactSurfaceImpl;
import com.facebook.react.runtime.ReactSurfaceView;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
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
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.shadow.api.Shadow;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    TabsRovingTest.SurfaceBoundary.class, TabsRovingTest.HostBoundary.class,
    TabsRovingTest.EventBoundary.class, TabsRovingTest.LegacyTvEventBoundary.class,
    AndroidMenuTabBridgeTest.MapFactory.class,
})
public class TabsRovingTest {
  private static final int SURFACE = 1;
  private static final List<Event<?>> events = new ArrayList<>();
  private static BridgeReactContext currentContext;
  private static final EventDispatcher dispatcher = (EventDispatcher) Proxy.newProxyInstance(
      EventDispatcher.class.getClassLoader(), new Class<?>[] { EventDispatcher.class },
      (proxy, method, args) -> {
        if (method.getName().equals("dispatchEvent")) events.add((Event<?>) args[0]);
        return null;
      });

  // Only the host and surface methods backed by the unavailable RN JNI runtime are supplied.
  // Key capture, focus tracking, View props, and the native scope are the actual RN classes.
  @Implements(value = ReactSurfaceImpl.class, isInAndroidSdk = false)
  public static class SurfaceBoundary {
    @Implementation protected boolean isAttached$ReactAndroid() { return true; }
    @Implementation protected int getSurfaceID() { return SURFACE; }
    @Implementation protected void updateLayoutSpecs$ReactAndroid(int w, int h, int x, int y) {}
    @Implementation protected EventDispatcher getEventDispatcher$ReactAndroid() { return dispatcher; }
    @Implementation protected ReactHostImpl getReactHost$ReactAndroid() {
      return Shadow.newInstanceOf(ReactHostImpl.class);
    }
  }

  @Implements(value = ReactHostImpl.class, isInAndroidSdk = false)
  public static class HostBoundary {
    @Implementation protected ReactContext getCurrentReactContext() { return currentContext; }
    @Implementation protected boolean isInstanceInitialized() { return false; }
  }

  @Implements(className = "com.facebook.react.ReactAndroidHWInputDeviceHelper", isInAndroidSdk = false)
  public static class LegacyTvEventBoundary {
    @Implementation protected void dispatchEvent(ReactContext context, String type, int tag, int action) {
      // Skip the unrelated legacy onHWKeyEvent device channel and its JNI map.
    }
  }

  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class EventBoundary {
    @Implementation protected static EventDispatcher getEventDispatcher(ReactContext context) {
      return dispatcher;
    }

    @Implementation protected static UIManager getUIManagerForReactTag(ReactContext context, int tag) {
      return null;
    }
  }

  @Test public void replaysMountedTabsInAndroidWindows() throws Exception {
    String location = System.getProperty("rnbase.tabsRovingExchange");
    Assume.assumeTrue("Supply the packed Fabric projection", location != null);
    List<Path> trees;
    try (var paths = Files.list(Path.of(location))) {
      trees = paths.filter(path -> path.toString().endsWith("-tree.json")).sorted().toList();
    }
    assertFalse("No mounted Fabric projections", trees.isEmpty());
    var failures = new ArrayList<String>();
    for (Path tree : trees) {
      String id = tree.getFileName().toString().replace("-tree.json", "");
      try {
        var projection = new JSONObject(Files.readString(tree));
        ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
            ReactNativeFeatureFlagsLocalAccessor::new);
        ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
          @Override public boolean enableImperativeFocus() { return projection.optBoolean("imperativeFocus"); }
          @Override public boolean enableImperativeEvents() { return projection.optBoolean("imperativeFocus"); }
          @Override public boolean enableKeyEvents() {
            return projection.optBoolean("genericKeys");
          }
        });
        var result = new MountedComposite(projection).replay();
        Files.writeString(Path.of(location).resolve(id + "-events.json"), result.toString());
      } catch (AssertionError error) {
        failures.add(id + " " + error.getMessage());
      }
    }
    assertTrue(String.join("\n", failures), failures.isEmpty());
  }

  private static final class MountedComposite {
    private final Map<Integer, JavaOnlyMap> accessibilityStates = new HashMap<>();
    private final JSONObject tree;
    private final boolean vertical;
    private final boolean rtl;
    private final ReactViewManager manager = new ReactViewManager();
    private final RnbaseHardwareKeyScopeManager scopeManager = new RnbaseHardwareKeyScopeManager();
    private final RnbaseDisabledFocusManager disabledManager = new RnbaseDisabledFocusManager();
    private final JSResponderHandler responder = new JSResponderHandler();
    private final Map<Integer, ReactViewGroup> tabs = new HashMap<>();
    private ThemedReactContext context;
    private ReactViewGroup scope;
    private KeyEvent heldModifier;

    MountedComposite(JSONObject tree) throws Exception {
      this.tree = tree;
      vertical = tree.getString("orientation").equals("vertical");
      rtl = tree.getString("direction").equals("rtl");
    }

    JSONObject replay() throws Exception {
      try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
        Activity activity = controller.get();
        DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
        currentContext = new BridgeReactContext(activity) {
          @Override public void emitDeviceEvent(String name, Object args) {}
          @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
        };
        context = new ThemedReactContext(currentContext, activity, "Tabs", SURFACE);
        var nativeRoot = new ReactSurfaceView(activity, Shadow.newInstanceOf(ReactSurfaceImpl.class));
        nativeRoot.setId(SURFACE);
        var layout = new FrameLayout(activity);
        layout.setLayoutDirection(rtl ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
        activity.setContentView(nativeRoot);
        nativeRoot.addView(layout, 360, 340);
        JSONObject initial = tree.getJSONObject("initial");
        scope = scopeManager.createView(initial.getInt("tag"), context, null, null, responder);
        var before = button(tree.getInt("before"), "button");
        var after = button(tree.getInt("after"), "button");
        boolean toggle = tree.optBoolean("toggle");
        boolean outsideSpatial = tree.optBoolean("outsideSpatial");
        layout.addView(before, params(80, 40, toggle && !vertical && !outsideSpatial ? 120 : 10, 0));
        if (tree.has("outer")) {
          JSONObject outer = tree.getJSONObject("outer");
          JSONArray outerTabs = outer.getJSONArray("tabs");
          var outerScope = scopeManager.createView(outer.getInt("tag"), context, new ReactStylesDiffMap(
              JavaOnlyMap.of("compositeEndpointTags", JavaOnlyArray.of(outerTabs.getInt(0), outerTabs.getInt(1)),
                  "compositeTabOrientation", "horizontal", "compositeTabStop", outerTabs.getInt(0))),
              null, responder);
          outerScope.addView(button(outerTabs.getInt(0), "tab"), params(80, 30, 90, 0));
          outerScope.addView(button(outerTabs.getInt(1), "tab"), params(80, 30, 190, 0));
          layout.addView(outerScope, params(360, 40, 0, 0));
        }
        layout.addView(scope, params(360, 230, 0, 50));
        layout.addView(after, params(80, 40,
            outsideSpatial || (toggle && vertical) ? 250 : toggle ? 120 : 10,
            outsideSpatial ? 0 : 290));
        updateList(initial);
        int size = View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY);
        nativeRoot.measure(size, size);
        nativeRoot.layout(0, 0, 360, 360);
        // ReactSurfaceView and the RN Views leave child positioning to Fabric.
        layout.measure(size, size);
        layout.layout(0, 0, 360, 340);

        View decor = activity.getWindow().getDecorView();
        controller.windowFocusChanged(true);
        Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
        ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
        View start = decor.findViewById(tree.getInt("start"));
        assertNotNull(start);
        if (decor.findFocus() == start) start.clearFocus();
        var result = new JSONObject();
        if (tree.has("entryCommands")) {
          assertTrue(before.requestFocus());
          int origin = focused(decor);
          assertEquals(before.getId(), origin);
          result.put("entryOrigin", origin);
          events.clear();
          dispatchCommands(decor, tree.getJSONArray("entryCommands"));
        } else {
          events.clear();
          assertTrue(start.requestFocus());
        }
        int entryFocus = focused(decor);
        assertEquals("initial focus before the first hardware key", start.getId(), entryFocus);
        result.put("entryFocus", entryFocus).put("setup", takeEvents()).put("entryHosts", tabReadings(decor));
        if (tree.has("update")) updateList(tree.getJSONObject("update"));
        var returned = new JSONArray();
        JSONArray steps = tree.getJSONArray("steps");
        for (int i = 0; i < steps.length(); i++) returned.put(step(decor, window, steps.getJSONObject(i)));
        if (heldModifier != null) {
          int focused = focused(decor);
          dispatch(window, KeyEvent.changeAction(heldModifier, KeyEvent.ACTION_UP));
          result.put("cleanup", takeEvents());
          assertEquals(focused, focused(decor));
          heldModifier = null;
        }
        return result.put("steps", returned).put("finalHosts", tabReadings(decor));
      } finally {
        currentContext = null;
        events.clear();
      }
    }

    private JSONArray tabReadings(View decor) throws Exception {
      var readings = new JSONArray();
      for (var tab : tabs.values()) {
        assertSame(tab, decor.findViewById(tab.getId()));
        readings.put(new JSONObject().put("tag", tab.getId())
            .put("identity", System.identityHashCode(tab)).put("focused", tab.isFocused())
            .put("selected", tab.isSelected()).put("enabled", tab.isEnabled()));
      }
      return readings;
    }

    private JSONObject step(View decor, Object window, JSONObject action) throws Exception {
      int source = action.getInt("from");
      int target = action.getInt("target");
      String key = action.getString("key");
      int before = focused(decor);
      assertEquals("source for " + key, source, before);
      KeyEvent down = down(key, action.optString("modifier"));
      boolean hold = action.optBoolean("hold");
      var result = new JSONObject();
      if (hold && heldModifier != null) {
        assertEquals(heldModifier.getKeyCode(), down.getKeyCode());
        dispatch(window, KeyEvent.changeAction(heldModifier, KeyEvent.ACTION_UP));
        result.put("releasedModifier", takeEvents());
        heldModifier = null;
      }
      if (heldModifier != null) {
        assertEquals(heldModifier.getMetaState(), down.getMetaState());
        result.put("heldMetaState", heldModifier.getMetaState());
      }
      dispatch(window, down);
      JSONArray downEvents = takeEvents();
      // In the paired runner React commands come later. Any earlier spatial movement
      // changes the sender of key-up and could itself cause an unwanted activation.
      boolean stockMovesFocus = key.equals("Tab") || action.optBoolean("spatial");
      int afterDown = focused(decor);
      assertEquals("before React focus commands for " + key, stockMovesFocus ? target : source, afterDown);
      boolean navigation = !stockMovesFocus && (key.startsWith("Arrow")
          || key.equals("Home") || key.equals("End") || KeyEvent.isModifierKey(down.getKeyCode()));
      if (navigation) assertKey(downEvents, "topKeyDown", source, key);
      dispatchCommands(decor, action.getJSONArray("commands"));
      JSONArray focusEvents = takeEvents();
      int afterCommands = focused(decor);
      assertEquals("focus after " + key + " command", target, afterCommands);
      if (hold) {
        assertTrue(KeyEvent.isModifierKey(down.getKeyCode()));
        heldModifier = down;
      } else {
        dispatch(window, KeyEvent.changeAction(down, KeyEvent.ACTION_UP));
      }
      JSONArray upEvents = takeEvents();
      int after = focused(decor);
      assertEquals("focus after " + key + " up", target, after);
      if (navigation && !hold) assertKey(upEvents, "topKeyUp", target, key);
      if (key.equals("Enter")) assertEquals("one Android activation on Enter release", 1,
          count(upEvents, "topClick"));
      updateList(action.getJSONObject("list"));
      return result.put("afterCommit", focused(decor)).put("before", before).put("afterDown", afterDown)
          .put("afterCommands", afterCommands).put("after", after)
          .put("down", downEvents).put("focus", focusEvents).put("up", upEvents);
    }

    private void dispatchCommands(View decor, JSONArray commands) throws Exception {
      for (int i = 0; i < commands.length(); i++) {
        JSONObject command = commands.getJSONObject(i);
        String name = command.getString("command");
        var args = new JavaOnlyArray();
        for (int j = 0; j < command.getJSONArray("args").length(); j++) {
          args.pushInt(command.getJSONArray("args").getInt(j));
        }
        ReactViewGroup view = decor.findViewById(command.getInt("tag"));
        assertNotNull(view);
        (view == scope ? scopeManager : name.equals("focusTarget") ? disabledManager : manager)
            .receiveCommand(view, name, args);
        shadowOf(Looper.getMainLooper()).idle();
      }
    }

    private void updateList(JSONObject list) throws Exception {
      var tags = new JavaOnlyArray();
      JSONArray registered = list.getJSONArray("compositeEndpointTags");
      for (int i = 0; i < registered.length(); i++) tags.pushInt(registered.getInt(i));
      var scopeProps = JavaOnlyMap.of("compositeEndpointTags", tags);
      if (list.has("compositeTabOrientation")) {
        scopeProps.putString("compositeTabOrientation", list.getString("compositeTabOrientation"));
        scopeProps.putInt("compositeTabStop", list.getInt("compositeTabStop"));
      }
      if (list.has("compositeCaptureAllArrows")) {
        scopeProps.putBoolean("compositeCaptureAllArrows", list.getBoolean("compositeCaptureAllArrows"));
      }
      scopeManager.updateProperties(scope, new ReactStylesDiffMap(scopeProps));
      JSONArray rows = list.getJSONArray("tabs");
      var liveTags = new java.util.HashSet<Integer>();
      for (int i = 0; i < rows.length(); i++) {
        JSONObject row = rows.getJSONObject(i);
        int tag = row.getInt("tag");
        liveTags.add(tag);
        JSONObject state = row.getJSONObject("state");
        boolean selected = state.optBoolean("selected");
        var accessibilityState = JavaOnlyMap.of("selected", selected,
             "disabled", state.optBoolean("disabled"));
        var props = JavaOnlyMap.of("role", tree.optBoolean("toggle") ? "button" : "tab",
            "accessibilityState", accessibilityState);
        for (String name : List.of("accessible", "focusable")) {
          if (row.has(name)) props.putBoolean(name, row.getBoolean(name));
        }
        var view = tabs.get(tag);
        if (view == null) {
          view = manager.createView(tag, context, new ReactStylesDiffMap(props), null, responder);
          tabs.put(tag, view);
          int x = vertical ? 80 : 20 + (rtl ? 2 - i : i) * 100;
          int y = vertical ? 10 + i * 65 : 50;
          scope.addView(view, params(80, 42, x, y));
          view.layout(x, y, x + 80, y + 42);
          if (state.optBoolean("disabled")) {
            assertFalse("The unregistered disabled View is disabled", view.isEnabled());
          }
          // Older captures recorded only the disabled state and always used tag 9001.
          int registrationTag = row.optInt("registrationTag",
              !row.has("registrationTag") && state.optBoolean("disabled") ? 9001 : View.NO_ID);
          if (registrationTag != View.NO_ID) {
            var registration = disabledManager.createView(registrationTag, context,
                new ReactStylesDiffMap(JavaOnlyMap.of("targetTag", tag)), null, responder);
            scope.addView(registration, 0, 0);
          }
        } else if (!accessibilityState.equals(accessibilityStates.get(tag))) {
          manager.updateProperties(view, new ReactStylesDiffMap(JavaOnlyMap.of(
              "accessibilityState", accessibilityState)));
        }
        accessibilityStates.put(tag, accessibilityState);
        assertEquals("stock Android selected state", selected, view.isSelected());
      }
      tabs.entrySet().removeIf(entry -> {
        if (liveTags.contains(entry.getKey())) return false;
        accessibilityStates.remove(entry.getKey());
        scope.removeView(entry.getValue());
        return true;
      });
    }

    private ReactViewGroup button(int tag, String role) {
      return manager.createView(tag, context, new ReactStylesDiffMap(
          JavaOnlyMap.of("role", role, "focusable", true)), null, responder);
    }
  }

  private static FrameLayout.LayoutParams params(int w, int h, int x, int y) {
    var params = new FrameLayout.LayoutParams(w, h, android.view.Gravity.LEFT | android.view.Gravity.TOP);
    params.leftMargin = x;
    params.topMargin = y;
    return params;
  }

  private static int focused(View decor) {
    View view = decor.findFocus();
    return view == null ? View.NO_ID : view.getId();
  }

  private static void dispatch(Object window, KeyEvent key) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, key));
    shadowOf(Looper.getMainLooper()).idle();
  }

  private static JSONArray takeEvents() throws Exception {
    var records = new JSONArray();
    for (Event<?> event : events) {
      assertEquals(SURFACE, event.getSurfaceId());
      var payload = new JSONObject(event.internal_getEventData$ReactAndroid().toHashMap());
      records.put(new JSONObject().put("type", event.getEventName()).put("tag", event.getViewTag())
          .put("payload", payload));
    }
    events.clear();
    return records;
  }

  private static void assertKey(JSONArray records, String type, int target, String key) throws Exception {
    assertEquals("one " + type + " for " + key, 1, records.length());
    JSONObject record = records.getJSONObject(0);
    assertEquals(type, record.getString("type"));
    assertEquals(target, record.getInt("tag"));
    assertEquals(key, record.getJSONObject("payload").getString("key"));
  }

  private static int count(JSONArray records, String type) throws Exception {
    int total = 0;
    for (int i = 0; i < records.length(); i++) {
      if (type.equals(records.getJSONObject(i).getString("type"))) total++;
    }
    return total;
  }

  private static KeyEvent down(String key, String modifier) {
    int code = switch (key) {
      case "Tab" -> KeyEvent.KEYCODE_TAB;
      case "Enter" -> KeyEvent.KEYCODE_ENTER;
      case "ArrowLeft" -> KeyEvent.KEYCODE_DPAD_LEFT;
      case "ArrowRight" -> KeyEvent.KEYCODE_DPAD_RIGHT;
      case "ArrowUp" -> KeyEvent.KEYCODE_DPAD_UP;
      case "ArrowDown" -> KeyEvent.KEYCODE_DPAD_DOWN;
      case "Home" -> KeyEvent.KEYCODE_MOVE_HOME;
      case "End" -> KeyEvent.KEYCODE_MOVE_END;
      case "Shift" -> KeyEvent.KEYCODE_SHIFT_LEFT;
      case "Control" -> KeyEvent.KEYCODE_CTRL_LEFT;
      case "Alt" -> KeyEvent.KEYCODE_ALT_LEFT;
      case "Meta" -> KeyEvent.KEYCODE_META_LEFT;
      default -> throw new AssertionError("Unexpected key " + key);
    };
    int meta = switch (modifier) {
      case "shiftKey" -> KeyEvent.META_SHIFT_ON;
      case "ctrlKey" -> KeyEvent.META_CTRL_ON;
      case "altKey" -> KeyEvent.META_ALT_ON;
      case "metaKey" -> KeyEvent.META_META_ON;
      default -> 0;
    };
    long time = SystemClock.uptimeMillis();
    return new KeyEvent(time, time, KeyEvent.ACTION_DOWN, code, 0, meta, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
  }
}
