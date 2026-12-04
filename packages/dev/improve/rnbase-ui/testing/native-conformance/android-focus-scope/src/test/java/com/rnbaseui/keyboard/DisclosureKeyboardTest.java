package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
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
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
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
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    DisclosureKeyboardTest.ClickBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class DisclosureKeyboardTest {
  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class ClickBridge {
    @Implementation protected static EventDispatcher getEventDispatcher(ReactContext context) {
      return AndroidMenuTabBridgeTest.EventBridge.getEventDispatcherForReactTag(context, 0);
    }
  }

  private ReactViewManager manager;
  private final Map<String, View> named = new HashMap<>();

  private ReactViewGroup mount(ThemedReactContext context, JSONObject node) throws Exception {
    var view = manager.createViewInstance(context);
    view.setId(node.getInt("tag"));
    var props = node.getJSONObject("props");
    var update = new JavaOnlyMap();
    for (String prop : new String[] {"accessible", "focusable"}) {
      if (props.has(prop)) update.putBoolean(prop, props.getBoolean(prop));
    }
    if (props.has("importantForAccessibility"))
      update.putString("importantForAccessibility", props.getString("importantForAccessibility"));
    if (props.has("role")) update.putString("role", props.getString("role"));
    if (props.has("accessibilityState")) {
      var state = props.getJSONObject("accessibilityState");
      var value = new JavaOnlyMap();
      for (String prop : new String[] {"disabled", "expanded"}) {
        if (state.has(prop)) value.putBoolean(prop, state.getBoolean(prop));
      }
      update.putMap("accessibilityState", value);
    }
    manager.updateProperties(view, new ReactStylesDiffMap(update));
    if (props.has("testID")) named.put(props.getString("testID"), view);
    var children = node.getJSONArray("children");
    for (int i = 0; i < children.length(); i++) view.addView(mount(context, children.getJSONObject(i)));
    return view;
  }

  // Yoga normally supplies these frames. Keep the recorded siblings in order.
  private static int layout(ReactViewGroup view, int top) {
    int height = 0;
    for (int i = 0; i < view.getChildCount(); i++)
      height += layout((ReactViewGroup) view.getChildAt(i), height);
    height = Math.max(48, height);
    view.layout(0, top, 240, top + height);
    return height;
  }

  private static JSONArray dispatch(Object root, KeyEvent key) throws Exception {
    var events = AndroidMenuTabBridgeTest.EventBridge.events;
    events.clear();
    ReflectionHelpers.callInstanceMethod(root, "dispatchInputEvent", ClassParameter.from(InputEvent.class, key));
    shadowOf(Looper.getMainLooper()).idle();
    var result = new JSONArray();
    for (var event : events) {
      result.put(new JSONObject().put("type", event.getEventName()).put("target", event.getViewTag())
          .put("payload", new JSONObject(event.internal_getEventData$ReactAndroid().toHashMap())));
    }
    return result;
  }

  private static KeyEvent down(int code) {
    long time = SystemClock.uptimeMillis();
    return new KeyEvent(time, time, KeyEvent.ACTION_DOWN, code, 0, 0, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
  }

  @Test public void accordion() throws Exception { replay("accordion"); }
  @Test public void accordionView() throws Exception { replay("accordion-view"); }
  @Test public void collapsible() throws Exception { replay("collapsible"); }
  @Test public void disabled() throws Exception { replay("disabled"); }

  private void replay(String route) throws Exception {
    String directory = System.getProperty("rnbase.disclosureExchange");
    Assume.assumeNotNull(directory);
    Path path = Path.of(directory);
    var tree = new JSONObject(Files.readString(path.resolve(route + "-tree.json")));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    manager = new ReactViewManager();
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var app = new BridgeReactContext(activity) {
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(app, activity, "Disclosure", 1);
      var root = mount(context, tree);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      layout(root, 0);
      if (named.containsKey("header")) {
        var header = named.get("header");
        assertEquals(View.IMPORTANT_FOR_ACCESSIBILITY_YES, header.getImportantForAccessibility());
        assertTrue("Android accessibility heading", header.createAccessibilityNodeInfo().isHeading());
      }
      var decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      assertTrue(named.get("before").requestFocusFromTouch());
      var tab = down(KeyEvent.KEYCODE_TAB);
      dispatch(window, tab);
      dispatch(window, KeyEvent.changeAction(tab, KeyEvent.ACTION_UP));
      var target = named.get(route.equals("disabled") ? "after" : "trigger");
      assertSame("Tab destination", target, decor.findFocus());
      var trials = new JSONArray();
      for (int code : new int[] {KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_ENTER,
          KeyEvent.KEYCODE_SPACE, KeyEvent.KEYCODE_SPACE}) {
        var press = down(code);
        var held = dispatch(window, press);
        var released = dispatch(window, KeyEvent.changeAction(press, KeyEvent.ACTION_UP));
        assertSame(target, decor.findFocus());
        assertEquals("While held", 0, held.length());
        assertEquals("On release", 1, released.length());
        var click = released.getJSONObject(0);
        assertEquals("topClick", click.getString("type"));
        assertEquals(target.getId(), click.getInt("target"));
        trials.put(new JSONObject().put("key", code == KeyEvent.KEYCODE_ENTER ? "Enter" : "Space")
            .put("focus", target.getId()).put("down", held).put("up", released));
      }
      Files.writeString(path.resolve(route + "-events.json"), trials.toString());
    }
  }
}
