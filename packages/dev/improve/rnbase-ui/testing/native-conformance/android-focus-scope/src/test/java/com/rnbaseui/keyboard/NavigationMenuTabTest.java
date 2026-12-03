package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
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
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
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
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    NavigationMenuTabTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class NavigationMenuTabTest {
  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class EventBridge {
    private static final List<Event<?>> events = new ArrayList<>();

    @Implementation
    protected static EventDispatcher getEventDispatcher(ReactContext context) {
      return (EventDispatcher) Proxy.newProxyInstance(EventDispatcher.class.getClassLoader(),
          new Class<?>[] {EventDispatcher.class}, (proxy, method, args) -> {
            if (method.getName().equals("dispatchEvent")) events.add((Event<?>) args[0]);
            return null;
          });
    }
  }

  @Test public void barePopupWithNoTabDestination() throws Exception {
    check("bare", List.of("trigger"), List.of("trigger"));
  }

  @Test public void barePopupWithOutsideControls() throws Exception {
    check("outside", List.of("after", "before", "trigger"), List.of("before", "after"));
  }

  @Test public void inlineLinksWithoutViewport() throws Exception {
    check("inline", List.of("link-1", "link-2", "after"), List.of("before", "after", "link-2", "link-1", "trigger"));
  }

  @Test public void linksInPortaledViewport() throws Exception {
    check("viewport", List.of("after", "link-1", "link-2"), List.of("before", "link-2", "link-1", "after", "trigger"));
  }

  private static void check(String name, List<String> forward, List<String> backward) throws Exception {
    String directory = System.getProperty("rnbase.navigationTabExchange");
    Assume.assumeTrue("Run the packed renderer to supply the host tree", directory != null);
    Path exchange = Path.of(directory);
    JSONObject tree = new JSONObject(Files.readString(exchange.resolve("open/" + name + ".json")));
    JSONArray forwardTrace = dispatch(tree, forward, false);
    JSONArray backwardTrace = dispatch(tree, backward, true);
    Files.writeString(exchange.resolve("key/" + name + ".json"), new JSONObject()
        .put("forward", forwardTrace).put("backward", backwardTrace).toString());
  }

  private static JSONArray dispatch(JSONObject tree, List<String> expected, boolean shift) throws Exception {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    try (ActivityController<Activity> controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      ThemedReactContext context = new ThemedReactContext(new BridgeReactContext(activity), activity, "NavigationMenuTab", 1);
      ReactViewManager views = new ReactViewManager() {
        @Override public ReactViewGroup createViewInstance(ThemedReactContext reactContext) {
          ReactViewGroup view = super.createViewInstance(reactContext);
          addEventEmitters(reactContext, view);
          return view;
        }
      };
      RnbaseHardwareKeyScope scope = (RnbaseHardwareKeyScope) new RnbaseHardwareKeyScopeManager().createViewInstance(context);
      Map<Integer, String> names = new HashMap<>();
      Map<String, View> hosts = new HashMap<>();
      int width = tree.getInt("width");
      int height = tree.getInt("height");
      activity.setContentView(scope, new ViewGroup.LayoutParams(width, height));
      View decor = activity.getWindow().getDecorView();
      decor.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
      decor.layout(0, 0, width, height);
      project(scope, tree, 0, 0, width, height, views, context, names, hosts);
      controller.windowFocusChanged(true);
      View trigger = hosts.get("trigger");
      assertTrue(trigger.isClickable());
      assertTrue(trigger.requestFocusFromTouch());
      assertTrue(trigger.hasWindowFocus());
      assertSame(trigger, scope.findFocus());
      assertEquals(true, trigger.getTag(com.facebook.react.R.id.accessibility_state_expanded));
      if (!hosts.containsKey("before")) {
        assertEquals(List.of(trigger), scope.getFocusables(View.FOCUS_FORWARD));
      }
      Object viewRoot = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      JSONArray trace = new JSONArray();
      for (String destination : expected) {
        long downTime = SystemClock.uptimeMillis();
        View origin = scope.findFocus();
        EventBridge.events.clear();
        sendTab(viewRoot, downTime, KeyEvent.ACTION_DOWN, shift);
        View focused = scope.findFocus();
        assertEquals(destination, names.get(focused.getId()));
        sendTab(viewRoot, downTime, KeyEvent.ACTION_UP, shift);
        assertSame(focused, scope.findFocus());
        assertEquals(true, trigger.getTag(com.facebook.react.R.id.accessibility_state_expanded));
        JSONArray payloads = new JSONArray();
        for (Event<?> event : EventBridge.events) {
          var data = event.internal_getEventData$ReactAndroid();
          assertFalse(data.hasKey("relatedTarget"));
          assertEquals(event.getViewTag(), data.getInt("target"));
          payloads.put(new JSONObject().put("type", event.getEventName())
              .put("id", names.get(data.getInt("target"))));
        }
        assertEquals(origin == focused ? List.of() : List.of("topBlur", "topFocus"),
            EventBridge.events.stream().map(Event::getEventName).toList());
        trace.put(new JSONObject().put("focused", names.get(focused.getId())).put("events", payloads));
      }
      return trace;
    }
  }

  private static void sendTab(Object viewRoot, long downTime, int action, boolean shift) {
    KeyEvent event = new KeyEvent(downTime, SystemClock.uptimeMillis(), action, KeyEvent.KEYCODE_TAB, 0,
        shift ? KeyEvent.META_SHIFT_ON : 0);
    ReflectionHelpers.callInstanceMethod(viewRoot, "dispatchInputEvent",
        ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }

  // Project the renderer's column layout and absolute portal onto stock Android hosts.
  // Layout, accessibility and props come from the renderer. No next-focus IDs are assigned.
  private static int project(View node, JSONObject props, int x, int y, int width, int height,
      ReactViewManager views, ThemedReactContext context, Map<Integer, String> names,
      Map<String, View> hosts) throws Exception {
    String name = props.optString("id", "");
    if (!name.isEmpty()) {
      node.setId(View.generateViewId());
      names.put(node.getId(), name);
      hosts.put(name, node);
    }
    if (node instanceof ReactViewGroup host) {
      if (props.has("role")) views.setRole(host, props.getString("role"));
      if (props.has("accessible")) views.setAccessible(host, props.getBoolean("accessible"));
      if (props.has("focusable")) views.setFocusable(host, props.getBoolean("focusable"));
      if (props.has("expanded")) views.setViewState(host, JavaOnlyMap.of("expanded", props.getBoolean("expanded")));
    }
    if ("none".equals(props.optString("display"))) node.setVisibility(View.GONE);
    int nodeWidth = props.optInt("width", width);
    int nodeHeight = props.optInt("height", height);
    int bottom = props.optBoolean("text") ? 18 : 0;
    JSONArray children = props.getJSONArray("children");
    for (int index = 0; index < children.length(); index++) {
      JSONObject child = children.getJSONObject(index);
      View view = child.optBoolean("text") ? new TextView(context) : views.createViewInstance(context);
      ((ViewGroup) node).addView(view);
      boolean absolute = "absolute".equals(child.optString("position"));
      int childHeight = project(view, child, child.optInt("left"), child.optInt("top", absolute ? 0 : bottom),
          nodeWidth, nodeHeight, views, context, names, hosts);
      if (!absolute) bottom += childHeight;
    }
    int result = props.optInt("height", props.optBoolean("fill") ? height : bottom);
    node.layout(x, y, x + nodeWidth, y + result);
    return result;
  }
}
