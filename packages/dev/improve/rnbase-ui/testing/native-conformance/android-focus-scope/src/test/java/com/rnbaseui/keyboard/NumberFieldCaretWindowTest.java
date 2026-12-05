package com.rnbaseui.keyboard;

import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.graphics.PointF;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.ContentInfo;
import android.view.InputEvent;
import android.view.KeyCharacterMap;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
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
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class,
})
public class NumberFieldCaretWindowTest {
  public static class EditorActivity extends Activity {
    final JSONArray keys = new JSONArray();

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
      boolean handled = super.dispatchKeyEvent(event);
      keys.put(new JSONArray().put(event.getAction()).put(event.getKeyCode()).put(event.getSource()).put(handled));
      return handled;
    }
  }

  @Test public void dispatchNumberFieldInputInTheActivity() throws Exception {
    String directory = System.getProperty("rnbase.numberFieldCaretExchange");
    Assume.assumeNotNull(directory);
    Path exchange = Path.of(directory);
    boolean genericKeys = Boolean.getBoolean("rnbase.numberFieldCaretGenericKeys");
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return genericKeys; }
      @Override public boolean enableImperativeFocus() { return true; }
      @Override public boolean enableImperativeEvents() { return true; }
    });
    var config = ToolbarFocusTest.read(exchange.resolve("scenarios.json"), 150);
    JSONArray scenarios = config.getJSONArray("ids");
    ReactFeatureFlags.dispatchPointerEvents = config.optBoolean("pointerEvents", true);
    try {
      for (int index = 0; index < scenarios.length(); index++) {
        replay(exchange, scenarios.getString(index), genericKeys);
      }
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = false;
    }
  }

  private static void replay(Path exchange, String id, boolean genericKeys) throws Exception {
    try (var controller = Robolectric.buildActivity(EditorActivity.class)) {
      var activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "NumberFieldCaret", 1);
      var root = PopupFinalFocusTest.inputRoot(context, genericKeys, ReactFeatureFlags.dispatchPointerEvents);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new ToolbarFocusTest.Projection(context, root, true, true);
      PopupFinalFocusTest.collectEvents(true);

      InputConnection connection = null;
      KeyEvent pressed = null;
      PointF mousePoint = null;
      long mouseDown = 0;
      for (int index = 0; ; index++) {
        String packet = id + "-" + index;
        var request = ToolbarFocusTest.read(exchange.resolve(packet + "-send.json"), index == 0 ? 150 : 45);
        String action = request.optString("action");
        if (action.equals("done")) return;
        projection.update(request.getJSONObject("tree"));
        projection.applyCommands(request.getJSONArray("commands"));
        var editor = (ReactEditText) root.findViewById(request.getInt("input"));
        assertNotNull(packet + " stock editor", editor);
        View target = root.findViewById(request.optInt("target", View.NO_ID));
        int before = decor.findFocus() == null ? View.NO_ID : decor.findFocus().getId();
        int firstKey = activity.keys.length();
        boolean handled = true;
        switch (action) {
          case "focus" -> {
            assertNotNull(packet + " setup focus target", target);
            assertTrue(packet + " setup focus", target.requestFocus());
            JSONArray selection = request.optJSONArray("selection");
            if (selection != null) editor.setSelection(selection.getInt(0), selection.getInt(1));
          }
          case "compose" -> {
            assertSame(packet + " editor owns the IME", editor, decor.findFocus());
            if (connection == null) connection = editor.onCreateInputConnection(new EditorInfo());
            assertNotNull(packet + " stock input connection", connection);
            assertTrue(connection.setComposingText(request.getString("text"), 1));
          }
          case "finish-composition" -> {
            assertNotNull(connection);
            assertTrue(connection.finishComposingText());
          }
          case "replace-text" -> {
            assertNotNull(connection);
            assertTrue(connection.setSelection(0, editor.length()));
            assertTrue(connection.commitText(request.getString("text"), 1));
          }
          case "mouse-down" -> {
            assertNotNull(packet + " pointer target", target);
            assertTrue(packet + " pointer target visible", target.isShown());
            mousePoint = PopupFinalFocusTest.centerInWindow(target);
            mouseDown = SystemClock.uptimeMillis();
            PopupFinalFocusTest.pointer(window, mousePoint, MotionEvent.ACTION_DOWN, mouseDown, MotionEvent.TOOL_TYPE_MOUSE);
          }
          case "mouse-move" -> {
            assertNotNull(packet + " preceding mouse press", mousePoint);
            mousePoint.x += (float) request.getDouble("deltaX") * context.getResources().getDisplayMetrics().density;
            PopupFinalFocusTest.pointer(window, mousePoint, MotionEvent.ACTION_MOVE, mouseDown, MotionEvent.TOOL_TYPE_MOUSE);
          }
          case "mouse-up" -> {
            assertNotNull(packet + " preceding mouse press", mousePoint);
            PopupFinalFocusTest.pointer(window, mousePoint, MotionEvent.ACTION_UP, mouseDown, MotionEvent.TOOL_TYPE_MOUSE);
            mousePoint = null;
          }
          case "key-down" -> {
            long time = SystemClock.uptimeMillis();
            pressed = new KeyEvent(time, time, KeyEvent.ACTION_DOWN, request.getInt("code"),
                0, 0, KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD);
            dispatch(window, pressed);
          }
          case "key-up" -> {
            assertNotNull(packet + " preceding key press", pressed);
            dispatch(window, KeyEvent.changeAction(pressed, KeyEvent.ACTION_UP));
            pressed = null;
          }
          case "wheel" -> handled = wheel(editor, request.getInt("verticalAxis"), request.optString("modifier"));
          case "select-all" -> handled = editor.onTextContextMenuItem(android.R.id.selectAll);
          case "select" -> {
            JSONArray selection = request.getJSONArray("selection");
            editor.setSelection(selection.getInt(0), selection.getInt(1));
          }
          case "paste" -> {
            activity.getSystemService(ClipboardManager.class)
                .setPrimaryClip(ClipData.newPlainText("NumberField", request.getString("text")));
            handled = editor.onTextContextMenuItem(android.R.id.paste);
          }
          case "app-content" -> {
            var clip = ClipData.newPlainText("NumberField", request.getString("text"));
            handled = editor.performReceiveContent(new ContentInfo.Builder(clip, ContentInfo.SOURCE_APP).build()) == null;
          }
          case "ime", "composing", "finish-composing" -> {
            if (connection == null) connection = editor.onCreateInputConnection(new EditorInfo());
            assertNotNull(packet + " stock input connection", connection);
            handled = switch (action) {
              case "ime" -> connection.commitText(request.getString("text"), 1);
              case "composing" -> connection.setComposingText(request.getString("text"), 1);
              default -> connection.finishComposingText();
            };
          }
          case "" -> {}
          default -> throw new AssertionError(packet + " unknown action " + action);
        }
        shadowOf(Looper.getMainLooper()).idle();
        assertTrue(packet + " window focus", decor.hasWindowFocus());
        assertSame(packet + " focus from the Activity window",
            activity.getWindow().getCurrentFocus(), decor.findFocus());
        var reached = new JSONArray();
        for (int key = firstKey; key < activity.keys.length(); key++) reached.put(activity.keys.get(key));
        var focused = decor.findFocus();
        float density = context.getResources().getDisplayMetrics().density;
        var result = new JSONObject()
            .put("before", before)
            .put("focus", focused == null ? View.NO_ID : focused.getId())
            .put("editorClass", editor.getClass().getSimpleName())
            .put("editorIdentity", System.identityHashCode(editor))
            .put("viewportSize", new JSONArray().put(root.getWidth() / density).put(root.getHeight() / density))
            .put("handled", handled)
            .put("contentMimeTypes", editor.getReceiveContentMimeTypes() == null
                ? JSONObject.NULL : new JSONArray(editor.getReceiveContentMimeTypes()))
            .put("text", editor.getText().toString())
            .put("selection", new JSONArray().put(editor.getSelectionStart()).put(editor.getSelectionEnd()))
            .put("composing", new JSONArray().put(BaseInputConnection.getComposingSpanStart(editor.getText()))
                .put(BaseInputConnection.getComposingSpanEnd(editor.getText())))
            .put("activityKeys", reached)
            .put("events", PopupFinalFocusTest.collectEvents(true, true));
        ToolbarFocusTest.write(exchange.resolve(packet + "-receive.json"), result);
      }
    }
  }

  private static boolean wheel(ReactEditText editor, int verticalAxis, String modifier) {
    var pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = MotionEvent.TOOL_TYPE_MOUSE;
    var point = new MotionEvent.PointerCoords();
    point.x = 12;
    point.y = 12;
    point.setAxisValue(MotionEvent.AXIS_VSCROLL, verticalAxis);
    int metaState = switch (modifier) {
      case "" -> 0;
      case "Shift" -> KeyEvent.META_SHIFT_ON;
      case "Control" -> KeyEvent.META_CTRL_ON;
      default -> throw new IllegalArgumentException(modifier);
    };
    long now = SystemClock.uptimeMillis();
    MotionEvent event = MotionEvent.obtain(now, now, MotionEvent.ACTION_SCROLL, 1,
        new MotionEvent.PointerProperties[] {pointer}, new MotionEvent.PointerCoords[] {point},
        metaState, 0, 1, 1, 0, 0, InputDevice.SOURCE_MOUSE, 0);
    try {
      return editor.dispatchGenericMotionEvent(event);
    } finally {
      event.recycle();
    }
  }

  private static void dispatch(Object window, KeyEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }
}
