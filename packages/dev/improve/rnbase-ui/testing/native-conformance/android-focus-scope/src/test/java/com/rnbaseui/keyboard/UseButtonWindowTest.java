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
import android.view.MotionEvent;
import android.view.View;
import android.widget.FrameLayout;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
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
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.RCTModernEventEmitter;
import com.facebook.react.uimanager.events.TouchEvent;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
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
    UseButtonWindowTest.SurfaceBoundary.class, UseButtonWindowTest.HostBoundary.class,
    TabsRovingTest.LegacyTvEventBoundary.class, ToolbarFocusTest.EventBoundary.class,
    UseButtonWindowTest.MapFactory.class,
})
public class UseButtonWindowTest {
  private static final int SURFACE = 1;
  private static BridgeReactContext reactContext;

  @Implements(value = Arguments.class, isInAndroidSdk = false)
  public static class MapFactory {
    @Implementation protected static WritableMap createMap() { return new JavaOnlyMap(); }
    @Implementation protected static WritableArray createArray() { return new JavaOnlyArray(); }
  }

  @Implements(value = ReactSurfaceImpl.class, isInAndroidSdk = false)
  public static class SurfaceBoundary {
    @Implementation protected boolean isAttached$ReactAndroid() { return true; }
    @Implementation protected int getSurfaceID() { return SURFACE; }
    @Implementation protected ReactHostImpl getReactHost$ReactAndroid() {
      return Shadow.newInstanceOf(ReactHostImpl.class);
    }
    @Implementation protected void updateLayoutSpecs$ReactAndroid(int w, int h, int x, int y) {}
    @Implementation protected EventDispatcher getEventDispatcher$ReactAndroid() {
      return ToolbarFocusTest.EventBoundary.getEventDispatcher(reactContext);
    }
  }

  @Implements(value = ReactHostImpl.class, isInAndroidSdk = false)
  public static class HostBoundary {
    @Implementation protected ReactContext getCurrentReactContext() { return reactContext; }
    @Implementation protected boolean isInstanceInitialized() { return false; }
  }

  @Test public void exchangesStockViewKeyPhasesWithFabric() throws Exception {
    exchange("rnbase.useButtonExchange");
  }

  @Test public void exchangesPublicChoiceKeyPhasesWithFabric() throws Exception {
    exchange("rnbase.choiceKeyExchange");
  }

  private static void exchange(String property) throws Exception {
    String path = System.getProperty(property);
    Assume.assumeNotNull(path);
    Path exchange = Path.of(path);
    JSONArray ids = read(exchange.resolve("scenarios.json")).getJSONArray("ids");
    assertTrue(ids.length() > 0);
    for (int i = 0; i < ids.length(); i++) {
      String id = ids.getString(i);
      JSONObject plan = read(exchange.resolve(id + "-plan.json"));
      ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
          ReactNativeFeatureFlagsLocalAccessor::new);
      ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
        @Override public boolean enableKeyEvents() { return plan.optBoolean("genericKeys"); }
        @Override public boolean enableImperativeFocus() { return plan.optBoolean("imperative", true); }
        @Override public boolean enableImperativeEvents() { return plan.optBoolean("imperative", true); }
      });
      replay(exchange, id, plan);
    }
  }

  private static void replay(Path exchange, String id, JSONObject plan) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      reactContext = new BridgeReactContext(activity) {
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(reactContext, activity, "UseButton", SURFACE);
      var surface = new ReactSurfaceView(context, Shadow.newInstanceOf(ReactSurfaceImpl.class));
      surface.setId(SURFACE);
      surface.setRootViewTag(SURFACE);
      var container = new FrameLayout(activity);
      activity.setContentView(surface);
      surface.addView(container, 300, 360);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));

      var mounted = new Mount(context, container);
      mounted.update(plan.getJSONObject("tree"));
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
      boolean choiceNodes = plan.optBoolean("choiceNodes");
      if (choiceNodes) write(exchange.resolve(id + "-initial-node.json"), mounted.probeNode());
      JSONArray steps = plan.getJSONArray("steps");
      long start = 0;
      for (int index = 0; index < steps.length(); index++) {
        JSONObject step = steps.getJSONObject(index);
        String prefix = id + "-" + index;
        JSONObject input = read(exchange.resolve(prefix + "-input.json"));
        if (input.has("tree")) mounted.replace(input.getJSONObject("tree"));
        mounted.commands(input.getJSONArray("commands"));
        switch (step.getString("phase")) {
          case "focus", "focus-after", "focus-child", "focus-sibling", "replace" -> {}
          case "down" -> {
            start = SystemClock.uptimeMillis();
            dispatch(window, key(step.getString("key"), start, KeyEvent.ACTION_DOWN, 0));
          }
          case "repeat" -> dispatch(window, key(step.getString("key"), start, KeyEvent.ACTION_DOWN,
              step.optInt("repeatCount", 1)));
          case "up" -> dispatch(window, key(step.getString("key"), start, KeyEvent.ACTION_UP, 0));
          case "tap" -> {
            var target = mounted.named.get("probe");
            int[] location = new int[2];
            target.getLocationInWindow(location);
            long downTime = SystemClock.uptimeMillis();
            for (int action : new int[] {MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP}) {
              var event = MotionEvent.obtain(downTime, SystemClock.uptimeMillis(), action,
                  location[0] + 16, location[1] + 16, 0);
              event.setSource(InputDevice.SOURCE_TOUCHSCREEN);
              dispatch(window, event);
            }
          }
          default -> throw new AssertionError(step);
        }
        write(exchange.resolve(prefix + "-events.json"), mounted.frame(decor));
        mounted.commands(read(exchange.resolve(prefix + "-react.json")).getJSONArray("commands"));
        write(exchange.resolve(prefix + "-settled.json"), mounted.frame(decor));
        if (choiceNodes) {
          mounted.commitProbeState(read(exchange.resolve(prefix + "-committed.json")));
          write(exchange.resolve(prefix + "-node.json"), mounted.probeNode());
        }
      }
    } finally {
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
      reactContext = null;
    }
  }

  private static final class Mount {
    private final ThemedReactContext context;
    private final FrameLayout container;
    private final ReactViewManager manager = new ReactViewManager();
    private final RnbaseHardwareKeyScopeManager keys = new RnbaseHardwareKeyScopeManager();
    private final RnbaseDisabledFocusManager disabled = new RnbaseDisabledFocusManager();
    private final JSResponderHandler responder = new JSResponderHandler();
    private final Map<String, ReactViewGroup> named = new HashMap<>();
    private final Map<Integer, ReactViewManager> managers = new HashMap<>();

    Mount(ThemedReactContext context, FrameLayout container) {
      this.context = context;
      this.container = container;
    }

    void update(JSONObject tree) throws Exception {
      var root = mount(tree);
      container.addView(root, 240, 240);
      container.layout(0, 0, 300, 360);
      layout(root, 0);
      assertTrue("Starting view must receive focus", named.get("before").requestFocus());
      shadowOf(Looper.getMainLooper()).idle();
    }

    void replace(JSONObject tree) throws Exception {
      // The pinned rerender changes only the button key. Keep the composite
      // and surrounding focus targets mounted with their original tags.
      var old = named.get("probe");
      var parent = (ReactViewGroup) old.getParent();
      assertEquals(2, parent.getChildCount());
      assertTrue("Move focus off the outgoing View", named.get("before").requestFocus());
      shadowOf(Looper.getMainLooper()).idle();
      for (int i = 0; i < parent.getChildCount(); i++) managers.remove(parent.getChildAt(i).getId());
      parent.removeAllViews();
      var children = find(tree, parent.getId()).getJSONArray("children");
      for (int i = 0; i < children.length(); i++) parent.addView(mount(children.getJSONObject(i)));
      layout((ReactViewGroup) container.getChildAt(0), 0);
      shadowOf(Looper.getMainLooper()).idle();
    }

    private JSONObject find(JSONObject node, int tag) throws Exception {
      if (node.getInt("tag") == tag) return node;
      var children = node.getJSONArray("children");
      for (int i = 0; i < children.length(); i++) {
        JSONObject match = find(children.getJSONObject(i), tag);
        if (match != null) return match;
      }
      return null;
    }

    ReactViewGroup mount(JSONObject node) throws Exception {
      int tag = node.getInt("tag");
      ReactViewManager selected = switch (node.getString("name")) {
        case "RCTView" -> manager;
        case "RnbaseHardwareKeyScope" -> keys;
        case "RnbaseDisabledFocusRegistration" -> disabled;
        default -> throw new AssertionError(node.getString("name"));
      };
      var props = node.getJSONObject("props");
      var update = new JavaOnlyMap();
      for (String name : new String[] {"focusable", "accessible", "buttonActivation", "choiceActivation",
        "menuTrigger", "skipKeyboardTab", "focusDisabledRadio"}) {
        if (props.has(name)) update.putBoolean(name, props.getBoolean(name));
      }
      for (String name : new String[] {"inputTag", "targetTag"}) {
        if (props.has(name)) update.putInt(name, props.getInt(name));
      }
      if (props.has("role")) update.putString("role", props.getString("role"));
      if (props.has("accessibilityRole")) update.putString("accessibilityRole", props.getString("accessibilityRole"));
      if (props.has("accessibilityState")) update.putMap("accessibilityState", accessibilityState(props));
      if (props.has("keyBindings")) {
        var values = new JavaOnlyArray();
        JSONArray names = props.getJSONArray("keyBindings");
        for (int i = 0; i < names.length(); i++) values.pushString(names.getString(i));
        update.putArray("keyBindings", values);
      }
      var view = selected.createView(tag, context, new ReactStylesDiffMap(update), null, responder);
      managers.put(tag, selected);
      if (props.has("testID")) named.put(props.getString("testID"), view);
      JSONArray children = node.getJSONArray("children");
      for (int i = 0; i < children.length(); i++) view.addView(mount(children.getJSONObject(i)));
      return view;
    }

    private static JavaOnlyMap accessibilityState(JSONObject props) throws Exception {
      var fields = props.getJSONObject("accessibilityState");
      var result = new JavaOnlyMap();
      for (var names = fields.keys(); names.hasNext();) {
        String name = names.next();
        Object value = fields.get(name);
        if (value instanceof Boolean flag) result.putBoolean(name, flag);
        else if (value instanceof String string) result.putString(name, string);
        else if (value == JSONObject.NULL) result.putNull(name);
        else throw new AssertionError("Unsupported accessibility state: " + name);
      }
      return result;
    }

    void commitProbeState(JSONObject commit) throws Exception {
      var probe = named.get("probe");
      assertEquals(probe.getId(), commit.getInt("tag"));
      if (commit.has("accessibilityState")) {
        manager.updateProperties(probe, new ReactStylesDiffMap(JavaOnlyMap.of("accessibilityState",
            commit.isNull("accessibilityState") ? null : accessibilityState(commit))));
      }
    }

    JSONObject probeNode() throws Exception {
      var probe = named.get("probe");
      var info = probe.createAccessibilityNodeInfo();
      return new JSONObject().put("tag", probe.getId()).put("identity", System.identityHashCode(probe))
          .put("className", info.getClassName()).put("checkable", info.isCheckable())
          .put("checked", info.isChecked()).put("focused", info.isFocused());
    }

    // Fabric normally supplies these layout frames. Registrations have no hit area.
    private int layout(ReactViewGroup view, int top) {
      int height = 0;
      for (int i = 0; i < view.getChildCount(); i++) {
        height += layout((ReactViewGroup) view.getChildAt(i), height);
      }
      if (managers.get(view.getId()) == manager) {
        height = Math.max(48, height);
      }
      view.layout(0, top, 240, top + height);
      return height;
    }

    void commands(JSONArray commands) throws Exception {
      for (int i = 0; i < commands.length(); i++) {
        var command = commands.getJSONObject(i);
        int tag = command.getInt("tag");
        JSONArray args = command.getJSONArray("args");
        var values = new JavaOnlyArray();
        for (int j = 0; j < args.length(); j++) {
          Object value = args.get(j);
          if (value instanceof Integer number) values.pushInt(number);
          else if (value instanceof String string) values.pushString(string);
          else if (value instanceof Boolean flag) values.pushBoolean(flag);
          else throw new AssertionError("Unsupported native command argument: " + value);
        }
        managers.get(tag).receiveCommand(container.findViewById(tag), command.getString("command"), values);
      }
      shadowOf(Looper.getMainLooper()).idle();
    }

    JSONObject frame(View decor) throws Exception {
      var records = new JSONArray();
      var events = AndroidMenuTabBridgeTest.EventBridge.events;
      for (var event : events) {
        assertEquals(SURFACE, event.getSurfaceId());
        if (event instanceof TouchEvent touch) {
          touch.dispatchModern((RCTModernEventEmitter) Proxy.newProxyInstance(
              RCTModernEventEmitter.class.getClassLoader(), new Class<?>[] {RCTModernEventEmitter.class},
              (proxy, method, args) -> {
                assertEquals("receiveEvent", method.getName());
                var fields = ((ReadableMap) args[5]).toHashMap();
                for (String key : List.of("touches", "changedTouches")) {
                  var contacts = (ReadableArray) fields.get(key);
                  fields.put(key, contacts.toArrayList().stream()
                      .map(contact -> ((ReadableMap) contact).toHashMap()).toList());
                }
                records.put(new JSONObject().put("type", args[2]).put("tag", args[1])
                    .put("payload", new JSONObject(fields)));
                return null;
              }));
          touch.dispose();
          continue;
        }
        var data = event.internal_getEventData$ReactAndroid();
        records.put(new JSONObject().put("type", event.getEventName()).put("tag", event.getViewTag())
            .put("nativeClass", event.getClass().getSimpleName())
            .put("payload", data == null ? new JSONObject() : new JSONObject(data.toHashMap())));
      }
      events.clear();
      View focused = decor.findFocus();
      View probe = named.get("probe");
      boolean disabled = Boolean.TRUE.equals(
          probe.getTag(com.facebook.react.R.id.accessibility_state_disabled));
      return new JSONObject().put("focused", focused == null ? View.NO_ID : focused.getId())
          .put("events", records).put("enabled", probe.isEnabled()).put("clickable", probe.isClickable())
          .put("accessibilityDisabled", disabled && !probe.createAccessibilityNodeInfo().isEnabled());
    }
  }

  private static KeyEvent key(String name, long start, int phase, int repeat) {
    int code = switch (name) {
      case "Tab" -> KeyEvent.KEYCODE_TAB;
      case "Enter" -> KeyEvent.KEYCODE_ENTER;
      case "Escape" -> KeyEvent.KEYCODE_ESCAPE;
      case " " -> KeyEvent.KEYCODE_SPACE;
      default -> throw new AssertionError(name);
    };
    return new KeyEvent(start, SystemClock.uptimeMillis(), phase, code, repeat, 0, 1, 0, 0,
        InputDevice.SOURCE_KEYBOARD);
  }

  private static void dispatch(Object window, InputEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }

  private static JSONObject read(Path file) throws Exception {
    long deadline = System.nanoTime() + java.util.concurrent.TimeUnit.SECONDS.toNanos(150);
    while (!Files.exists(file) && System.nanoTime() < deadline) Thread.sleep(10);
    return new JSONObject(Files.readString(file));
  }

  private static void write(Path file, JSONObject result) throws Exception {
    Path staged = file.resolveSibling(file.getFileName() + ".tmp");
    Files.writeString(staged, result.toString());
    Files.move(staged, file, StandardCopyOption.ATOMIC_MOVE);
  }
}
