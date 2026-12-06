package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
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
import android.view.ViewGroup;
import com.facebook.react.config.ReactFeatureFlags;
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
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp-mdpi", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class, PopupFinalFocusTest.MouseCursor.class,
})
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class ComboboxGridWindowTest {
  @Test public void exchangePackedGridKeys() throws Exception {
    String path = System.getProperty("rnbase.comboboxGridExchange");
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    Path directory = Path.of(path);
    boolean genericKeys = Boolean.parseBoolean(System.getProperty("rnbase.comboboxGridGenericKeys"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return genericKeys; }
      @Override public boolean enableImperativeFocus() { return true; }
      @Override public boolean enableImperativeEvents() { return true; }
    });
    JSONArray scenarios = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 150).getJSONArray("ids");
    for (int index = 0; index < scenarios.length(); index++) {
      replay(directory, scenarios.getString(index), genericKeys);
    }
  }

  private static void replay(Path directory, String id, boolean genericKeys) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Activity activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var react = ContextMenuReleaseTest.hitTestContext(activity);
      var context = new ThemedReactContext(react, activity, "ComboboxGrid", 1);
      var root = PopupFinalFocusTest.inputRoot(context, genericKeys, ReactFeatureFlags.dispatchPointerEvents);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      var decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new ToolbarFocusTest.Projection(context, root, true);
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
      long mouseDown = 0;
      KeyEvent held = null;
      KeyEvent heldModifier = null;
      for (int step = 0; ; step++) {
        String prefix = id + "-" + step;
        var request = ToolbarFocusTest.read(directory.resolve(prefix + "-send.json"), 45);
        String action = request.getString("action");
        if (action.equals("done")) break;
        projection.mount(request.getJSONObject("tree"));
        PopupFinalFocusTest.layoutPopupWindow(root, projection);
        root.getViewTreeObserver().dispatchOnGlobalLayout();
        projection.applyCommands(request.getJSONArray("commands"));
        var editor = (ReactEditText) root.findViewById(request.getInt("editor"));
        JSONArray rows = request.getJSONArray("rows");
        layoutRows(root, rows, request.getBoolean("rtl"));
        int before = focusTag(decor);
        var mouseInput = new JSONArray();
        int hit = View.NO_ID;
        JSONObject dispatched = null;
        switch (action) {
          case "focus" -> assertTrue(editor.hasFocus() || editor.requestFocus());
          case "mouse-down", "mouse-up" -> {
            boolean down = action.equals("mouse-down");
            if (down) mouseDown = SystemClock.uptimeMillis();
            hit = PopupFinalFocusTest.mouse(window, root, PopupFinalFocusTest.centerInWindow(editor),
                down ? MotionEvent.ACTION_DOWN : MotionEvent.ACTION_UP, mouseDown, mouseInput, 0);
          }
          case "position-caret" -> editor.setSelection(request.getInt("caret"));
          case "down", "up" -> {
            if (action.equals("down")) {
              String name = request.getString("key");
              if (name.startsWith("Shift+")) {
                heldModifier = key("Shift");
                dispatch(window, heldModifier);
              }
              held = key(name);
            }
            var event = action.equals("down") ? held : KeyEvent.changeAction(held, KeyEvent.ACTION_UP);
            dispatched = new JSONObject().put("action", event.getAction()).put("code", event.getKeyCode())
                .put("source", event.getSource()).put("modifiers", event.getMetaState());
            dispatch(window, event);
            if (action.equals("up")) {
              held = null;
              if (heldModifier != null) {
                dispatch(window, KeyEvent.changeAction(heldModifier, KeyEvent.ACTION_UP));
                heldModifier = null;
              }
            }
          }
          case "settle" -> {}
          default -> throw new AssertionError(action);
        }
        shadowOf(Looper.getMainLooper()).idle();
        var result = new JSONObject().put("before", before).put("focus", focusTag(decor))
            .put("events", PopupFinalFocusTest.collectEvents(true)).put("dispatched", dispatched)
            .put("hit", hit).put("mouseInput", mouseInput)
            .put("editorWindowFocus", editor.hasWindowFocus())
            .put("stateDescription", editor.getStateDescription())
            .put("text", editor.getText().toString())
            .put("selection", new JSONArray().put(editor.getSelectionStart()).put(editor.getSelectionEnd()));
        var identities = new JSONObject();
        JSONArray tags = request.getJSONArray("observe");
        for (int i = 0; i < tags.length(); i++) {
          int tag = tags.getInt(i);
          View view = root.findViewById(tag);
          if (view == null) continue;
          Object nativeId = view.getTag(com.facebook.react.R.id.view_tag_native_id);
          Object role = view.getTag(com.facebook.react.R.id.role);
          var position = new int[2];
          view.getLocationInWindow(position);
          identities.put(String.valueOf(tag), new JSONObject().put("nativeID", nativeId)
              .put("resolves", nativeId instanceof String name && ReactFindViewUtil.findView(root, name) == view)
              .put("role", role == null ? "" : role.toString())
              .put("parent", view.getParent() instanceof View parent ? parent.getId() : View.NO_ID)
              .put("shown", view.isShown()).put("x", position[0]).put("y", position[1]));
        }
        result.put("identities", identities);
        ToolbarFocusTest.write(directory.resolve(prefix + "-receive.json"), result);
      }
    }
  }

  private static int focusTag(View window) {
    View focused = window.findFocus();
    return focused == null ? View.NO_ID : focused.getId();
  }

  private static void dispatch(Object window, KeyEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }

  private static void layoutRows(View root, JSONArray rows, boolean rtl) throws Exception {
    for (int i = 0; i < rows.length(); i++) {
      ViewGroup row = root.findViewById(rows.getInt(i));
      if (row == null) continue;
      int count = row.getChildCount();
      for (int index = 0; index < count; index++) {
        View cell = row.getChildAt(index);
        int column = rtl ? count - index - 1 : index;
        cell.measure(View.MeasureSpec.makeMeasureSpec(48, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(48, View.MeasureSpec.EXACTLY));
        cell.layout(column * 48, 0, (column + 1) * 48, 48);
      }
    }
  }

  private static KeyEvent key(String name) {
    int code = switch (name) {
      case "ArrowUp" -> KeyEvent.KEYCODE_DPAD_UP;
      case "Shift+ArrowDown", "ArrowDown" -> KeyEvent.KEYCODE_DPAD_DOWN;
      case "Shift+ArrowLeft", "ArrowLeft" -> KeyEvent.KEYCODE_DPAD_LEFT;
      case "ArrowRight" -> KeyEvent.KEYCODE_DPAD_RIGHT;
      case "Shift" -> KeyEvent.KEYCODE_SHIFT_LEFT;
      case "Home" -> KeyEvent.KEYCODE_MOVE_HOME;
      case "End" -> KeyEvent.KEYCODE_MOVE_END;
      case "a" -> KeyEvent.KEYCODE_A;
      case "b" -> KeyEvent.KEYCODE_B;
      case "c" -> KeyEvent.KEYCODE_C;
      case "n" -> KeyEvent.KEYCODE_N;
      case "e" -> KeyEvent.KEYCODE_E;
      case "w" -> KeyEvent.KEYCODE_W;
      case " " -> KeyEvent.KEYCODE_SPACE;
      default -> throw new AssertionError(name);
    };
    int modifiers = name.startsWith("Shift") ? KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON : 0;
    long time = SystemClock.uptimeMillis();
    return new KeyEvent(time, time, KeyEvent.ACTION_DOWN, code, 0, modifiers,
        KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD);
  }
}
