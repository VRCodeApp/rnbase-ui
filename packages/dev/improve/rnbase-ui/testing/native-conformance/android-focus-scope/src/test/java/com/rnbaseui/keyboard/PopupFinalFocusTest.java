package com.rnbaseui.keyboard;

import static org.junit.Assert.assertSame;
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
import android.view.ViewGroup;
import com.facebook.react.ReactRootView;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.JSKeyDispatcher;
import com.facebook.react.uimanager.JSPointerDispatcher;
import com.facebook.react.uimanager.JSTouchDispatcher;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.events.RCTModernEventEmitter;
import com.facebook.react.views.textinput.ReactEditText;
import java.lang.reflect.Proxy;
import java.nio.file.Path;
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
import org.robolectric.annotation.RealObject;
import org.robolectric.shadows.ShadowMotionEvent;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class,
})
public class PopupFinalFocusTest {
  @Implements(value = Arguments.class, isInAndroidSdk = false)
  public static class MapFactory extends AndroidMenuTabBridgeTest.MapFactory {
    @Implementation protected static WritableArray createArray() { return new JavaOnlyArray(); }
  }

  @Implements(MotionEvent.class)
  public static class MouseCursor extends ShadowMotionEvent {
    @RealObject private MotionEvent event;
    @Implementation protected float getXCursorPosition() { return event.getX(); }
    @Implementation protected float getYCursorPosition() { return event.getY(); }
  }

  @Test public void applyPublicPopupFocusCommandsInTheActivity() throws Exception {
    String exchange = System.getProperty("rnbase.popupFinalFocusExchange");
    Assume.assumeNotNull(exchange);
    Path directory = Path.of(exchange);
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return true; }
      @Override public boolean enableImperativeFocus() { return true; }
      @Override public boolean enableImperativeEvents() { return true; }
    });

    JSONArray scenarios = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 150)
        .getJSONArray("ids");
    ReactFeatureFlags.dispatchPointerEvents = true;
    try {
      for (int i = 0; i < scenarios.length(); i++) {
        exchange(directory, scenarios.getString(i));
      }
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = false;
    }
  }

  private static void exchange(Path directory, String id) throws Exception {
    var scenario = ToolbarFocusTest.read(directory.resolve(id + "-plan.json"), 60);
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      var activity = controller.get();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var react = new BridgeReactContext(activity) {
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "PopupFinalFocus", 1);
      var events = ToolbarFocusTest.EventBoundary.getEventDispatcher(context);
      var root = new ReactRootView(context) {
        private final JSKeyDispatcher keys = new JSKeyDispatcher();
        private final JSPointerDispatcher pointers = new JSPointerDispatcher(this);
        private final JSTouchDispatcher touches = new JSTouchDispatcher(this);

        @Override public boolean dispatchKeyEvent(KeyEvent event) {
          View focused = findFocus();
          keys.setFocusedView(focused == null ? View.NO_ID : focused.getId());
          keys.handleKeyEvent(event, events, 1);
          return super.dispatchKeyEvent(event);
        }

        @Override protected void dispatchJSTouchEvent(MotionEvent event) {
          touches.handleTouchEvent(event, events);
        }

        @Override protected void dispatchJSPointerEvent(MotionEvent event, boolean capture) {
          pointers.handleMotionEvent(event, events, capture);
        }
      };
      root.setIsFabric(true);
      root.setRootViewTag(1);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      assertTrue(id + " window focus", decor.hasWindowFocus());

      var projection = new ToolbarFocusTest.Projection(context, root, true);
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
      int packets = scenario.getInt("packets");
      long mouseDown = 0;
      for (int i = 0; i < packets; i++) {
        String packet = id + "-" + i;
        var command = ToolbarFocusTest.read(directory.resolve(packet + "-send.json"), 40);
        projection.mount(command.getJSONObject("tree"));
        shadowOf(Looper.getMainLooper()).idle();
        for (var entry : projection.previous.entrySet()) {
          View host = projection.mounted.get(entry.getKey());
          if (host.isAttachedToWindow()) {
            host.setVisibility(entry.getValue().optString("display").equals("none") ? View.GONE : View.VISIBLE);
          }
        }
        layoutColumn(root, 0, height(root));
        View beforeCommands = decor.findFocus();
        projection.applyCommands(command.getJSONArray("commands"));
        View before = decor.findFocus();
        var action = command.optString("action");
        if (action.equals("mouse-down") || action.equals("mouse-up")) {
          View target = root.findViewById(command.optInt("target", View.NO_ID));
          if (target != null) {
            int phase = action.equals("mouse-down") ? MotionEvent.ACTION_DOWN : MotionEvent.ACTION_UP;
            if (phase == MotionEvent.ACTION_DOWN) mouseDown = SystemClock.uptimeMillis();
            mouse(window, target, phase, mouseDown);
          }
        } else if (action.equals("escape-down") || action.equals("escape-up")) {
          int phase = action.equals("escape-down") ? KeyEvent.ACTION_DOWN : KeyEvent.ACTION_UP;
          dispatch(window, new KeyEvent(SystemClock.uptimeMillis(), SystemClock.uptimeMillis(),
              phase, KeyEvent.KEYCODE_ESCAPE, 0, 0, 1, 0, 0, InputDevice.SOURCE_KEYBOARD));
        }
        assertTrue(id + " window still focused", decor.hasWindowFocus());
        assertSame(id + " window/decor focus", activity.getWindow().getCurrentFocus(), decor.findFocus());
        var records = collectEvents();
        View close = root.findViewById(command.optInt("closeTag", View.NO_ID));
        var result = ToolbarFocusTest.result(decor).put("events", records)
            .put("closeAttached", close != null && close.isAttachedToWindow())
            .put("closeShown", close != null && close.isShown())
            .put("touchMode", decor.isInTouchMode())
            .put("beforeCommands", beforeCommands == null ? View.NO_ID : beforeCommands.getId())
            .put("before", before == null ? View.NO_ID : before.getId());
        ToolbarFocusTest.write(directory.resolve(packet + "-receive.json"), result);
      }
    }
  }

  private static int height(View view) {
    if (view.getVisibility() == View.GONE) return 0;
    if (!(view instanceof ViewGroup group) || view instanceof ReactEditText) return 48;
    int result = 0;
    for (int i = 0; i < group.getChildCount(); i++) result += height(group.getChildAt(i));
    return Math.max(48, result);
  }

  private static void layoutColumn(View view, int top, int height) {
    if (!(view instanceof ReactRootView)) {
      view.measure(View.MeasureSpec.makeMeasureSpec(240, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
      view.layout(0, top, 240, top + height);
    }
    if (view instanceof ViewGroup group && !(view instanceof ReactEditText)) {
      int offset = 0;
      for (int i = 0; i < group.getChildCount(); i++) {
        View child = group.getChildAt(i);
        int size = height(child);
        layoutColumn(child, offset, size);
        offset += size;
      }
    }
  }

  private static JSONArray collectEvents() {
    var records = new JSONArray();
    var emitter = (RCTModernEventEmitter) Proxy.newProxyInstance(
        RCTModernEventEmitter.class.getClassLoader(), new Class<?>[] {RCTModernEventEmitter.class},
        (proxy, method, args) -> {
          if (method.getName().equals("receiveEvent")) {
            records.put(new JSONObject().put("type", args[2]).put("tag", args[1])
                .put("payload", args[5] == null ? new JSONObject() : ToolbarFocusTest.toJson(args[5])));
          }
          return null;
        });
    var events = AndroidMenuTabBridgeTest.EventBridge.events;
    for (var event : events) {
      event.dispatchModern(emitter);
      event.dispose();
    }
    events.clear();
    return records;
  }

  private static void mouse(Object window, View target, int action, long downTime) {
    int[] location = new int[2];
    target.getLocationInWindow(location);
    var pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = MotionEvent.TOOL_TYPE_MOUSE;
    var coords = new MotionEvent.PointerCoords();
    coords.x = location[0] + target.getWidth() / 2f;
    coords.y = location[1] + target.getHeight() / 2f;
    coords.pressure = action == MotionEvent.ACTION_DOWN ? 1 : 0;
    int buttons = action == MotionEvent.ACTION_DOWN ? MotionEvent.BUTTON_PRIMARY : 0;
    long time = SystemClock.uptimeMillis();
    MotionEvent event = MotionEvent.obtain(downTime, time, action, 1,
        new MotionEvent.PointerProperties[]{pointer}, new MotionEvent.PointerCoords[]{coords},
        0, buttons, 1, 1, 0, 0, InputDevice.SOURCE_MOUSE, 0);
    dispatch(window, event);
  }

  private static void dispatch(Object window, InputEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }
}
