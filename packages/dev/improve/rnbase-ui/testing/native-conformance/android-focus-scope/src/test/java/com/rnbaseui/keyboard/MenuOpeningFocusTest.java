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
import android.widget.FrameLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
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
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    MenuOpeningFocusTest.Events.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class MenuOpeningFocusTest {
  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class Events {
    @Implementation protected static EventDispatcher getEventDispatcher(ReactContext context) {
      return getEventDispatcherForReactTag(context, 0);
    }

    @Implementation protected static EventDispatcher getEventDispatcherForReactTag(ReactContext context, int tag) {
      return AndroidMenuTabBridgeTest.EventBridge.getEventDispatcherForReactTag(context, tag);
    }
  }

  private ReactViewManager views;
  private RnbaseHardwareKeyScopeManager scopes;
  private final JSResponderHandler responder = new JSResponderHandler();

  @Test public void containedEnter() throws Exception { replay("contained-Enter"); }
  @Test public void containedDown() throws Exception { replay("contained-ArrowDown"); }
  @Test public void containedUp() throws Exception { replay("contained-ArrowUp"); }
  @Test public void detachedEnter() throws Exception { replay("detached-Enter"); }
  @Test public void detachedDown() throws Exception { replay("detached-ArrowDown"); }
  @Test public void detachedUp() throws Exception { replay("detached-ArrowUp"); }
  @Test public void containedItemEnter() throws Exception { replay("contained-item-Enter"); }
  @Test public void detachedItemEnter() throws Exception { replay("detached-item-Enter"); }

  private void replay(String id) throws Exception {
    String location = System.getProperty("rnbase.menuOpeningExchange");
    Assume.assumeNotNull(location);
    Path exchange = Path.of(location);
    JSONObject plan = new JSONObject(Files.readString(exchange.resolve(id + "-plan.json")));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableImperativeFocus() { return true; }
      @Override public boolean enableImperativeEvents() { return true; }
    });
    views = new ReactViewManager();
    scopes = new RnbaseHardwareKeyScopeManager();
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var app = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(app, activity, "MenuOpening", 1);
      ReactViewGroup root = create(context, plan.getJSONObject("before"));
      commit(context, root, plan.getJSONObject("before"));
      var windowContent = new FrameLayout(activity);
      windowContent.setFocusableInTouchMode(true);
      windowContent.addView(root);
      activity.setContentView(windowContent);
      controller.windowFocusChanged(true);
      layout(root, 0);
      var decor = activity.getWindow().getDecorView();
      var window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      assertTrue(windowContent.requestFocus());
      takeEvents();
      var start = plan.getJSONObject("startCommand");
      int trigger = start.getJSONArray("args").getInt(0);
      runCommand(root, start);
      assertEquals(trigger, focused(decor));
      JSONArray setup = takeEvents();
      assertEvent(setup.getJSONObject(setup.length() - 1), "topFocus", trigger);
      int keyCode = switch (plan.getString("key")) {
        case "Enter" -> KeyEvent.KEYCODE_ENTER;
        case "ArrowDown" -> KeyEvent.KEYCODE_DPAD_DOWN;
        case "ArrowUp" -> KeyEvent.KEYCODE_DPAD_UP;
        default -> throw new AssertionError(plan);
      };
      boolean enter = keyCode == KeyEvent.KEYCODE_ENTER;
      KeyEvent key = down(keyCode);
      JSONArray down = dispatch(window, key);
      assertEquals("Focus before applying the React update", trigger, focused(decor));
      JSONArray up = null;
      if (enter) {
        assertEquals("No click while Enter is held", 0, down.length());
        up = dispatch(window, KeyEvent.changeAction(key, KeyEvent.ACTION_UP));
        assertEquals(1, up.length());
        assertEvent(up.getJSONObject(0), "topClick", trigger);
      } else {
        assertEquals(1, down.length());
        var event = down.getJSONObject(0);
        assertEvent(event, "topHardwareKey", start.getInt("tag"));
        var payload = event.getJSONObject("payload");
        assertEquals(plan.getString("key"), payload.getString("key"));
        assertEquals(trigger, payload.getInt("focusedTag"));
      }
      commit(context, root, plan.getJSONObject("after"));
      layout(root, 0);
      shadowOf(Looper.getMainLooper()).idle();
      int withoutCommand = focused(decor);
      assertEquals("Opening the native popup without the component's command", trigger, withoutCommand);
      assertEquals("Mounting the popup alone emits no focus event", 0, takeEvents().length());
      var commands = plan.getJSONArray("focus");
      for (int i = 0; i < commands.length(); i++) runCommand(root, commands.getJSONObject(i));
      int target = plan.getInt("target");
      assertEquals(target, focused(decor));
      JSONArray focus = takeEvents();
      assertEvent(focus.getJSONObject(focus.length() - 1), "topFocus", target);
      if (!enter) up = dispatch(window, KeyEvent.changeAction(key, KeyEvent.ACTION_UP));
      assertEquals("Focus after release", target, focused(decor));
      var focusables = new ArrayList<View>();
      decor.addFocusables(focusables, View.FOCUS_FORWARD, View.FOCUSABLES_ALL);
      var keyboardFocusables = new JSONArray();
      JSONArray rows = plan.getJSONArray("rows");
      for (int i = 0; i < rows.length(); i++) {
        int tag = rows.getInt(i);
        if (focusables.contains(root.findViewById(tag))) keyboardFocusables.put(tag);
      }
      assertTrue("Highlighted row is a native focus destination",
          focusables.contains(root.findViewById(target)));
      var receipt = new JSONObject().put("setup", setup).put("down", down).put("up", up)
          .put("focus", focus).put("initialFocus", trigger).put("heldFocus", trigger)
          .put("withoutFocusCommand", withoutCommand).put("focused", focused(decor))
          .put("scope", start.getInt("tag")).put("rows", rows)
          .put("keyboardFocusables", keyboardFocusables);
      if (id.endsWith("-item-Enter")) {
        KeyEvent activate = down(KeyEvent.KEYCODE_ENTER);
        var itemDown = dispatch(window, activate);
        assertEquals(0, itemDown.length());
        assertEquals(target, focused(decor));
        var itemUp = dispatch(window, KeyEvent.changeAction(activate, KeyEvent.ACTION_UP));
        assertEquals(1, itemUp.length());
        assertEvent(itemUp.getJSONObject(0), "topClick", target);
        receipt.put("itemDown", itemDown).put("itemUp", itemUp);
      }
      Files.writeString(exchange.resolve(id + "-opening.json"), receipt.toString());
    }
  }

  private ReactViewGroup create(ThemedReactContext context, JSONObject node) throws Exception {
    var manager = node.getString("name").equals("RnbaseHardwareKeyScope") ? scopes : views;
    return manager.createView(node.getInt("tag"), context, projectedProps(node), null, responder);
  }

  private ReactStylesDiffMap projectedProps(JSONObject node) throws Exception {
    JSONObject projected = node.getJSONObject("props");
    var props = new JavaOnlyMap();
    for (String name : List.of("accessible", "focusable", "menuTrigger")) {
      if (projected.has(name)) props.putBoolean(name, projected.getBoolean(name));
    }
    for (String name : List.of("testID", "role", "importantForAccessibility")) {
      if (projected.has(name)) props.putString(name, projected.getString(name));
    }
    if (projected.has("accessibilityState")) {
      JSONObject state = projected.getJSONObject("accessibilityState");
      var value = new JavaOnlyMap();
      for (String name : List.of("disabled", "expanded")) {
        if (state.has(name)) value.putBoolean(name, state.getBoolean(name));
      }
      props.putMap("accessibilityState", value);
    }
    if (projected.has("inputTag")) props.putInt("inputTag", projected.getInt("inputTag"));
    if (projected.has("menuTabAnchor")) {
      var anchor = projected.getJSONObject("menuTabAnchor");
      props.putMap("menuTabAnchor", JavaOnlyMap.of("tag", anchor.getInt("tag"),
          "backwardOnly", anchor.getBoolean("backwardOnly")));
    }
    if (projected.has("keyBindings")) props.putArray("keyBindings", keys(projected.getJSONArray("keyBindings")));
    if (projected.has("menuBindings")) {
      var bindings = new JavaOnlyArray();
      JSONArray specs = projected.getJSONArray("menuBindings");
      for (int i = 0; i < specs.length(); i++) {
        JSONObject spec = specs.getJSONObject(i);
        bindings.pushMap(JavaOnlyMap.of("tag", spec.getInt("tag"), "keys", keys(spec.getJSONArray("keys"))));
      }
      props.putArray("menuBindings", bindings);
    }
    return new ReactStylesDiffMap(props);
  }

  private static JavaOnlyArray keys(JSONArray raw) throws Exception {
    var keys = new JavaOnlyArray();
    for (int i = 0; i < raw.length(); i++) keys.pushString(raw.getString(i));
    return keys;
  }

  private void commit(ThemedReactContext context, ReactViewGroup parent, JSONObject node) throws Exception {
    JSONArray children = node.getJSONArray("children");
    for (int i = 0; i < children.length(); i++) {
      JSONObject child = children.getJSONObject(i);
      // Keep the existing trigger and its registered key listener attached during the update.
      ReactViewGroup view = parent.findViewById(child.getInt("tag"));
      if (view == null) {
        view = create(context, child);
        parent.addView(view, i);
      } else if (child.getJSONObject("props").optString("testID").equals("trigger")) {
        // Its accessibility state expands on the same host after the key.
        views.updateProperties(view, projectedProps(child));
      }
      commit(context, view, child);
    }
  }

  private int layout(ReactViewGroup node, int top) {
    if (node instanceof RnbaseHardwareKeyScope && node.getChildCount() == 0) {
      node.layout(0, top, 0, top);
      return 0;
    }
    int height = 0;
    for (int i = 0; i < node.getChildCount(); i++) height += layout((ReactViewGroup) node.getChildAt(i), height);
    height = Math.max(48, height);
    node.layout(0, top, 240, top + height);
    return height;
  }

  private void runCommand(View root, JSONObject command) throws Exception {
    var args = new JavaOnlyArray();
    JSONArray raw = command.getJSONArray("args");
    for (int i = 0; i < raw.length(); i++) args.pushInt(raw.getInt(i));
    ReactViewGroup view = root.findViewById(command.getInt("tag"));
    if (view instanceof RnbaseHardwareKeyScope) scopes.receiveCommand(view, command.getString("name"), args);
    else views.receiveCommand(view, command.getString("name"), args);
    shadowOf(Looper.getMainLooper()).idle();
  }

  private static KeyEvent down(int code) {
    long time = SystemClock.uptimeMillis();
    return new KeyEvent(time, time, KeyEvent.ACTION_DOWN, code, 0, 0, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
  }

  private static JSONArray dispatch(Object window, KeyEvent key) throws Exception {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, key));
    shadowOf(Looper.getMainLooper()).idle();
    return takeEvents();
  }

  private static int focused(View decor) { return decor.findFocus().getId(); }

  private static JSONArray takeEvents() throws Exception {
    var records = new JSONArray();
    var events = AndroidMenuTabBridgeTest.EventBridge.events;
    for (var event : events) {
      var data = event.internal_getEventData$ReactAndroid();
      records.put(new JSONObject().put("type", event.getEventName()).put("tag", event.getViewTag())
          .put("payload", data == null ? new JSONObject() : new JSONObject(data.toHashMap())));
    }
    events.clear();
    return records;
  }

  private static void assertEvent(JSONObject event, String type, int tag) throws Exception {
    assertEquals(type, event.getString("type"));
    assertEquals(tag, event.getInt("tag"));
  }
}
