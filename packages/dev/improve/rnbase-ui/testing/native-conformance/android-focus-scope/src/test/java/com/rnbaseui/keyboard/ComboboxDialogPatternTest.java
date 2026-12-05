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
import android.view.KeyCharacterMap;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.util.ReactFindViewUtil;
import com.facebook.react.views.textinput.ReactEditText;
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
public class ComboboxDialogPatternTest {
  @Test public void exchangesPackedDialogPattern() throws Exception {
    String path = System.getProperty("rnbase.comboboxDialogExchange");
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    boolean genericKeys = Boolean.getBoolean("rnbase.comboboxDialogGenericKeys");
    if (genericKeys) {
      ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
        @Override public boolean enableKeyEvents() { return true; }
      });
    }
    assertEquals(genericKeys, ReactNativeFeatureFlags.enableKeyEvents());
    assertFalse(ReactNativeFeatureFlags.enableImperativeFocus());
    assertFalse(ReactNativeFeatureFlags.enableImperativeEvents());
    Path directory = Path.of(path);
    try (var startup = Robolectric.buildActivity(Activity.class).setup().visible()) {
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(startup.get());
    }
    ToolbarFocusTest.write(directory.resolve("android-ready.json"), new JSONObject());
    JSONArray ids = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 150).getJSONArray("ids");
    for (int i = 0; i < ids.length(); i++) replay(directory, ids.getString(i), genericKeys);
  }

  private static void replay(Path directory, String id, boolean genericKeys) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "Combobox Dialog", 1);
      var root = PopupFinalFocusTest.inputRoot(context, genericKeys);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new ToolbarFocusTest.Projection(context, root, true, true);
      PopupFinalFocusTest.collectEvents(true);
      KeyEvent pressed = null;
      long pointerDown = 0;
      for (int step = 0; ; step++) {
        String packet = id + "-" + step;
        var request = ToolbarFocusTest.read(directory.resolve(packet + "-send.json"), 45);
        String action = request.getString("action");
        if (action.equals("done")) return;
        projection.mount(request.getJSONObject("tree"));
        for (var entry : projection.previous.entrySet()) {
          View view = projection.mounted.get(entry.getKey());
          if (view.isAttachedToWindow()) {
            view.setVisibility(entry.getValue().optString("display").equals("none") ? View.GONE : View.VISIBLE);
          }
        }
        PopupFinalFocusTest.layoutPopupWindow(root, projection);
        root.getViewTreeObserver().dispatchOnGlobalLayout();
        root.getViewTreeObserver().dispatchOnPreDraw();
        shadowOf(Looper.getMainLooper()).idle();
        projection.applyCommands(request.getJSONArray("commands"));
        View before = decor.findFocus();
        View target = root.findViewById(request.optInt("target", View.NO_ID));
        var result = new JSONObject().put("before", tag(before));
        switch (action) {
          case "focus" -> {
            assertNotNull(packet, target);
            if (target instanceof ReactEditText editor) editor.requestFocusFromJS();
            else assertTrue(packet, target.requestFocus());
            assertSame(packet, target, decor.findFocus());
          }
          case "down", "up" -> {
            if (action.equals("down")) {
              long time = SystemClock.uptimeMillis();
              pressed = new KeyEvent(time, time, KeyEvent.ACTION_DOWN, keyCode(request.getString("key")),
                  0, "B".equals(request.getString("key")) ? KeyEvent.META_SHIFT_ON : 0,
                  KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD);
            }
            assertNotNull(packet, pressed);
            KeyEvent event = action.equals("down") ? pressed : KeyEvent.changeAction(pressed, KeyEvent.ACTION_UP);
            ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
            result.put("key", new JSONArray().put(event.getKeyCode()).put(event.getAction()).put(tag(before)));
          }
          case "mouse-down", "mouse-up" -> {
            assertNotNull(packet, target);
            assertTrue(packet, target.isShown());
            boolean down = action.equals("mouse-down");
            if (down) pointerDown = SystemClock.uptimeMillis();
            PopupFinalFocusTest.pointer(window, target, down ? MotionEvent.ACTION_DOWN : MotionEvent.ACTION_UP,
                pointerDown, MotionEvent.TOOL_TYPE_MOUSE);
          }
          case "settle" -> {}
          default -> throw new AssertionError(action);
        }

        shadowOf(Looper.getMainLooper()).idle();
        View focused = decor.findFocus();
        assertSame(packet, activity.getWindow().getCurrentFocus(), focused);
        assertSame(packet, root.findFocus(), focused);
        assertTrue(packet, decor.hasWindowFocus());
        if (focused != null && projection.mounted.containsKey(focused.getId())) {
          assertSame(packet, projection.mounted.get(focused.getId()), focused);
          result.put("focusClass", focused.getClass().getSimpleName());
        }
        if (root.findViewById(request.optInt("editor", View.NO_ID)) instanceof ReactEditText editor) {
          assertSame(packet, ReactEditText.class, editor.getClass());
          result.put("text", editor.getText().toString()).put("editorShown", editor.isShown())
              .put("editorEnabled", editor.isEnabled());
        }
        View list = projection.mounted.get(request.optInt("list", View.NO_ID));
        if (list != null) result.put("listShown", list.isShown());
        if (request.has("activeId")) {
          View option = ReactFindViewUtil.findView(root, request.getString("activeId"));
          result.put("activeIdTag", tag(option));
        }
        ToolbarFocusTest.write(directory.resolve(packet + "-receive.json"), result
            .put("focus", tag(focused)).put("events", PopupFinalFocusTest.collectEvents(true)));
      }
    }
  }

  private static int tag(View view) {
    return view == null ? View.NO_ID : view.getId();
  }

  private static int keyCode(String key) {
    return switch (key) {
      case "a" -> KeyEvent.KEYCODE_A;
      case "B" -> KeyEvent.KEYCODE_B;
      case "p" -> KeyEvent.KEYCODE_P;
      case "ArrowDown" -> KeyEvent.KEYCODE_DPAD_DOWN;
      case "Enter" -> KeyEvent.KEYCODE_ENTER;
      case "Escape" -> KeyEvent.KEYCODE_ESCAPE;
      default -> throw new IllegalArgumentException(key);
    };
  }
}
