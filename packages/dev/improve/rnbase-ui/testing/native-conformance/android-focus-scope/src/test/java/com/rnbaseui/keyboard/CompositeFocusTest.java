package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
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
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.JSKeyDispatcher;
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
    CompositeFocusTest.EventBoundary.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class CompositeFocusTest {
  private static final int SURFACE = 1;
  private static final List<Event<?>> events = new ArrayList<>();
  private static final EventDispatcher dispatcher = (EventDispatcher) Proxy.newProxyInstance(
      EventDispatcher.class.getClassLoader(), new Class<?>[] { EventDispatcher.class },
      (proxy, method, args) -> {
        if (method.getName().equals("dispatchEvent")) events.add((Event<?>) args[0]);
        return null;
      });

  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class EventBoundary {
    @Implementation
    protected static EventDispatcher getEventDispatcher(ReactContext context) {
      return dispatcher;
    }

    @Implementation
    protected static UIManager getUIManagerForReactTag(ReactContext context, int tag) {
      return null;
    }
  }

  @Test public void firstTabDoesNotWrap() throws Exception { replay("tabs-first"); }
  @Test public void lastTabDoesNotWrap() throws Exception { replay("tabs-last"); }
  @Test public void accessibilityDisabledTabTakesFocus() throws Exception { replay("tabs-disabled"); }
  @Test public void nativeDisabledTabIsSkippedBothWays() throws Exception { replay("tabs-skip"); }
  @Test public void tabAndArrowsWorkBeforeUnmappedHome() throws Exception { replay("toggle-home"); }
  @Test public void tabWorksBeforeUnmappedEnd() throws Exception { replay("toggle-end"); }
  @Test public void wrapControl() throws Exception { replay("tabs-wrap-control"); }
  @Test public void enabledRenderControl() throws Exception { replay("tabs-enabled-control"); }

  private static void replay(String id) throws Exception {
    String location = System.getProperty("rnbase.compositeFocusExchange");
    Assume.assumeTrue("Supply the packed Fabric projection", location != null);
    Path exchange = Path.of(location);
    JSONObject tree = new JSONObject(Files.readString(exchange.resolve(id + "-tree.json")));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return true; }
      @Override public boolean enableImperativeFocus() { return true; }
      @Override public boolean enableImperativeEvents() { return true; }
    });
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var context = new ThemedReactContext(new BridgeReactContext(activity), activity, "Composite", SURFACE);
      var manager = new ReactViewManager();
      var disabledFocusManager = new RnbaseDisabledFocusManager();
      var responder = new JSResponderHandler();
      var keys = new JSKeyDispatcher();
      var column = new LinearLayout(activity) {
        @Override public boolean dispatchKeyEvent(KeyEvent key) {
          // Mirror the RN surface capture, using the mounted focus for the event target.
          View source = findFocus();
          keys.setFocusedView(source == null ? View.NO_ID : source.getId());
          keys.handleKeyEvent(key, dispatcher, SURFACE);
          return super.dispatchKeyEvent(key);
        }
      };
      column.setOrientation(LinearLayout.VERTICAL);
      column.setFocusableInTouchMode(true);
      activity.setContentView(column);
      controller.windowFocusChanged(true);
      JSONArray hosts = tree.getJSONArray("hosts");
      for (int index = 0; index < hosts.length(); index++) {
        JSONObject row = hosts.getJSONObject(index);
        var props = JavaOnlyMap.of("role", row.getString("role"));
        for (String name : List.of("accessible", "focusable")) {
          if (row.has(name)) props.putBoolean(name, row.getBoolean(name));
        }
        if (row.has("disabled")) {
          props.putMap("accessibilityState", JavaOnlyMap.of("disabled", row.getBoolean("disabled")));
        }
        column.addView(manager.createView(row.getInt("tag"), context, new ReactStylesDiffMap(props), null, responder), 120, 48);
      }
      int size = View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY);
      column.measure(size, size);
      column.layout(0, 0, 360, 360);
      View decor = activity.getWindow().getDecorView();
      ReflectionHelpers.callInstanceMethod(ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl"),
          "ensureTouchMode", ClassParameter.from(boolean.class, false));
      assertTrue(column.requestFocus());
      events.clear();

      JSONObject result = new JSONObject();
      if (tree.has("setupCommand")) {
        JSONObject command = tree.getJSONObject("setupCommand");
        runCommand(command, column, manager);
        assertEquals(command.getInt("target"), focusedTag(decor));
      } else {
        KeyEvent tab = down("Tab");
        dispatch(decor, tab);
        dispatch(decor, KeyEvent.changeAction(tab, KeyEvent.ACTION_UP));
        assertEquals(hosts.getJSONObject(0).getInt("tag"), focusedTag(decor));
      }
      result.put("setup", takeEvents()).put("start", focusedTag(decor));
      assertEquals("Mounted setup emits one RN focus event", 1, count(result.getJSONArray("setup"), "topFocus"));

      JSONArray returned = new JSONArray();
      JSONArray steps = tree.getJSONArray("steps");
      if (id.equals("tabs-disabled")) {
        JSONObject bridge = steps.getJSONObject(0).getJSONObject("command");
        int disabledTag = bridge.getInt("target");
        ReactViewGroup disabled = column.findViewById(disabledTag);
        assertTrue(disabled.isFocusable());
        assertFalse(disabled.isEnabled());
        manager.receiveCommand(disabled, "focus", new JavaOnlyArray());
        assertEquals("Stock disabled View refuses focus without registration",
            result.getInt("start"), focusedTag(decor));
        assertEquals(0, takeEvents().length());
        result.put("focusWithoutRegistration", focusedTag(decor));
        var props = JavaOnlyMap.of("targetTag", disabledTag);
        column.addView(disabledFocusManager.createView(bridge.getInt("tag"), context,
            new ReactStylesDiffMap(props), null, responder), 0, 0);
        assertTrue(disabled.isEnabled());
        assertFalse(disabled.isClickable());
      }
      for (int index = 0; index < steps.length(); index++) {
        JSONObject step = steps.getJSONObject(index);
        String key = step.getString("key");
        String deliveredKey = step.optString("deliveredKey", key);
        int source = focusedTag(decor);
        assertEquals(step.getInt("from"), source);
        KeyEvent down = down(key);
        dispatch(decor, down);
        JSONArray downEvents = takeEvents();
        assertKey(downEvents, "topKeyDown", deliveredKey, source);
        assertEquals("Ordinary Android search alone leaves focus on the source for " + key,
            source, focusedTag(decor));
        if (step.has("command")) {
          JSONObject command = step.getJSONObject("command");
          runCommand(command, column, command.getString("command").equals("focusTarget")
              ? disabledFocusManager : manager);
        }
        JSONArray focusEvents = takeEvents();
        int destination = step.getInt("to");
        assertEquals("Focused View after " + key, destination, focusedTag(decor));
        assertEquals(source == destination ? 0 : 1, count(focusEvents, "topFocus"));
        assertEquals(source == destination ? 0 : 1, count(focusEvents, "topBlur"));
        dispatch(decor, KeyEvent.changeAction(down, KeyEvent.ACTION_UP));
        JSONArray upEvents = takeEvents();
        assertKey(upEvents, "topKeyUp", deliveredKey, destination);
        assertEquals("Focused View after release", destination, focusedTag(decor));
        returned.put(new JSONObject().put("before", source).put("after", destination)
            .put("down", downEvents).put("focus", focusEvents).put("up", upEvents));
      }
      result.put("steps", returned);
      Files.writeString(exchange.resolve(id + "-events.json"), result.toString());
    }
  }

  private static int count(JSONArray records, String name) throws Exception {
    int total = 0;
    for (int index = 0; index < records.length(); index++) {
      if (records.getJSONObject(index).getString("type").equals(name)) total++;
    }
    return total;
  }

  private static void assertKey(JSONArray records, String type, String key, int tag) throws Exception {
    assertEquals(1, records.length());
    JSONObject event = records.getJSONObject(0);
    assertEquals(type, event.getString("type"));
    assertEquals(tag, event.getInt("tag"));
    assertEquals(tag, event.getJSONObject("payload").getInt("target"));
    assertEquals(key, event.getJSONObject("payload").getString("key"));
  }

  private static JSONArray takeEvents() throws Exception {
    var records = new JSONArray();
    for (Event<?> event : events) {
      assertEquals(SURFACE, event.getSurfaceId());
      records.put(new JSONObject().put("type", event.getEventName()).put("tag", event.getViewTag())
          .put("payload", new JSONObject(event.internal_getEventData$ReactAndroid().toHashMap())));
    }
    events.clear();
    return records;
  }

  private static void runCommand(JSONObject command, LinearLayout column, ReactViewManager manager)
      throws Exception {
    ReactViewGroup target = column.findViewById(command.getInt("tag"));
    assertNotNull(target);
    manager.receiveCommand(target, command.getString("command"), new JavaOnlyArray());
    shadowOf(Looper.getMainLooper()).idle();
  }

  private static int focusedTag(View decor) {
    View focused = decor.findFocus();
    return focused == null ? View.NO_ID : focused.getId();
  }

  private static void dispatch(View decor, KeyEvent key) {
    Object root = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
    ReflectionHelpers.callInstanceMethod(root, "dispatchInputEvent", ClassParameter.from(InputEvent.class, key));
    shadowOf(Looper.getMainLooper()).idle();
  }

  private static KeyEvent down(String key) {
    int code = switch (key) {
      case "Tab" -> KeyEvent.KEYCODE_TAB;
      case "ArrowLeft" -> KeyEvent.KEYCODE_DPAD_LEFT;
      case "ArrowRight" -> KeyEvent.KEYCODE_DPAD_RIGHT;
      case "Home" -> KeyEvent.KEYCODE_MOVE_HOME;
      case "End" -> KeyEvent.KEYCODE_MOVE_END;
      default -> throw new AssertionError("Unexpected key " + key);
    };
    long time = SystemClock.uptimeMillis();
    return new KeyEvent(time, time, KeyEvent.ACTION_DOWN, code, 0, 0, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
  }
}
