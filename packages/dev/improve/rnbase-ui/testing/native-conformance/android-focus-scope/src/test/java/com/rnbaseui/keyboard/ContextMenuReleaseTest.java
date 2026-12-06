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
import android.view.KeyCharacterMap;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcherProvider;
import java.lang.reflect.Method;
import java.nio.file.Path;
import java.time.Duration;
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
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp-mdpi", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class,
})
public class ContextMenuReleaseTest {
  @Test public void dispatchesSecondaryMouseThroughTheActivityWindow() throws Exception {
    exchange("rnbase.contextMenuReleaseExchange", true, false);
  }

  @Test public void dispatchesOrdinaryMenuActivationThroughTheActivityWindow() throws Exception {
    exchange("rnbase.ordinaryMenuReleaseExchange", Boolean.getBoolean("rnbase.ordinaryMenuPointerEvents"), true);
  }

  @Test public void dispatchesPrivateReferenceDismissThroughTheActivityWindow() throws Exception {
    exchange("rnbase.privateReferenceDismissExchange",
        Boolean.getBoolean("rnbase.privateReferenceDismissPointerEvents"), true);
  }

  @Test public void dispatchesSliderButtonsThroughTheActivityWindow() throws Exception {
    exchange("rnbase.sliderButtonsExchange", Boolean.getBoolean("rnbase.sliderPointerEvents"), true);
  }

  @Test public void dispatchesToastSwipeThroughTheActivityWindow() throws Exception {
    exchange("rnbase.toastSwipeExchange", Boolean.getBoolean("rnbase.toastSwipePointerEvents"), true);
  }

  @Test public void dispatchesNumberFieldIncrementThroughTheActivityWindow() throws Exception {
    exchange("rnbase.numberFieldIncrementExchange",
        Boolean.getBoolean("rnbase.numberFieldIncrementPointerEvents"), true);
  }

  private static void exchange(String property, boolean pointers, boolean observeMouse) throws Exception {
    String path = System.getProperty(property);
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    Path directory = Path.of(path);
    ToolbarFocusTest.write(directory.resolve("android-ready.json"), new JSONObject());
    JSONArray ids = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 180).getJSONArray("ids");
    boolean previous = ReactFeatureFlags.dispatchPointerEvents;
    ReactFeatureFlags.dispatchPointerEvents = pointers;
    try {
      for (int i = 0; i < ids.length(); i++) {
        replay(directory, ids.getString(i), observeMouse,
            property.equals("rnbase.numberFieldIncrementExchange")
                || property.equals("rnbase.privateReferenceDismissExchange"));
      }
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = previous;
    }
  }

  static ReleaseContext hitTestContext(Activity activity) {
    return new ReleaseContext(activity) {
      // The projection owns tag lookup. Android and RN perform the actual release hit test.
      @Override public UIManager getFabricUIManager() {
        return (UIManager) java.lang.reflect.Proxy.newProxyInstance(UIManager.class.getClassLoader(),
            new Class<?>[]{UIManager.class}, (proxy, method, args) -> {
              if (method.getName().equals("resolveView")) return activity.findViewById((int) args[0]);
              if (method.getReturnType() == boolean.class) return false;
              return null;
            });
      }
    };
  }

  static class ReleaseContext extends BridgeReactContext implements EventDispatcherProvider {
    ReleaseContext(Activity activity) { super(activity); }
    @Override public boolean hasActiveReactInstance() { return true; }
    @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
    @Override public EventDispatcher getEventDispatcher() {
      return ToolbarFocusTest.EventBoundary.getEventDispatcher(this);
    }
  }

  private static void replay(Path directory, String id, boolean observeMouse, boolean classifyPrimaryPress)
      throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Activity activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var react = new ReleaseContext(activity);
      var context = new ThemedReactContext(react, activity, "ContextMenu Release", 1);
      var root = PopupFinalFocusTest.inputRoot(context, false, ReactFeatureFlags.dispatchPointerEvents);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      Object window = ReflectionHelpers.callInstanceMethod(activity.getWindow().getDecorView(), "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var mouse = observeMouse ? new RnbaseMouseModifiers(react) : null;
      if (mouse != null) mouse.initialize();
      try {
        replayPackets(directory, id, context, root, window, mouse, id.startsWith("slider-"), classifyPrimaryPress);
      } finally {
        if (mouse != null) mouse.invalidate();
      }
    }
  }

  private static void replayPackets(
      Path directory, String id, ThemedReactContext context,
      ViewGroup root, Object window, RnbaseMouseModifiers mouse, boolean slider, boolean classifyPrimaryPress)
      throws Exception {
    Method pressProbe = mouse == null ? null : mousePressProbe("isNonPrimaryPress");
    Method primaryPressProbe = classifyPrimaryPress ? mousePressProbe("getPrimaryPressRoute") : null;
    var projection = new PopupListScrollTest.Projection(context, root, true) {
      @Override void layout(View view, int left, int top, int width, int height) throws Exception {
        JSONObject props = previous.get(view.getId());
        if (props.optString("position").equals("absolute")) {
          left = props.optInt("left", 0);
          top = props.optInt("top", 0);
          width = props.optInt("width", width - left - props.optInt("right", 0));
          height = props.optInt("height", height - top - props.optInt("bottom", 0));
        }
        super.layout(view, left, top, width, height);
        reportLayout(view);
      }
    };
    PopupFinalFocusTest.collectEvents(true);
    long downTime = 0;
    for (int step = 0; ; step++) {
      String packet = id + "-" + step;
      JSONObject request = ToolbarFocusTest.read(directory.resolve(packet + "-send.json"), 120);
      JSONObject action = request.getJSONObject("action");
      String name = action.getString("name");
      if (name.equals("done")) return;
      projection.layoutEvents = new JSONArray();
      projection.rejectedCommands = new JSONArray();
      projection.apply(request);
      if (request.has("translation")) {
        View view = root.findViewById(request.getInt("observe"));
        // Fabric's transform helper loads JNI, which is outside this JVM exchange.
        JSONArray translation = request.getJSONArray("translation");
        view.setTranslationX((float) translation.getDouble(0));
        view.setTranslationY((float) translation.getDouble(1));
      }
      for (var entry : projection.previous.entrySet()) {
        View view = projection.mounted.get(entry.getKey());
        view.setVisibility(entry.getValue().optString("display").equals("none") ? View.GONE : View.VISIBLE);
      }

      int hit = View.NO_ID;
      JSONObject input = null;
      if (name.equals("focus")) {
        hit = action.getInt("tag");
        assertTrue(root.findViewById(hit).requestFocusFromTouch());
      } else if (name.equals("view-click") || name.equals("accessibility-click")) {
        hit = action.getInt("tag");
        View target = root.findViewById(hit);
        assertTrue(packet + " attached stock clickable host",
            target != null && target.isShown() && target.isClickable());
        if (name.equals("accessibility-click")) {
          int click = android.view.accessibility.AccessibilityNodeInfo.ACTION_CLICK;
          assertTrue(packet + " stock accessibility click action is available",
              (target.createAccessibilityNodeInfo().getActions() & click) != 0);
          assertTrue(packet + " stock accessibility click", target.performAccessibilityAction(click, null));
        } else {
          assertTrue(packet + " stock View click", target.performClick());
        }
        input = new JSONObject().put("route", name).put("tag", hit)
            .put("identity", System.identityHashCode(target));
      } else if (name.equals("key-down") || name.equals("key-up")) {
        int phase = name.equals("key-down") ? KeyEvent.ACTION_DOWN : KeyEvent.ACTION_UP;
        long time = SystemClock.uptimeMillis();
        if (phase == KeyEvent.ACTION_DOWN) downTime = time;
        var key = new KeyEvent(downTime, time, phase, KeyEvent.KEYCODE_ENTER, 0, 0,
            KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD);
        input = new JSONObject().put("action", phase).put("source", key.getSource())
            .put("downTime", key.getDownTime());
        ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, key));
      } else if (!name.equals("settle")) {
        JSONArray point = action.getJSONArray("point");
        float x = (float) point.getDouble(0);
        float y = (float) point.getDouble(1);
        hit = TouchTargetHelper.findTargetTagForTouch(x, y, root);
        int phase = switch (name) {
          case "down" -> MotionEvent.ACTION_DOWN;
          case "move" -> MotionEvent.ACTION_MOVE;
          case "up" -> MotionEvent.ACTION_UP;
          case "cancel" -> MotionEvent.ACTION_CANCEL;
          case "button-press" -> MotionEvent.ACTION_BUTTON_PRESS;
          case "button-release" -> MotionEvent.ACTION_BUTTON_RELEASE;
          default -> throw new AssertionError(name);
        };
        if (phase == MotionEvent.ACTION_DOWN) downTime = SystemClock.uptimeMillis();
        long time = downTime + action.getInt("elapsed");
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(time - SystemClock.uptimeMillis()));
        int[] origin = new int[2];
        root.getLocationInWindow(origin);
        String device = action.optString("device", "secondary");
        boolean touch = device.equals("touch");
        boolean pen = device.equals("pen");
        boolean held = phase == MotionEvent.ACTION_DOWN || phase == MotionEvent.ACTION_MOVE;
        int buttons = action.optInt("buttons", !held || touch || pen ? 0 :
            device.equals("primary") ? MotionEvent.BUTTON_PRIMARY : MotionEvent.BUTTON_SECONDARY);
        var properties = new MotionEvent.PointerProperties();
        properties.id = 0;
        properties.toolType = touch ? MotionEvent.TOOL_TYPE_FINGER :
            pen ? MotionEvent.TOOL_TYPE_STYLUS : MotionEvent.TOOL_TYPE_MOUSE;
        var coords = new MotionEvent.PointerCoords();
        coords.x = x + origin[0];
        coords.y = y + origin[1];
        coords.pressure = held ? 1 : 0;
        var motion = MotionEvent.obtain(downTime, time, phase, 1,
            new MotionEvent.PointerProperties[]{properties}, new MotionEvent.PointerCoords[]{coords},
            0, buttons, 1, 1, 0, 0,
            touch ? InputDevice.SOURCE_TOUCHSCREEN : pen ? InputDevice.SOURCE_STYLUS : InputDevice.SOURCE_MOUSE, 0);
        if (phase == MotionEvent.ACTION_BUTTON_PRESS || phase == MotionEvent.ACTION_BUTTON_RELEASE) {
          ReflectionHelpers.callInstanceMethod(motion, "setActionButton",
              ClassParameter.from(int.class, MotionEvent.BUTTON_SECONDARY));
        }
        input = new JSONObject().put("point", point).put("action", motion.getActionMasked())
            .put("buttons", motion.getButtonState()).put("source", motion.getSource())
            .put("tool", motion.getToolType(0)).put("downTime", motion.getDownTime())
            .put("eventTime", motion.getEventTime());
        ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, motion));
      }
      shadowOf(Looper.getMainLooper()).idle();
      assertTrue(root.hasWindowFocus());
      var path = new JSONArray();
      for (View view = root.findViewById(hit); view != null;
          view = view.getParent() instanceof View parent ? parent : null) {
        if (view == root) break;
        path.put(view.getId());
      }
      var result = projection.result(hit, false, true).put("input", input).put("hitPath", path);
      if (request.has("observe")) {
        View view = root.findViewById(request.getInt("observe"));
        result.put("observed", view == null ? JSONObject.NULL : new JSONObject()
            .put("tag", view.getId())
            .put("identity", System.identityHashCode(view))
            .put("shown", view.isShown())
            .put("translation", new JSONArray().put(view.getTranslationX()).put(view.getTranslationY())));
      }
      if (mouse != null) {
        recordReleaseOwnership(result, mouse);
        if (pressProbe != null && (slider || request.has("observe"))) {
          recordPressOwnership(result, mouse, pressProbe, "nonPrimaryPress", false);
        }
        if (primaryPressProbe != null) {
          recordPressOwnership(result, mouse, primaryPressProbe, "primaryPressRoute", 0.0);
        }
      }
      ToolbarFocusTest.write(directory.resolve(packet + "-receive.json"), result);
    }
  }

  static Method mousePressProbe(String method) {
    try {
      return RnbaseMouseModifiers.class.getMethod(method,
          double.class, double.class, double.class, double.class);
    } catch (NoSuchMethodException ignored) {
      // Older linked modules can lack either start lookup.
      return null;
    }
  }

  static void recordDragPaths(JSONObject result, RnbaseMouseModifiers observer, boolean checkReleaseModifiers) throws Exception {
    var beginDrag = mousePressProbe("beginPrimaryMouseDrag");
    if (beginDrag != null) {
      recordPressOwnership(result, observer, beginDrag, "beganDrag", false);
      var events = result.getJSONArray("events");
      for (int i = 0; i < events.length(); i++) {
        var event = events.getJSONObject(i);
        String type = event.getString("type");
        if (!type.equals("topTouchMove") && !type.equals("topTouchEnd")) continue;
        var payload = event.getJSONObject("payload");
        // Reading keyboard modifiers and resolving the release target are independent.
        if (checkReleaseModifiers && type.equals("topTouchEnd")) {
          assertEquals(0.0, observer.consumeReleaseModifiers(payload.getDouble("targetSurface"),
              payload.getDouble("target"), payload.getDouble("identifier"), payload.getDouble("timestamp")), 0.0);
        }
        var path = observer.getPrimaryMouseDragPath(payload.getDouble("targetSurface"), payload.getDouble("target"),
            payload.getDouble("identifier"), payload.getDouble("timestamp"), type.equals("topTouchEnd"));
        event.put("dragPath", new JSONArray(path.toArrayList()));
      }
    }
  }

  static void recordPressOwnership(JSONObject result, RnbaseMouseModifiers mouse,
      Method probe, String field, Object noPress) throws Exception {
    recordOwnership(result, mouse, probe, "topTouchStart", field, noPress);
  }

  static void recordOwnership(JSONObject result, RnbaseMouseModifiers mouse,
      Method probe, String eventType, String field, Object noPress) throws Exception {
    JSONArray events = result.getJSONArray("events");
    for (int i = 0; i < events.length(); i++) {
      var event = events.getJSONObject(i);
      if (!event.getString("type").equals(eventType)) continue;
      var data = event.getJSONObject("payload");
      double surface = data.getInt("targetSurface");
      double target = data.getInt("target");
      double pointer = data.getInt("identifier");
      double time = data.getLong("timestamp");
      event.put(field, probe.invoke(mouse, surface, target, pointer, time));
      assertEquals(noPress, probe.invoke(mouse, surface + 1, target, pointer, time));
      assertEquals(noPress, probe.invoke(mouse, surface, target + 1, pointer, time));
      assertEquals(noPress, probe.invoke(mouse, surface, target, pointer + 1, time));
      assertEquals(noPress, probe.invoke(mouse, surface, target, pointer, time + 1));
    }
  }

  static void recordReleaseOwnership(JSONObject result, RnbaseMouseModifiers mouse) throws Exception {
    result.put("pointerEvents", ReactFeatureFlags.dispatchPointerEvents);
    JSONArray events = result.getJSONArray("events");
    for (int i = 0; i < events.length(); i++) {
      var event = events.getJSONObject(i);
      if (!event.getString("type").equals("topTouchEnd")) continue;
      var nativeEvent = event.getJSONObject("payload");
      int surface = nativeEvent.getInt("targetSurface");
      int target = nativeEvent.getInt("target");
      int pointer = nativeEvent.getInt("identifier");
      long time = nativeEvent.getLong("timestamp");
      event.put("nonPrimaryMouse", mouse.isNonPrimaryRelease(surface, target, pointer, time));
      assertTrue(!mouse.isNonPrimaryRelease(surface, target, pointer, time + 1));
    }
  }
}
