package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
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
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.widget.FrameLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.textinput.ReactEditText;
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
})
public class PopupImeReopenWindowTest {
  public static class DismissActivity extends ToastFocusWindowTest.KeyboardActivity {
    boolean consumeEscape;

    @Override public boolean onKeyDown(int code, KeyEvent event) {
      return super.onKeyDown(code, event) || (consumeEscape && code == KeyEvent.KEYCODE_ESCAPE);
    }

    @Override public boolean onKeyUp(int code, KeyEvent event) {
      return super.onKeyUp(code, event) || (consumeEscape && code == KeyEvent.KEYCODE_ESCAPE);
    }
  }

  @Test public void replayImeFinishesAndEscapeInTheWindow() throws Exception {
    String exchange = System.getProperty("rnbase.popupImeReopenExchange");
    Assume.assumeNotNull(exchange);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    boolean genericKeys = Boolean.getBoolean("rnbase.popupImeReopenGenericKeys");
    boolean imperative = Boolean.parseBoolean(System.getProperty("rnbase.popupImeReopenImperative", "true"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return genericKeys; }
      @Override public boolean enableImperativeFocus() { return imperative; }
      @Override public boolean enableImperativeEvents() { return imperative; }
    });
    Path directory = Path.of(exchange);
    var plan = ToolbarFocusTest.read(directory.resolve("ime-scenarios.json"), 150);
    var scenarios = plan.getJSONArray("ids");
    for (int index = 0; index < scenarios.length(); index++) {
      replay(directory, scenarios.getString(index), genericKeys, plan.optBoolean("waitForWindow"),
          plan.optBoolean("traceDismiss"));
    }
  }

  private static void replay(Path directory, String id, boolean genericKeys, boolean waitForWindow,
      boolean traceDismiss) throws Exception {
    Class<? extends Activity> activityClass = traceDismiss ? DismissActivity.class : Activity.class;
    try (var controller = Robolectric.buildActivity(activityClass)) {
      Activity activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
        // Stock ScrollView may consult Fabric during the editor's focus search.
        @Override public UIManager getFabricUIManager() { return null; }
      };
      var context = new ThemedReactContext(react, activity, "PopupImeReopen", 1);
      boolean pointerEvents = Boolean.parseBoolean(System.getProperty("rnbase.popupImeReopenPointerEvents", "true"));
      var root = PopupFinalFocusTest.inputRoot(context, genericKeys, pointerEvents);
      var windowStages = new JSONArray[1];
      var windowHost = new FrameLayout(activity) {
        @Override public boolean dispatchKeyEventPreIme(KeyEvent event) {
          JSONObject sample = keyObservation("pre-ime", event, findFocus());
          boolean handled = super.dispatchKeyEventPreIme(event);
          recordStage(windowStages[0], sample, handled, findFocus());
          return handled;
        }

        @Override public boolean dispatchKeyEvent(KeyEvent event) {
          JSONObject sample = keyObservation("post-ime", event, findFocus());
          boolean handled = super.dispatchKeyEvent(event);
          recordStage(windowStages[0], sample, handled, findFocus());
          return handled;
        }
      };
      windowHost.addView(root);
      activity.setContentView(windowHost);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      assertTrue(decor.hasWindowFocus());
      var projection = new ToolbarFocusTest.Projection(context, root, true, true);
      ReactEditText composingEditor = null;
      InputConnection connection = null;
      KeyEvent held = null;
      long mouseDown = 0;
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
      if (waitForWindow) {
        ToolbarFocusTest.write(directory.resolve(id + "-ready.json"), new JSONObject());
      }

      for (int index = 0; ; index++) {
        String packet = id + "-" + index;
        JSONObject request = ToolbarFocusTest.read(directory.resolve(packet + "-send.json"), 90);
        String action = request.getString("action");
        if (action.equals("done")) break;
        if (activity instanceof DismissActivity observer) {
          observer.consumeEscape = request.optBoolean("consume");
        }
        windowStages[0] = new JSONArray();
        projection.mount(request.getJSONObject("tree"));
        if (request.has("popup")) {
          // The projection uses View managers; apply the Yoga visibility of retained hosts.
          for (var entry : projection.previous.entrySet()) {
            View host = projection.mounted.get(entry.getKey());
            host.setVisibility(entry.getValue().optString("display").equals("none") ? View.GONE : View.VISIBLE);
          }
        }
        PopupFinalFocusTest.layoutPopupWindow(root, projection);
        projection.applyCommands(request.getJSONArray("commands"));
        View editorView = root.findViewById(request.optInt("editor", View.NO_ID));
        ReactEditText currentEditor = editorView instanceof ReactEditText input ? input : null;
        var before = editorState(currentEditor);
        var inputAction = new JSONObject();
        switch (action) {
          case "mouse-down", "mouse-up" -> {
            View target = root.findViewById(request.getInt("target"));
            assertNotNull(target);
            boolean down = action.equals("mouse-down");
            if (down) mouseDown = SystemClock.uptimeMillis();
            var contact = new JSONArray();
            int hit = PopupFinalFocusTest.mouse(window, root, PopupFinalFocusTest.centerInWindow(target),
                down ? MotionEvent.ACTION_DOWN : MotionEvent.ACTION_UP, mouseDown, contact, 0);
            inputAction.put("hit", hit).put("mouse", contact);
          }
          case "focus" -> {
            assertNotNull(currentEditor);
            currentEditor.requestFocusFromJS();
            assertEquals(currentEditor, root.findFocus());
          }
          case "focus-host" -> {
            View target = root.findViewById(request.getInt("target"));
            assertNotNull(target);
            if (traceDismiss) ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode",
                ClassParameter.from(boolean.class, false));
            assertTrue(target.requestFocus());
            assertEquals(target, root.findFocus());
          }
          case "focus-none" -> {
            ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode",
                ClassParameter.from(boolean.class, true));
            View focused = decor.findFocus();
            if (focused != null) focused.clearFocus();
            assertEquals(null, decor.findFocus());
          }
          case "compose" -> {
            assertNotNull(currentEditor);
            assertEquals(currentEditor, root.findFocus());
            composingEditor = currentEditor;
            connection = composingEditor.onCreateInputConnection(new EditorInfo());
            assertNotNull(connection);
            inputAction.put("accepted", connection.setComposingText("あ", 1));
          }
          case "finish" -> {
            assertNotNull(connection);
            inputAction.put("accepted", connection.finishComposingText());
          }
          case "down", "up" -> {
            if (action.equals("down")) {
              long now = SystemClock.uptimeMillis();
              boolean tab = request.optBoolean("tab");
              int meta = request.optBoolean("shift") ? KeyEvent.META_SHIFT_ON : 0;
              int code = request.optInt("code", tab ? KeyEvent.KEYCODE_TAB : KeyEvent.KEYCODE_ESCAPE);
              held = new KeyEvent(now, now, KeyEvent.ACTION_DOWN,
                  code, 0, meta, 7, 0, 0, InputDevice.SOURCE_KEYBOARD);
            }
            assertNotNull(held);
            KeyEvent event = action.equals("down") ? held : KeyEvent.changeAction(held, KeyEvent.ACTION_UP);
            if (request.optBoolean("canceled")) {
              event = KeyEvent.changeFlags(event, event.getFlags() | KeyEvent.FLAG_CANCELED);
            }
            inputAction.put("downTime", event.getDownTime()).put("device", event.getDeviceId());
            if (traceDismiss) inputAction.put("flags", event.getFlags());
            ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent",
                ClassParameter.from(InputEvent.class, event));
            if (action.equals("up")) held = null;
          }
          case "settle" -> {}
          default -> throw new AssertionError(action);
        }
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(20));
        View popup = root.findViewById(request.optInt("popup", View.NO_ID));
        JSONObject result = new JSONObject()
            .put("before", before)
            .put("editor", editorState(currentEditor))
            .put("originalEditor", editorState(composingEditor))
            .put("focus", tag(root.findFocus()))
            .put("focusIdentity", root.findFocus() == null ? 0 : System.identityHashCode(root.findFocus()))
            .put("windowFocused", decor.hasWindowFocus())
            .put("popupIdentity", popup == null ? 0 : System.identityHashCode(popup))
            .put("popupAttached", popup != null && popup.isAttachedToWindow())
            .put("popupShown", popup != null && popup.isAttachedToWindow() && popup.isShown())
            .put("genericKeys", genericKeys)
            .put("pointerEvents", pointerEvents)
            .put("imperativeFocus", ReactNativeFeatureFlags.enableImperativeFocus())
            .put("imperativeEvents", ReactNativeFeatureFlags.enableImperativeEvents())
            .put("inputAction", inputAction)
            .put("windowStages", windowStages[0])
            .put("events", PopupFinalFocusTest.collectEvents(false));
        if (activity instanceof ToastFocusWindowTest.KeyboardActivity keyboard) {
          result.put("downstream", keyboard.takeDelegatedKeys());
          result.put("decorFocus", tag(decor.findFocus()));
        }
        ToolbarFocusTest.write(directory.resolve(packet + "-receive.json"), result);
      }
    }
  }

  private static JSONObject editorState(ReactEditText input) throws org.json.JSONException {
    var state = new JSONObject();
    if (input == null) return state;
    return state.put("tag", input.getId()).put("identity", System.identityHashCode(input))
        .put("attached", input.isAttachedToWindow()).put("focused", input.isFocused())
        .put("text", input.getText().toString()).put("mark", mark(input));
  }

  private static JSONArray mark(View input) {
    if (!(input instanceof ReactEditText editor)) return new JSONArray().put(-1).put(-1);
    return new JSONArray().put(BaseInputConnection.getComposingSpanStart(editor.getText()))
        .put(BaseInputConnection.getComposingSpanEnd(editor.getText()));
  }

  private static int tag(View view) {
    return view == null ? View.NO_ID : view.getId();
  }

  private static JSONObject keyObservation(String stage, KeyEvent event, View focus) {
    try {
      String action = event.getAction() == KeyEvent.ACTION_DOWN ? "ACTION_DOWN" : "ACTION_UP";
      return new JSONObject().put("stage", stage).put("action", action)
          .put("device", event.getDeviceId()).put("source", event.getSource()).put("flags", event.getFlags())
          .put("downTime", event.getDownTime()).put("repeat", event.getRepeatCount())
          .put("scanCode", event.getScanCode()).put("focusBefore", tag(focus)).put("mark", mark(focus));
    } catch (org.json.JSONException error) {
      throw new AssertionError(error);
    }
  }

  private static void recordStage(JSONArray stages, JSONObject sample, boolean handled, View focus) {
    try {
      stages.put(sample.put("handled", handled).put("focusAfter", tag(focus)));
    } catch (org.json.JSONException error) {
      throw new AssertionError(error);
    }
  }
}
