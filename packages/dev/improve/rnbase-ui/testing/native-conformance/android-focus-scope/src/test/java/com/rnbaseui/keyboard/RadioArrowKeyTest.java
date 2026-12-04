package com.rnbaseui.keyboard;

import static com.rnbaseui.keyboard.AndroidMenuTabBridgeTest.EventBridge.events;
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
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.JSKeyDispatcher;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewManager;
import java.nio.file.Files;
import java.nio.file.Path;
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
    AndroidMenuTabBridgeTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class RadioArrowKeyTest {
  @Test public void clickThenArrow() throws Exception { replay("click"); }
  @Test public void shiftedLtrArrows() throws Exception { replay("ltr"); }
  @Test public void shiftedRtlArrows() throws Exception { replay("rtl"); }

  @Test public void genericArrows() throws Exception { replay("generic"); }

  private static void dispatch(View decor, KeyEvent key) {
    Object root = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
    ReflectionHelpers.callInstanceMethod(root, "dispatchInputEvent", ClassParameter.from(InputEvent.class, key));
    shadowOf(Looper.getMainLooper()).idle();
  }

  private static KeyEvent down(int code, int modifiers) {
    long time = SystemClock.uptimeMillis();
    return new KeyEvent(time, time, KeyEvent.ACTION_DOWN, code, 0, modifiers, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
  }

  private static void replay(String route) throws Exception {
    String path = System.getProperty("rnbase.radioArrowExchange");
    Assume.assumeTrue("Supply the packed Fabric radio tree", path != null);
    Path directory = Path.of(path);
    JSONObject tree = new JSONObject(Files.readString(directory.resolve(route + "-tree.json")));
    JSONArray radios = tree.getJSONArray("initial");
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    boolean generic = route.equals("generic");
    if (generic) ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return true; }
    });
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var context = new ThemedReactContext(new BridgeReactContext(activity) {
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      }, activity, "RadioArrows", 1);
      var root = new LinearLayout(activity);
      root.setOrientation(LinearLayout.VERTICAL);
      var before = new View(context);
      before.setFocusableInTouchMode(true);
      root.addView(before, 100, 40);
      var views = new ReactViewManager();
      var manager = new RnbaseHardwareKeyScopeManager();
      for (int i = 0; i < radios.length(); i++) {
        JSONObject row = radios.getJSONObject(i);
        var radio = views.createViewInstance(context);
        radio.setId(row.getInt("tag"));
        views.updateProperties(radio, new ReactStylesDiffMap(JavaOnlyMap.of(
            "accessible", row.getBoolean("accessible"), "focusable", row.getBoolean("focusable"),
            "role", row.getString("role"), "accessibilityState", JavaOnlyMap.of("checked", row.getBoolean("checked")))));
        root.addView(radio, 100, 40);
        var scope = manager.createViewInstance(context);
        scope.setId(row.getInt("scope"));
        var bindings = new JavaOnlyArray();
        for (int j = 0; j < row.getJSONArray("keys").length(); j++) bindings.pushString(row.getJSONArray("keys").getString(j));
        manager.updateProperties(scope, new ReactStylesDiffMap(JavaOnlyMap.of(
            "inputTag", radio.getId(), "menuTrigger", true, "keyBindings", bindings)));
        root.addView(scope, 0, 0);
      }
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      int width = View.MeasureSpec.makeMeasureSpec(320, View.MeasureSpec.EXACTLY);
      root.measure(width, width);
      root.layout(0, 0, 320, 320);
      View decor = activity.getWindow().getDecorView();
      View first = root.findViewById(radios.getJSONObject(0).getInt("tag"));
      if (route.equals("click")) {
        assertTrue(first.requestFocusFromTouch());
      } else {
        assertTrue(before.requestFocusFromTouch());
        KeyEvent tab = down(KeyEvent.KEYCODE_TAB, 0);
        dispatch(decor, tab);
        dispatch(decor, KeyEvent.changeAction(tab, KeyEvent.ACTION_UP));
      }
      assertSame(first, decor.findFocus());
      // A registration only opts in to Shift. Other modifiers and unbound keys remain available.
      for (int modifiers : new int[] {KeyEvent.META_ALT_ON, KeyEvent.META_CTRL_ON,
          KeyEvent.META_SHIFT_ON | KeyEvent.META_CTRL_ON, KeyEvent.META_META_ON}) {
        events.clear();
        first.dispatchKeyEvent(down(KeyEvent.KEYCODE_DPAD_DOWN, modifiers));
        assertTrue(events.isEmpty());
      }
      var stock = new JSKeyDispatcher();
      JSONArray returned = new JSONArray();
      JSONArray steps = tree.getJSONArray("steps");
      for (int i = 0; i < steps.length(); i++) {
        JSONObject step = steps.getJSONObject(i);
        JSONObject from = radios.getJSONObject(i);
        JSONObject to = radios.getJSONObject(i + 1);
        String name = step.getString("key");
        int code = KeyEvent.keyCodeFromString("KEYCODE_DPAD_" + name.substring("Arrow".length()).toUpperCase(java.util.Locale.ROOT));
        boolean shift = step.getBoolean("shiftKey");
        KeyEvent key = down(code, shift ? KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON : 0);
        events.clear();
        if (generic) {
          stock.setFocusedView(decor.findFocus().getId());
          stock.handleKeyEvent(key, UIManagerHelper.getEventDispatcherForReactTag(context, from.getInt("tag")), 1);
        }
        dispatch(decor, key);
        assertEquals("one scoped " + name + " down", 1, events.size());
        var event = events.get(0);
        assertEquals(generic ? "topKeyDown" : "topHardwareKey", event.getEventName());
        assertEquals(from.getInt(generic ? "tag" : "scope"), event.getViewTag());
        var data = event.internal_getEventData$ReactAndroid();
        assertEquals(name, data.getString("key"));
        assertEquals(from.getInt("tag"), data.getInt(generic ? "target" : "focusedTag"));
        assertEquals(shift, data.getBoolean("shiftKey"));
        assertEquals(from.getInt("tag"), decor.findFocus().getId());
        JSONArray commands = step.getJSONArray("commands");
        assertEquals(1, commands.length());
        JSONObject command = commands.getJSONObject(0);
        int target = command.getJSONArray("args").getInt(0);
        assertEquals(to.getInt("tag"), target);
        manager.receiveCommand(root.findViewById(command.getInt("scope")), command.getString("name"), JavaOnlyArray.of(target));
        assertSame(root.findViewById(target), decor.findFocus());
        KeyEvent up = KeyEvent.changeAction(key, KeyEvent.ACTION_UP);
        if (generic) {
          stock.setFocusedView(decor.findFocus().getId());
          stock.handleKeyEvent(up, UIManagerHelper.getEventDispatcherForReactTag(context, target), 1);
        }
        dispatch(decor, up);
        assertSame(root.findViewById(target), decor.findFocus());
        assertEquals(generic ? 2 : 1, events.size());
        var result = new JSONObject().put("eventTag", event.getViewTag())
            .put("payload", new JSONObject(data.toHashMap())).put("focusedAfter", decor.findFocus().getId());
        if (generic) {
          assertEquals("topKeyUp", events.get(1).getEventName());
          assertEquals(target, events.get(1).getViewTag());
          result.put("up", new JSONObject(events.get(1).internal_getEventData$ReactAndroid().toHashMap()));
        }
        returned.put(result);
      }
      Files.writeString(directory.resolve(route + "-events.json"), returned.toString());
    }
  }
}
