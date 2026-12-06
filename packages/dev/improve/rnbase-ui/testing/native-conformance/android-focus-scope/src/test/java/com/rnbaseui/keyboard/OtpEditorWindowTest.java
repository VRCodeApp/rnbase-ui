package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.os.Bundle;
import android.os.Looper;
import android.os.SystemClock;
import android.text.SpannableStringBuilder;
import android.view.ContentInfo;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyCharacterMap;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.accessibility.AccessibilityManager;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.InputConnection;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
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
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp-mdpi", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class,
})
public class OtpEditorWindowTest {
  @Test public void exchangePackedOtpEditors() throws Exception {
    String path = System.getProperty("rnbase.otpEditorExchange");
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    boolean genericKeys = Boolean.getBoolean("rnbase.otpEditorGenericKeys");
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return genericKeys; }
      @Override public boolean enableImperativeFocus() { return true; }
      @Override public boolean enableImperativeEvents() { return true; }
    });
    Path directory = Path.of(path);
    JSONArray ids = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 150).getJSONArray("ids");
    ReactFeatureFlags.dispatchPointerEvents = true;
    try {
      for (int index = 0; index < ids.length(); index++) replay(directory, ids.getString(index), genericKeys);
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = false;
    }
  }

  private static void replay(Path directory, String id, boolean genericKeys) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "OTP editor", 1);
      var root = PopupFinalFocusTest.inputRoot(context, genericKeys);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new ToolbarFocusTest.Projection(context, root, true, true);
      ClipboardManager clipboard = activity.getSystemService(ClipboardManager.class);
      AccessibilityManager accessibility = activity.getSystemService(AccessibilityManager.class);
      boolean accessibilityEnabled = accessibility.isEnabled();
      boolean touchExploration = accessibility.isTouchExplorationEnabled();
      boolean accessibilityChanged = false;
      PopupFinalFocusTest.collectEvents(true);
      KeyEvent pressed = null;
      InputConnection imeConnection = null;
      ReactEditText imeEditor = null;
      long pointerDown = 0;
      for (int step = 0; ; step++) {
        String packet = id + "-" + step;
        var request = ToolbarFocusTest.read(directory.resolve(packet + "-send.json"), step == 0 ? 150 : 45);
        String action = request.getString("action");
        if (action.equals("done")) {
          if (accessibilityChanged) {
            shadowOf(accessibility).setTouchExplorationEnabled(touchExploration);
            shadowOf(accessibility).setEnabled(accessibilityEnabled);
          }
          return;
        }

        JSONArray tags = request.getJSONArray("editors");
        projection.mount(request.getJSONObject("tree"));
        PopupFinalFocusTest.layoutPopupWindow(root, projection);
        root.getViewTreeObserver().dispatchOnGlobalLayout();
        root.getViewTreeObserver().dispatchOnPreDraw();
        shadowOf(Looper.getMainLooper()).idle();
        projection.applyCommands(request.getJSONArray("commands"));
        int before = tag(decor.findFocus());
        var result = new JSONObject().put("before", before);
        View observed = request.optBoolean("observeContent") ? decor.findFocus() : null;
        int[] contentSource = { -1 };
        if (observed != null) {
          assertSame(ReactEditText.class, observed.getClass());
          assertEquals(null, observed.getReceiveContentMimeTypes());
          observed.setOnReceiveContentListener(new String[] {"text/plain"}, (view, payload) -> {
            contentSource[0] = payload.getSource();
            return payload;
          });
        }
        switch (action) {
          case "focus" -> {
            View target = root.findViewById(request.getInt("target"));
            assertNotNull(packet, target);
            if (target instanceof ReactEditText editor) editor.requestFocusFromJS();
            else target.requestFocus();
          }
          case "selection" -> {
            var editor = (ReactEditText) root.findViewById(request.getInt("target"));
            assertNotNull(packet, editor);
            int caret = request.getInt("caret");
            editor.setSelection(caret);
          }
          case "probe-accessibility" -> {
            var editor = (ReactEditText) root.findViewById(request.getInt("target"));
            assertNotNull(packet, editor);
            int operation = request.getInt("operation");
            if (operation == AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS) {
              shadowOf(accessibility).setEnabled(true);
              shadowOf(accessibility).setTouchExplorationEnabled(true);
              accessibilityChanged = true;
            }
            var arguments = new Bundle();
            if (operation == AccessibilityNodeInfo.ACTION_SET_TEXT) {
              arguments.putCharSequence(
                  AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, request.getString("text"));
            }
            result.put("accepted", editor.performAccessibilityAction(operation, arguments));
          }
          case "probe-input-connection" -> {
            assertTrue(packet + " has a focused stock editor", decor.findFocus() instanceof ReactEditText);
            var editor = (ReactEditText) decor.findFocus();
            var connection = editor.onCreateInputConnection(new EditorInfo());
            result.put("connection", connection != null).put("accepted",
                connection != null && connection.commitText(request.getString("text"), 1));
          }
          case "clipboard" -> {
            clipboard.setPrimaryClip(ClipData.newPlainText("OTP window fixture", request.getString("text")));
            result.put("clipboardText", clipboard.getPrimaryClip().getItemAt(0).getText());
          }
          case "paste-menu", "paste-shortcut", "receive-app", "accessibility-text", "native-text" -> {
            assertTrue(packet + " has a focused stock editor", decor.findFocus() instanceof ReactEditText);
            var editor = (ReactEditText) decor.findFocus();
            switch (action) {
              case "paste-menu" -> assertTrue(editor.onTextContextMenuItem(android.R.id.paste));
              case "paste-shortcut" -> {
                long time = SystemClock.uptimeMillis();
                var shortcut = new KeyEvent(time, time, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_V, 0,
                    KeyEvent.META_CTRL_ON | KeyEvent.META_CTRL_LEFT_ON, KeyCharacterMap.VIRTUAL_KEYBOARD,
                    0, 0, InputDevice.SOURCE_KEYBOARD);
                assertTrue(decor.dispatchKeyShortcutEvent(shortcut));
              }
              case "receive-app" -> editor.performReceiveContent(new ContentInfo.Builder(
                  ClipData.newPlainText("OTP window fixture", request.getString("text")),
                  ContentInfo.SOURCE_APP).build());
              case "accessibility-text" -> {
                Bundle arguments = new Bundle();
                arguments.putCharSequence(
                    AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, request.getString("text"));
                assertTrue(editor.performAccessibilityAction(AccessibilityNodeInfo.ACTION_SET_TEXT, arguments));
              }
              case "native-text" -> editor.setText(request.getString("text"));
            }
          }
          case "mouse-down", "mouse-up" -> {
            View target = root.findViewById(request.getInt("target"));
            assertNotNull(packet, target);
            assertTrue(packet, target.isShown());
            boolean down = action.equals("mouse-down");
            if (down) pointerDown = SystemClock.uptimeMillis();
            PopupFinalFocusTest.pointer(window, target,
                down ? MotionEvent.ACTION_DOWN : MotionEvent.ACTION_UP, pointerDown, MotionEvent.TOOL_TYPE_MOUSE);
          }
          case "down", "up" -> {
            if (action.equals("down")) {
              long time = SystemClock.uptimeMillis();
              pressed = new KeyEvent(time, time, KeyEvent.ACTION_DOWN, keyCode(request.getString("key")),
                  0, request.optInt("modifiers"), KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0,
                  InputDevice.SOURCE_KEYBOARD);
            }
            assertNotNull(packet, pressed);
            var event = action.equals("down") ? pressed : KeyEvent.changeAction(pressed, KeyEvent.ACTION_UP);
            result.put("key", new JSONObject().put("action", event.getAction()).put("code", event.getKeyCode())
                .put("source", event.getSource()).put("target", before));
            ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
            if (action.equals("up")) pressed = null;
          }
          case "text" -> {
            assertTrue(packet + " has a focused stock editor", decor.findFocus() instanceof ReactEditText);
            var editor = (ReactEditText) decor.findFocus();
            var connection = editor.onCreateInputConnection(new EditorInfo());
            assertNotNull(packet + " editor has an InputConnection", connection);
            assertTrue(connection.commitText(request.getString("text"), 1));
          }
          case "ime-compose", "ime-erase-together", "ime-erase-split", "ime-replace",
              "ime-end", "ime-delete", "ime-empty-commit", "ime-finish" -> {
            if (imeConnection == null) {
              assertTrue(packet + " has a focused stock IME editor", decor.findFocus() instanceof ReactEditText);
              imeEditor = (ReactEditText) decor.findFocus();
              imeConnection = imeEditor.onCreateInputConnection(new EditorInfo());
              assertNotNull(packet + " retains its stock InputConnection", imeConnection);
            }
            switch (action) {
              case "ime-compose" -> assertTrue(imeConnection.setComposingText(request.getString("text"), 1));
              case "ime-erase-together", "ime-erase-split", "ime-replace" -> {
                assertTrue(imeConnection.beginBatchEdit());
                if (action.equals("ime-replace")) {
                  assertTrue(imeConnection.replaceText(0, imeEditor.length(), new SpannableStringBuilder(""), 1, null));
                } else {
                  assertTrue(imeConnection.setComposingText("", 1));
                }
                assertTrue(imeConnection.finishComposingText());
                if (action.equals("ime-erase-together")) imeConnection.endBatchEdit();
              }
              case "ime-end" -> imeConnection.endBatchEdit();
              case "ime-delete" -> assertTrue(imeConnection.deleteSurroundingText(1, 0));
              case "ime-empty-commit" -> assertTrue(imeConnection.commitText("", 1));
              case "ime-finish" -> assertTrue(imeConnection.finishComposingText());
            }
          }
          case "settle" -> {}
          default -> throw new AssertionError(packet + ": " + action);
        }
        shadowOf(Looper.getMainLooper()).idle();
        if (observed != null) {
          observed.setOnReceiveContentListener(null, null);
          result.put("contentSource", contentSource[0]);
        }
        assertTrue(packet, decor.hasWindowFocus());
        assertSame(packet, decor.findFocus(), activity.getWindow().getCurrentFocus());
        var delivered = PopupFinalFocusTest.collectEvents(true, true);
        var editors = new JSONObject();
        for (int index = 0; index < tags.length(); index++) {
          int tag = tags.getInt(index);
          var editor = (ReactEditText) root.findViewById(tag);
          if (editor == null) continue;
          assertSame(ReactEditText.class, editor.getClass());
          var state = new JSONObject().put("text", editor.getText().toString())
              .put("identity", System.identityHashCode(editor))
              .put("selection", new JSONArray().put(editor.getSelectionStart()).put(editor.getSelectionEnd()))
              .put("composingSpan", new JSONArray()
                  .put(BaseInputConnection.getComposingSpanStart(editor.getText()))
                  .put(BaseInputConnection.getComposingSpanEnd(editor.getText())))
              .put("enabled", editor.isEnabled()).put("hasKeyListener", editor.getKeyListener() != null)
              .put("receivesContent", editor.getReceiveContentMimeTypes() != null);
          if (request.optBoolean("observeAccessibility")) {
            var node = editor.createAccessibilityNodeInfo();
            var actions = new JSONArray();
            for (var operation : node.getActionList()) actions.put(operation.getId());
            state.put("accessibility", new JSONObject()
                .put("enabled", node.isEnabled()).put("focusable", node.isFocusable())
                .put("focused", node.isFocused()).put("accessibilityFocused", node.isAccessibilityFocused())
                .put("editable", node.isEditable()).put("name", node.getContentDescription())
                .put("text", node.getText()).put("actions", actions));
          }
          editors.put(String.valueOf(tag), state);
        }
        var forward = new JSONArray();
        for (View item : root.getFocusables(View.FOCUS_FORWARD)) forward.put(item.getId());
        ToolbarFocusTest.write(directory.resolve(packet + "-receive.json"),
            result.put("focus", tag(decor.findFocus())).put("events", delivered)
                .put("editors", editors).put("forward", forward));
      }
    }
  }

  private static int tag(View view) {
    return view == null ? View.NO_ID : view.getId();
  }

  private static int keyCode(String key) {
    return switch (key) {
      case "ArrowUp" -> KeyEvent.KEYCODE_DPAD_UP;
      case "ArrowDown" -> KeyEvent.KEYCODE_DPAD_DOWN;
      case "ArrowRight" -> KeyEvent.KEYCODE_DPAD_RIGHT;
      case "Home" -> KeyEvent.KEYCODE_MOVE_HOME;
      case "End" -> KeyEvent.KEYCODE_MOVE_END;
      case "Backspace" -> KeyEvent.KEYCODE_DEL;
      case "Delete" -> KeyEvent.KEYCODE_FORWARD_DEL;
      case "Tab" -> KeyEvent.KEYCODE_TAB;
      case "Enter" -> KeyEvent.KEYCODE_ENTER;
      case "1" -> KeyEvent.KEYCODE_1;
      case "8" -> KeyEvent.KEYCODE_8;
      case "9" -> KeyEvent.KEYCODE_9;
      default -> throw new IllegalArgumentException(key);
    };
  }
}
