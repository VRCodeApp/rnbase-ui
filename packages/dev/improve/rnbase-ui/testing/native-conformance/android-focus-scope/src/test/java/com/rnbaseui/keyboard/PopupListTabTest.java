package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.scroll.ReactScrollView;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.textinput.ReactTextInputManager;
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
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    FilterTriggerKeyTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class PopupListTabTest {
  private RnbaseHardwareKeyScopeManager manager;
  private ReactViewManager views;
  private ThemedReactContext context;
  private final Map<Integer, ReactViewGroup> triggerScopes = new HashMap<>();
  private final Map<String, View> named = new HashMap<>();
  private static JavaOnlyArray array(JSONArray input) throws Exception {
    JavaOnlyArray out = new JavaOnlyArray();
    for (int i = 0; i < input.length(); i++) {
      Object value = input.get(i);
      if (value instanceof JSONObject) out.pushMap(map((JSONObject)value));
      else if (value instanceof Number) out.pushInt(input.getInt(i));
      else out.pushString(input.getString(i));
    }
    return out;
  }
  private static JavaOnlyMap map(JSONObject input) throws Exception {
    JavaOnlyMap out = new JavaOnlyMap();
    for (var keys = input.keys(); keys.hasNext();) {
      String key = keys.next();
      Object value = input.get(key);
      if (value instanceof Number) out.putInt(key, input.getInt(key));
      else if (value instanceof Boolean) out.putBoolean(key, input.getBoolean(key));
      else if (value instanceof JSONArray) out.putArray(key, array(input.getJSONArray(key)));
      else out.putString(key, input.getString(key));
    }
    return out;
  }

  private View mount(JSONObject props, int x, int y, int width, int height) throws Exception {
    String type = props.optString("type");
    JSONObject binding = props.optJSONObject("scope");
    View view;
    if (binding != null) view = manager.createViewInstance(context);
    else if ("TextInput".equals(type)) view = new ReactTextInputManager().createViewInstance(context);
    else if ("Text".equals(type)) view = new TextView(context);
    else if ("RCTScrollView".equals(type)) view = new ReactScrollView(context);
    else view = views.createViewInstance(context);
    if (view instanceof ReactScrollView scroll && props.has("role")) {
      new com.facebook.react.views.scroll.ReactScrollViewManager().setRole(scroll, props.getString("role"));
    }
    if (props.has("id")) named.put(props.getString("id"), view);
    if (props.has("tag")) view.setId(props.getInt("tag"));
    if (view instanceof ReactViewGroup host) {
      if (props.has("role")) views.setRole(host, props.getString("role"));
      if (props.has("accessible")) views.setAccessible(host, props.getBoolean("accessible"));
      if (props.has("focusable")) views.setFocusable(host, props.getBoolean("focusable"));
      if (props.has("expanded")) views.setViewState(host, JavaOnlyMap.of("expanded", props.getBoolean("expanded")));
      if (binding != null) {
        manager.setInputTag(host, binding.optInt("inputTag"));
        manager.setMenuTrigger(host, binding.optBoolean("menuTrigger"));
        if (binding.optBoolean("menuTrigger")) triggerScopes.put(binding.getInt("inputTag"), host);
        if (binding.has("keyBindings")) manager.setKeyBindings(host, array(binding.getJSONArray("keyBindings")));
        if (binding.has("menuBindings")) manager.setMenuBindings(host, array(binding.getJSONArray("menuBindings")));
        if (binding.has("menuTabAnchor")) manager.setMenuTabAnchor(host, map(binding.getJSONObject("menuTabAnchor")));
        if (binding.has("comboboxTabBindings")) manager.setComboboxTabBindings(host, array(binding.getJSONArray("comboboxTabBindings")));
      }
    }
    if ("none".equals(props.optString("display"))) view.setVisibility(View.GONE);
    int w = props.optInt("width", width);
    int h = props.optInt("height", height);
    int cursor = view instanceof TextView ? 24 : 0;
    JSONArray children = props.optJSONArray("children");
    if (view instanceof ViewGroup group && children != null) {
      for (int i = 0; i < children.length(); i++) {
        JSONObject child = children.optJSONObject(i);
        if (child == null) continue;
        boolean absolute = "absolute".equals(child.optString("position"));
        View next = mount(child, child.optInt("left"), child.optInt("top", absolute ? 0 : cursor), w, h);
        group.addView(next, next.getWidth(), next.getHeight());
        if (!absolute) cursor += next.getHeight();
      }
    }
    int actualHeight = props.optInt("height", props.optBoolean("absoluteFill") ? height : cursor);
    view.layout(x, y, x + w, y + actualHeight);
    return view;
  }

  @Test public void menuForward() throws Exception { dispatch("Menu", false); }
  @Test public void menuBackward() throws Exception { dispatch("Menu", true); }
  @Test public void selectForward() throws Exception { dispatch("Select", false); }
  @Test public void selectBackward() throws Exception { dispatch("Select", true); }
  @Test public void comboboxForward() throws Exception { dispatch("Combobox", false); }
  @Test public void comboboxBackward() throws Exception { dispatch("Combobox", true); }

  private void dispatch(String family, boolean backward) throws Exception {
    String directory = System.getProperty("rnbase.listTabExchange");
    Assume.assumeTrue("Supply the open renderer trees", directory != null);
    String name = family + (backward ? "-back" : "-forward") + ".json";
    Path root = Path.of(directory);
    JSONObject open = new JSONObject(Files.readString(root.resolve("open").resolve(name)));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    manager = new RnbaseHardwareKeyScopeManager();
    views = new ReactViewManager();
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      BridgeReactContext react = new BridgeReactContext(activity) {
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      context = new ThemedReactContext(react, activity, "PopupListTab", 1);
      View tree = mount(open.getJSONObject("tree"), 0, 0, 360, 640);
      activity.setContentView(tree, new ViewGroup.LayoutParams(360, 640));
      View decor = activity.getWindow().getDecorView();
      decor.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
      decor.layout(0, 0, 360, 640);
      controller.windowFocusChanged(true);
      View origin = tree.findViewById(open.getInt("focusedTag"));
      if (origin instanceof ReactEditText editor) editor.requestFocusFromJS();
      else assertTrue(name, origin.requestFocusFromTouch());
      assertSame(name, origin, tree.findFocus());
      var events = AndroidMenuTabBridgeTest.EventBridge.events;
      events.clear();
      Object viewRoot = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      long time = SystemClock.uptimeMillis();
      for (int action : new int[] {KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP}) {
        KeyEvent key = new KeyEvent(time, SystemClock.uptimeMillis(), action, KeyEvent.KEYCODE_TAB,
            0, backward ? KeyEvent.META_SHIFT_ON : 0);
        ReflectionHelpers.callInstanceMethod(viewRoot, "dispatchInputEvent", ClassParameter.from(InputEvent.class, key));
        shadowOf(Looper.getMainLooper()).idle();
      }
      JSONArray delivered = new JSONArray();
      for (var event : events) {
        if (event.getEventName().equals(RnbaseHardwareKeyScope.KEY_EVENT))
          delivered.put(new JSONObject().put("scope", event.getViewTag())
              .put("payload", new JSONObject(event.internal_getEventData$ReactAndroid().toHashMap())));
      }
      Files.writeString(root.resolve("key").resolve(name), new JSONObject()
          .put("events", delivered).put("focusedTag", tree.findFocus().getId()).toString());
      View expected = named.get(backward ? ("Combobox".equals(family) ? "before" : "trigger") : "after");
      if ("Combobox".equals(family)) {
        assertEquals(0, delivered.length());
        assertSame(name, expected, tree.findFocus());
      } else {
        assertEquals(name, 1, delivered.length());
        assertSame(name, origin, tree.findFocus());
      }
      Path actions = root.resolve("command").resolve(name);
      if (delivered.length() == 1 && Files.exists(actions)) {
        JSONObject command = new JSONObject(Files.readString(actions));
        ReactViewGroup receiver = triggerScopes.get(command.getInt("anchor"));
        assertNotNull("Command must target a mounted trigger registration", receiver);
        assertEquals(origin.getId(), command.getInt("source"));
        manager.receiveCommand(receiver, "focusMenuTabTarget",
            JavaOnlyArray.of(command.getInt("source"), command.getInt("destination")));
        assertSame(name, expected, tree.findFocus());
        Files.writeString(root.resolve("final").resolve(name), new JSONObject()
            .put("focusedTag", tree.findFocus().getId()).toString());
      }
    }
  }
}
