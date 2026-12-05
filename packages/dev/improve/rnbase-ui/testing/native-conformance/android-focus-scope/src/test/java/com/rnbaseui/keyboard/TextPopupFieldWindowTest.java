package com.rnbaseui.keyboard;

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
import android.view.ViewGroup;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import com.facebook.react.ReactRootView;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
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
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class,
})
public class TextPopupFieldWindowTest {
  @Test public void dispatchFieldInputInTheActivity() throws Exception {
    String directory = System.getProperty("rnbase.textPopupFieldExchange");
    Assume.assumeNotNull(directory);
    Path exchange = Path.of(directory);
    boolean defaultGenericKeys = Boolean.parseBoolean(System.getProperty("rnbase.textPopupFieldGenericKeys", "true"));
    var manifest = ToolbarFocusTest.read(exchange.resolve("scenarios.json"), 150);
    JSONArray scenarios = manifest.getJSONArray("ids");
    var keyProfiles = manifest.optJSONObject("genericKeys");
    ReactFeatureFlags.dispatchPointerEvents = true;
    try {
      for (int index = 0; index < scenarios.length(); index++) {
        String id = scenarios.getString(index);
        boolean genericKeys = keyProfiles == null ? defaultGenericKeys : keyProfiles.optBoolean(id, defaultGenericKeys);
        ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
        ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
          @Override public boolean enableKeyEvents() { return genericKeys; }
          @Override public boolean enableImperativeFocus() { return true; }
          @Override public boolean enableImperativeEvents() { return true; }
        });
        replay(exchange, id, genericKeys);
      }
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = false;
    }
  }

  private static void replay(Path exchange, String id, boolean genericKeys) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      var activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "TextPopupField", 1);
      var root = PopupFinalFocusTest.inputRoot(context, genericKeys);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new ToolbarFocusTest.Projection(context, root, true);
      PopupFinalFocusTest.collectEvents(true);
      KeyEvent pressed = null;
      View mouseTarget = null;
      long mouseDown = 0;
      ReactEditText composingEditor = null;
      InputConnection composition = null;
      for (int index = 0; ; index++) {
        String packet = id + "-" + index;
        var request = ToolbarFocusTest.read(exchange.resolve(packet + "-send.json"), index == 0 ? 150 : 45);
        String action = request.optString("action");
        if (action.equals("done")) return;
        projection.mount(request.getJSONObject("tree"));
        for (var entry : projection.previous.entrySet()) {
          View view = projection.mounted.get(entry.getKey());
          if (view.isAttachedToWindow()) {
            view.setVisibility(entry.getValue().optString("display").equals("none") ? View.GONE : View.VISIBLE);
          }
        }
        layout(root, 0);
        shadowOf(Looper.getMainLooper()).idle();
        var mountEvents = PopupFinalFocusTest.collectEvents(true);
        int beforeCommands = tag(decor.findFocus());
        projection.applyCommands(request.getJSONArray("commands"));
        int beforeInput = tag(decor.findFocus());
        View target = root.findViewById(request.optInt("target", View.NO_ID));
        switch (action) {
          case "focus" -> {
            assertNotNull(packet + " focus target", target);
            target.requestFocus();
          }
          case "mouse-down" -> {
            assertNotNull(packet + " pointer target", target);
            assertTrue(packet + " pointer target visible", target.isShown());
            mouseTarget = target;
            mouseDown = SystemClock.uptimeMillis();
            PopupFinalFocusTest.pointer(window, target, MotionEvent.ACTION_DOWN, mouseDown, MotionEvent.TOOL_TYPE_MOUSE);
          }
          case "mouse-up" -> {
            assertNotNull(packet + " preceding mouse press", mouseTarget);
            PopupFinalFocusTest.pointer(window, mouseTarget, MotionEvent.ACTION_UP, mouseDown, MotionEvent.TOOL_TYPE_MOUSE);
            mouseTarget = null;
          }
          case "key-down" -> {
            long time = SystemClock.uptimeMillis();
            pressed = new KeyEvent(time, time, KeyEvent.ACTION_DOWN, keyCode(request.getString("key")),
                0, 0, KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD);
            dispatch(window, pressed);
          }
          case "key-up" -> {
            assertNotNull(packet + " preceding key press", pressed);
            dispatch(window, KeyEvent.changeAction(pressed, KeyEvent.ACTION_UP));
            pressed = null;
          }
          case "text", "replace-text" -> {
            assertTrue(packet + " focused editor", decor.findFocus() instanceof ReactEditText);
            var editor = (ReactEditText) decor.findFocus();
            var connection = editor.onCreateInputConnection(new EditorInfo());
            assertNotNull(packet + " input connection", connection);
            if (action.equals("replace-text")) {
              assertTrue(connection.setSelection(0, editor.length()));
            }
            assertTrue(connection.commitText(request.getString("text"), 1));
          }
          case "compose-region", "compose-text", "finish-composition" -> {
            assertTrue(packet + " focused editor", decor.findFocus() instanceof ReactEditText);
            var editor = (ReactEditText) decor.findFocus();
            if (composingEditor != editor) {
              composingEditor = editor;
              composition = editor.onCreateInputConnection(new EditorInfo());
            }
            assertNotNull(packet + " input connection", composition);
            if (action.equals("compose-region")) {
              assertTrue(composition.setComposingRegion(0, editor.length()));
            } else if (action.equals("compose-text")) {
              assertTrue(composition.setComposingText(request.getString("text"), 1));
            } else {
              assertTrue(composition.finishComposingText());
            }
          }
          case "" -> {}
          default -> throw new AssertionError(packet + " unknown action " + action);
        }
        shadowOf(Looper.getMainLooper()).idle();
        assertTrue(packet + " window currently focused", decor.hasWindowFocus());
        assertSame(packet + " focus queried through the window", activity.getWindow().getCurrentFocus(), decor.findFocus());
        var events = new JSONArray();
        for (int eventIndex = 0; eventIndex < mountEvents.length(); eventIndex++) {
          var event = mountEvents.getJSONObject(eventIndex);
          // Projection initializes ReactEditText with setText. Fabric applies initial text as state
          // and suppresses the TextWatcher for that update.
          if (event.getString("type").equals("topChange")) event.put("projectedInitialText", true);
          events.put(event);
        }
        boolean traceComposition = request.optBoolean("traceComposition");
        // Keep the newest coalescible edit per input transaction, as Fabric does.
        var delivered = PopupFinalFocusTest.collectEvents(true,
            id.startsWith("autocomplete-348") || request.optBoolean("coalesceTextChanges"));
        for (int eventIndex = 0; eventIndex < delivered.length(); eventIndex++) {
          events.put(delivered.getJSONObject(eventIndex));
        }
        var result = ToolbarFocusTest.result(decor)
            .put("beforeCommands", beforeCommands).put("beforeInput", beforeInput).put("events", events)
            .put("genericKeys", ReactNativeFeatureFlags.enableKeyEvents());
        View editor = root.findViewById(request.optInt("input", View.NO_ID));
        if (editor instanceof ReactEditText input) {
          result.put("text", input.getText().toString());
          if (traceComposition) {
            result.put("composingSpan", new JSONArray()
                .put(BaseInputConnection.getComposingSpanStart(input.getText()))
                .put(BaseInputConnection.getComposingSpanEnd(input.getText())));
          }
        }
        View list = root.findViewById(request.optInt("list", View.NO_ID));
        result.put("listVisible", list != null && list.isAttachedToWindow() && list.isShown());
        if (request.has("observe")) {
          int tag = request.getInt("observe");
          View observed = root.findViewById(tag);
          assertNotNull(packet + " observed view", observed);
          assertTrue(packet + " observed view is mounted in the window", observed.isAttachedToWindow());
          var props = projection.previous.get(tag);
          String nativeID = props.getString("nativeID");
          assertSame(packet + " observed native identity", observed, ReactFindViewUtil.findView(root, nativeID));
          result.put("observed", new JSONObject().put("tag", tag).put("className", observed.getClass().getSimpleName())
              .put("focused", observed.isFocused()).put("focusable", observed.isFocusable()).put("nativeID", nativeID)
              .put("genericKeys", ReactNativeFeatureFlags.enableKeyEvents()));
          if (traceComposition) {
            result.getJSONObject("observed").put("visible", observed.isShown())
                .put("accessibilityLabel", observed.createAccessibilityNodeInfo().getContentDescription());
          }
        }
        View popup = root.findViewById(request.optInt("popup", View.NO_ID));
        result.put("popupVisible", popup != null && popup.isAttachedToWindow() && popup.isShown());
        result.put("touchMode", decor.isInTouchMode());
        ToolbarFocusTest.write(exchange.resolve(packet + "-receive.json"), result);
      }
    }
  }

  private static int tag(View view) {
    return view == null ? View.NO_ID : view.getId();
  }

  private static int keyCode(String key) {
    return switch (key) {
      case "ArrowDown" -> KeyEvent.KEYCODE_DPAD_DOWN;
      case "ArrowUp" -> KeyEvent.KEYCODE_DPAD_UP;
      case "Enter" -> KeyEvent.KEYCODE_ENTER;
      case "Escape" -> KeyEvent.KEYCODE_ESCAPE;
      case "Tab" -> KeyEvent.KEYCODE_TAB;
      default -> throw new IllegalArgumentException(key);
    };
  }

  private static int layout(View view, int top) {
    if (view.getVisibility() == View.GONE) return 0;
    if (view instanceof ViewGroup group && group.getChildCount() == 0
        && view instanceof RnbaseHardwareKeyScope) return 0;
    int height = 0;
    if (view instanceof ViewGroup group && !(view instanceof ReactEditText)) {
      for (int index = 0; index < group.getChildCount(); index++) {
        height += layout(group.getChildAt(index), height);
      }
    }
    height = Math.max(48, height);
    if (!(view instanceof ReactRootView)) {
      view.measure(View.MeasureSpec.makeMeasureSpec(240, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
      view.layout(0, top, 240, top + height);
    }
    return height;
  }

  private static void dispatch(Object window, KeyEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }
}
