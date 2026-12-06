package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.graphics.PointF;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import com.facebook.react.ReactRootView;
import com.facebook.react.R;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.appstate.AppStateModule;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.JSPointerDispatcher;
import com.facebook.react.uimanager.JSKeyDispatcher;
import com.facebook.react.uimanager.JSTouchDispatcher;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcherProvider;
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
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp-mdpi", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class,
})
public class ToastWindowTimerTest {
  public static class ToastActivity extends Activity {
    BridgeReactContext react;

    @Override public void onWindowFocusChanged(boolean focused) {
      super.onWindowFocusChanged(focused);
      react.onWindowFocusChange(focused);
    }

    @Override protected void onResume() {
      super.onResume();
      react.onHostResume(this);
    }

    @Override protected void onPause() {
      react.onHostPause();
      super.onPause();
    }
  }

  private abstract static class TimerContext extends BridgeReactContext implements EventDispatcherProvider {
    TimerContext(Activity activity) { super(activity); }
    @Override public EventDispatcher getEventDispatcher() {
      return ToolbarFocusTest.EventBoundary.getEventDispatcher(this);
    }
  }

  @Test public void exchangesStockWindowFocusAndAppState() throws Exception {
    String path = System.getProperty("rnbase.toastWindowTimerExchange");
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    Path directory = Path.of(path);
    ToolbarFocusTest.write(directory.resolve("android-ready.json"), new JSONObject());
    var manifest = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 240);
    JSONArray ids = manifest.getJSONArray("ids");
    boolean genericKeys = manifest.optBoolean("genericKeys");
    boolean imperativeFocus = manifest.optBoolean("imperativeFocus");
    if (genericKeys || imperativeFocus) ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return genericKeys; }
      @Override public boolean enableImperativeFocus() { return imperativeFocus; }
    });
    assertEquals(genericKeys, ReactNativeFeatureFlags.enableKeyEvents());
    assertEquals(imperativeFocus, ReactNativeFeatureFlags.enableImperativeFocus());
    assertFalse(ReactNativeFeatureFlags.enableImperativeEvents());
    boolean dispatchPointerEvents = ReactFeatureFlags.dispatchPointerEvents;
    ReactFeatureFlags.dispatchPointerEvents = manifest.optBoolean("pointerEvents", true);
    try {
      for (int i = 0; i < ids.length(); i++) replay(directory, ids.getString(i), genericKeys);
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = dispatchPointerEvents;
    }
  }

  private static void replay(Path directory, String id, boolean genericKeys) throws Exception {
    RnbaseMouseModifiers mouse = null;
    try (var controller = Robolectric.buildActivity(ToastActivity.class)) {
      var activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      var emissions = new JSONArray[]{new JSONArray()};
      activity.react = new TimerContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }

        @Override public void emitDeviceEvent(String name, Object payload) {
          try {
            Object value = payload instanceof ReadableMap map ? ToolbarFocusTest.toJson(map) : payload;
            emissions[0].put(new JSONObject().put("name", name).put("payload", value));
          } catch (Exception exception) {
            throw new AssertionError(exception);
          }
        }
      };
      var module = new AppStateModule(activity.react);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var context = new ThemedReactContext(activity.react, activity, "Toast timer", 1);
      var dispatcher = ToolbarFocusTest.EventBoundary.getEventDispatcher(context);
      mouse = new RnbaseMouseModifiers(activity.react);
      mouse.initialize();
      var primaryPress = ContextMenuReleaseTest.mousePressProbe("getPrimaryPressRoute");
      var nonPrimaryPress = ContextMenuReleaseTest.mousePressProbe("isNonPrimaryPress");
      var primaryClick = ContextMenuReleaseTest.mousePressProbe("isPrimaryResponderClick");
      var root = new ReactRootView(context) {
        private final JSKeyDispatcher keys = new JSKeyDispatcher();
        private final JSPointerDispatcher pointers = new JSPointerDispatcher(this);
        private final JSTouchDispatcher touches = new JSTouchDispatcher(this);

        @Override protected void dispatchJSPointerEvent(MotionEvent event, boolean capture) {
          if (ReactFeatureFlags.dispatchPointerEvents) pointers.handleMotionEvent(event, dispatcher, capture);
        }

        @Override protected void dispatchJSTouchEvent(MotionEvent event) {
          touches.handleTouchEvent(event, dispatcher);
        }

        @Override public boolean dispatchKeyEvent(KeyEvent event) {
          if (genericKeys) {
            keys.setFocusedView(tag(findFocus()));
            keys.handleKeyEvent(event, dispatcher, 1);
          }
          return super.dispatchKeyEvent(event);
        }
      };
      root.setIsFabric(true);
      root.setRootViewTag(1);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new ToolbarFocusTest.Projection(context, root, true);
      PopupFinalFocusTest.collectEvents(true);
      emissions[0] = new JSONArray();
      ToolbarFocusTest.write(directory.resolve(id + "-boot.json"), new JSONObject()
          .put("appState", module.getTypedExportedConstants().get("initialAppState"))
          .put("windowFocused", decor.hasWindowFocus()));
      long contactTime = 0;
      KeyEvent pressed = null;
      for (int step = 0; ; step++) {
        String packet = id + "-" + step;
        JSONObject request = ToolbarFocusTest.read(directory.resolve(packet + "-send.json"), 120);
        String action = request.getString("action");
        if (action.equals("done")) return;
        projection.mount(request.getJSONObject("tree"));
        for (var entry : projection.previous.entrySet()) {
          View host = projection.mounted.get(entry.getKey());
          if (host.isAttachedToWindow()) {
            host.setVisibility(entry.getValue().optString("display").equals("none") ? View.GONE : View.VISIBLE);
          }
        }
        PopupFinalFocusTest.layoutPopupWindow(root, projection);
        root.getViewTreeObserver().dispatchOnGlobalLayout();
        root.getViewTreeObserver().dispatchOnPreDraw();
        shadowOf(Looper.getMainLooper()).idle();
        projection.applyCommands(request.getJSONArray("commands"));
        View target = root.findViewById(request.optInt("target", View.NO_ID));
        var result = new JSONObject().put("before", tag(decor.findFocus()));
        switch (action) {
          case "settle" -> {}
          case "window-blur", "window-focus" -> {
            boolean focused = action.equals("window-focus");
            assertEquals(!focused, decor.hasWindowFocus());
            controller.windowFocusChanged(focused);
            assertEquals(focused, decor.hasWindowFocus());
          }
          case "activity-pause" -> controller.pause();
          case "activity-resume" -> controller.resume();
          case "click" -> {
            assertNotNull(packet, target);
            assertTrue(packet, target.isShown() && target.performClick());
          }
          case "focus" -> {
            assertNotNull(packet, target);
            assertTrue(packet, target.requestFocus());
            assertSame(packet, target, decor.findFocus());
          }
          case "hover", "hover-exit", "finger-hover", "pen-hover", "press", "drag", "return", "cancel", "release" -> {
            assertNotNull(packet, target);
            int[] origin = new int[2];
            int[] location = new int[2];
            root.getLocationInWindow(origin);
            target.getLocationInWindow(location);
            float x = location[0] + target.getWidth() / 2f - origin[0];
            float y = location[1] + target.getHeight() / 2f - origin[1];
            if (action.equals("drag")) x += id.equals("1889-swipe") ? 65 : 20;
            int hit = TouchTargetHelper.findTargetTagForTouch(x, y, root);
            var hitPath = new JSONArray();
            for (View view = root.findViewById(hit); view != null && view != root;
                view = view.getParent() instanceof View parent ? parent : null) {
              hitPath.put(view.getId());
            }
            result.put("hit", hit).put("hitPath", hitPath)
                .put("point", new JSONArray().put(x).put(y));
            int phase = switch (action) {
              case "hover-exit" -> MotionEvent.ACTION_HOVER_EXIT;
              case "press" -> MotionEvent.ACTION_DOWN;
              case "release" -> MotionEvent.ACTION_UP;
              case "cancel" -> MotionEvent.ACTION_CANCEL;
              case "drag", "return" -> MotionEvent.ACTION_MOVE;
              default -> MotionEvent.ACTION_HOVER_MOVE;
            };
            long now = SystemClock.uptimeMillis();
            if (phase == MotionEvent.ACTION_DOWN) contactTime = now;
            boolean finger = action.equals("finger-hover") || (id.equals("1889-finger") && phase != MotionEvent.ACTION_HOVER_MOVE);
            int tool = action.equals("pen-hover") ? MotionEvent.TOOL_TYPE_STYLUS
                : finger ? MotionEvent.TOOL_TYPE_FINGER : MotionEvent.TOOL_TYPE_MOUSE;
            int button = id.equals("1889-secondary") ? MotionEvent.BUTTON_SECONDARY : MotionEvent.BUTTON_PRIMARY;
            if (id.equals("1889-chord")) button |= MotionEvent.BUTTON_SECONDARY;
            var point = new PointF(x + origin[0], y + origin[1]);
            MotionEvent event = PopupFinalFocusTest.pointerEvent(point, phase,
                phase == MotionEvent.ACTION_HOVER_MOVE ? now : contactTime, tool, 0, button);
            result.put("input", new JSONObject().put("action", event.getActionMasked())
                .put("source", event.getSource()).put("tool", event.getToolType(0))
                .put("buttons", event.getButtonState()).put("downTime", event.getDownTime())
                .put("eventTime", event.getEventTime()));
            PopupFinalFocusTest.dispatch(window, event);
          }
          case "f6-down", "f6-up", "tab-down", "tab-up", "shift-tab-down", "shift-tab-up" -> {
            if (action.endsWith("-down")) {
              long now = SystemClock.uptimeMillis();
              int code = action.startsWith("f6") ? KeyEvent.KEYCODE_F6 : KeyEvent.KEYCODE_TAB;
              pressed = new KeyEvent(now, now, KeyEvent.ACTION_DOWN, code,
                  0, action.startsWith("shift-tab") ? KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON : 0,
                  -1, 0, 0, InputDevice.SOURCE_KEYBOARD);
            }
            assertNotNull(pressed);
            KeyEvent event = action.endsWith("-down")
                ? pressed : KeyEvent.changeAction(pressed, KeyEvent.ACTION_UP);
            result.put("keyPhase", event.getAction());
            ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
          }
          default -> throw new AssertionError(action);
        }
        shadowOf(Looper.getMainLooper()).idle();
        View focused = decor.findFocus();
        assertSame(packet, focused, root.findFocus());
        assertSame(packet, focused, activity.getWindow().getCurrentFocus());
        if (focused != null) assertSame(packet, projection.mounted.get(focused.getId()), focused);
        if (request.has("observe")) {
          var hosts = new JSONObject();
          var observed = request.getJSONArray("observe");
          for (int i = 0; i < observed.length(); i++) {
            int observedTag = observed.getInt(i);
            View view = projection.mounted.get(observedTag);
            if (view == null) continue;
            assertSame(packet, view, root.findViewById(observedTag));
            hosts.put(Integer.toString(observedTag), new JSONObject()
                .put("identity", System.identityHashCode(view)).put("focusable", view.isFocusable())
                .put("accessibilityDisabled", Boolean.TRUE.equals(view.getTag(R.id.accessibility_state_disabled))));
          }
          result.put("hosts", hosts);
        }
        result
            .put("focus", tag(focused))
            .put("genericKeys", genericKeys)
            .put("imperativeFocus", ReactNativeFeatureFlags.enableImperativeFocus())
            .put("windowFocused", decor.hasWindowFocus())
            .put("appState", module.getTypedExportedConstants().get("initialAppState"))
            .put("deviceEvents", emissions[0])
            .put("events", PopupFinalFocusTest.collectEvents(true));
        ContextMenuReleaseTest.recordPressOwnership(result, mouse, primaryPress, "primaryPressRoute", 0.0);
        ContextMenuReleaseTest.recordPressOwnership(result, mouse, nonPrimaryPress, "nonPrimaryPress", false);
        if (primaryClick != null) {
          var events = result.getJSONArray("events");
          for (int i = 0; i < events.length(); i++) {
            var event = events.getJSONObject(i);
            if (!event.getString("type").equals("topTouchEnd")) continue;
            var payload = event.getJSONObject("payload");
            double surface = payload.getInt("targetSurface"), targetTag = payload.getInt("target");
            double pointer = payload.getInt("identifier"), time = payload.getLong("timestamp");
            event.put("primaryResponderClick", primaryClick.invoke(mouse, surface, targetTag, pointer, time));
            assertEquals(false, primaryClick.invoke(mouse, surface + 1, targetTag, pointer, time));
            assertEquals(false, primaryClick.invoke(mouse, surface, targetTag + 1, pointer, time));
            assertEquals(false, primaryClick.invoke(mouse, surface, targetTag, pointer + 1, time));
            assertEquals(false, primaryClick.invoke(mouse, surface, targetTag, pointer, time + 1));
          }
        }
        ToolbarFocusTest.write(directory.resolve(packet + "-receive.json"), result);
        emissions[0] = new JSONArray();
      }
    } finally {
      if (mouse != null) mouse.invalidate();
    }
  }

  private static int tag(View view) {
    return view == null ? View.NO_ID : view.getId();
  }
}
