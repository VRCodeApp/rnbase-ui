package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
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
import android.view.ViewGroup;
import com.facebook.react.ReactRootView;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.modules.appstate.AppStateModule;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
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
})
public class HoverTriggerWindowReturnTest {
  public static class TriggerActivity extends Activity {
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

  @Test public void replaysNativeTriggerWindowReturn() throws Exception {
    String path = System.getProperty("rnbase.hoverTriggerWindowReturnExchange");
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    boolean genericKeys = Boolean.getBoolean("rnbase.hoverTriggerWindowReturnGenericKeys");
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return genericKeys; }
    });
    assertEquals(genericKeys, ReactNativeFeatureFlags.enableKeyEvents());
    assertFalse(ReactNativeFeatureFlags.enableImperativeFocus());
    assertFalse(ReactNativeFeatureFlags.enableImperativeEvents());
    Path directory = Path.of(path);
    ToolbarFocusTest.write(directory.resolve("android-ready.json"), new JSONObject());
    JSONArray ids = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 240).getJSONArray("ids");
    for (int i = 0; i < ids.length(); i++) replay(directory, ids.getString(i), genericKeys);
  }

  private static void replay(Path directory, String id, boolean genericKeys) throws Exception {
    try (var controller = Robolectric.buildActivity(TriggerActivity.class)) {
      var activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      var emissions = new JSONArray[]{new JSONArray()};
      activity.react = new BridgeReactContext(activity) {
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
      var context = new ThemedReactContext(activity.react, activity, "Hover trigger return", 1);
      var root = genericKeys ? PopupFinalFocusTest.inputRoot(context) : new ReactRootView(context);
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
          .put("windowFocused", decor.hasWindowFocus()).put("genericKeys", genericKeys));
      KeyEvent pressed = null;
      int focusPolicy = root.getDescendantFocusability();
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
        var result = new JSONObject().put("before", tag(root.findFocus()));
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
          case "focus" -> {
            assertNotNull(packet, target);
            assertTrue(packet, target.requestFocus());
            assertSame(packet, target, decor.findFocus());
          }
          case "clear-trigger" -> {
            assertNotNull(packet, target);
            assertSame(packet, target, root.findFocus());
            root.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
            target.clearFocus();
            assertFalse(packet, target.isFocused());
            assertFalse(packet, projection.mounted.containsValue(root.findFocus()));
          }
          case "restore-trigger" -> {
            assertNotNull(packet, target);
            root.setDescendantFocusability(focusPolicy);
            assertTrue(packet, target.requestFocus());
            assertSame(packet, target, decor.findFocus());
          }
          case "down", "up" -> {
            if (action.equals("down")) {
              long now = SystemClock.uptimeMillis();
              int code = request.getString("key").equals("Tab") ? KeyEvent.KEYCODE_TAB : KeyEvent.KEYCODE_ESCAPE;
              pressed = new KeyEvent(now, now, KeyEvent.ACTION_DOWN, code,
                  0, 0, -1, 0, 0, InputDevice.SOURCE_KEYBOARD);
            }
            assertNotNull(pressed);
            KeyEvent key = action.equals("down") ? pressed : KeyEvent.changeAction(pressed, KeyEvent.ACTION_UP);
            result.put("key", new JSONArray().put(key.getKeyCode()).put(key.getAction()));
            ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, key));
          }
          default -> throw new AssertionError(action);
        }
        shadowOf(Looper.getMainLooper()).idle();
        View focused = root.findFocus();
        if (projection.mounted.containsValue(focused)) {
          assertSame(packet, focused, activity.getWindow().getCurrentFocus());
          assertSame(packet, ReactViewGroup.class, focused.getClass());
          assertSame(packet, projection.mounted.get(focused.getId()), focused);
        }
        int popup = request.optInt("popup", View.NO_ID);
        ToolbarFocusTest.write(directory.resolve(packet + "-receive.json"), result
            .put("focus", tag(focused))
            .put("popupAttached", popup != View.NO_ID && root.findViewById(popup) != null)
            .put("windowFocused", decor.hasWindowFocus())
            .put("appState", module.getTypedExportedConstants().get("initialAppState"))
            .put("deviceEvents", emissions[0])
            .put("events", PopupFinalFocusTest.collectEvents(true)));
        emissions[0] = new JSONArray();
      }
    }
  }

  private static int tag(View view) {
    return view == null ? View.NO_ID : view.getId();
  }
}
