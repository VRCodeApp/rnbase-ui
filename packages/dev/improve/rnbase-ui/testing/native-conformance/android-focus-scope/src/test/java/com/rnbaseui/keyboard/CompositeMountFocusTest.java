package com.rnbaseui.keyboard;

import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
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
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    TabsRovingTest.LegacyTvEventBoundary.class,
})
public class CompositeMountFocusTest {
  @Test public void exchangesCommittedCompositeFocus() throws Exception {
    String path = System.getProperty("rnbase.compositeMountExchange");
    Assume.assumeNotNull(path);
    Path directory = Path.of(path);
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    if (!Boolean.getBoolean("rnbase.compositeMountStock")) {
      ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
        @Override public boolean enableKeyEvents() { return true; }
        @Override public boolean enableImperativeFocus() { return true; }
        @Override public boolean enableImperativeEvents() { return true; }
      });
    }
    try (var startup = Robolectric.buildActivity(Activity.class).setup().visible()) {
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(startup.get());
    }
    ToolbarFocusTest.write(directory.resolve("android-ready.json"), new JSONObject());
    JSONArray cases = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 180).getJSONArray("ids");
    for (int i = 0; i < cases.length(); i++) replay(directory, cases.getString(i));
  }

  private static void replay(Path directory, String id) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      var react = new BridgeReactContext(activity) {
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "Composite mount focus", 1);
      var root = PopupFinalFocusTest.inputRoot(context, ReactNativeFeatureFlags.enableKeyEvents());
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new ToolbarFocusTest.Projection(context, root, !id.startsWith("1451"));
      projection.reconcileChildOrder = true;
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
      KeyEvent down = null;
      for (int i = 0; ; i++) {
        Path request = directory.resolve(id + "-" + i + "-request.json");
        JSONObject step = ToolbarFocusTest.read(request, 120);
        if (step.optBoolean("done")) break;
        projection.apply(step);
        if (step.has("start")) {
          org.junit.Assert.assertTrue(root.findViewById(step.getInt("start")).requestFocus());
        }
        if (step.has("down")) {
          String key = step.getString("down");
          int code = switch (key) {
            case "ArrowRight" -> KeyEvent.KEYCODE_DPAD_RIGHT;
            case "ArrowDown" -> KeyEvent.KEYCODE_DPAD_DOWN;
            case "Tab", "Shift+Tab" -> KeyEvent.KEYCODE_TAB;
            default -> throw new AssertionError(key);
          };
          long time = SystemClock.uptimeMillis();
          down = new KeyEvent(time, time, KeyEvent.ACTION_DOWN, code, 0,
              key.equals("Shift+Tab") ? KeyEvent.META_SHIFT_ON : 0, 1, 0, 0,
              InputDevice.SOURCE_KEYBOARD);
          dispatch(window, down);
        } else if (step.optBoolean("up")) {
          dispatch(window, KeyEvent.changeAction(down, KeyEvent.ACTION_UP));
          down = null;
        }
        JSONObject frame = ToolbarFocusTest.result(decor);
        var identities = new JSONObject();
        var children = new JSONObject();
        for (var entry : projection.mounted.entrySet()) {
          View view = entry.getValue();
          if (view.isAttachedToWindow()) {
            identities.put(Integer.toString(entry.getKey()), System.identityHashCode(view));
            if (view instanceof ViewGroup group) {
              var order = new JSONArray();
              for (int child = 0; child < group.getChildCount(); child++) {
                order.put(group.getChildAt(child).getId());
              }
              children.put(Integer.toString(entry.getKey()), order);
            }
          }
        }
        var forward = new JSONArray();
        for (View candidate : decor.getFocusables(View.FOCUS_FORWARD)) forward.put(candidate.getId());
        var reverse = new JSONArray();
        for (View candidate : decor.getFocusables(View.FOCUS_BACKWARD)) reverse.put(candidate.getId());
        frame.put("identities", identities).put("children", children)
            .put("forward", forward).put("reverse", reverse);
        ToolbarFocusTest.write(directory.resolve(id + "-" + i + "-frame.json"), frame);
      }
    } finally {
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
    }
  }

  private static void dispatch(Object window, KeyEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }
}
