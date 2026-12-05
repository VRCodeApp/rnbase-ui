package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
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
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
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
    PopupFinalFocusTest.MouseCursor.class,
})
public class ContextMenuTabTest {
  @Test public void dispatchesTabsThroughTheWindow() throws Exception {
    String path = System.getProperty("rnbase.contextMenuTabExchange");
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    boolean genericKeys = Boolean.getBoolean("rnbase.contextMenuTabGenericKeys");
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return genericKeys; }
      @Override public boolean enableImperativeFocus() { return true; }
      @Override public boolean enableImperativeEvents() { return true; }
    });
    Path directory = Path.of(path);
    ToolbarFocusTest.write(directory.resolve("android-ready.json"), new JSONObject());
    JSONArray ids = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 120).getJSONArray("ids");
    boolean previous = ReactFeatureFlags.dispatchPointerEvents;
    ReactFeatureFlags.dispatchPointerEvents = true;
    try {
      for (int i = 0; i < ids.length(); i++) replay(directory, ids.getString(i), genericKeys);
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = previous;
    }
  }

  private static void replay(Path directory, String id, boolean genericKeys) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Activity activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var react = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "ContextMenu Tab", 1);
      var root = PopupFinalFocusTest.inputRoot(context, genericKeys);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new PopupListScrollTest.Projection(context, root, true) {
        @Override void layout(View view, int left, int top, int width, int height) throws Exception {
          JSONObject props = previous.get(view.getId());
          if (props.optString("position").equals("absolute")) {
            left = props.optInt("left", 0);
            top = props.optInt("top", 0);
            width = props.optInt("width", width);
            height = props.optInt("height", height);
          }
          super.layout(view, left, top, width, height);
          reportLayout(view);
        }
      };
      var focusChanges = new JSONArray();
      decor.getViewTreeObserver().addOnGlobalFocusChangeListener((from, to) ->
          focusChanges.put(new JSONArray().put(tag(from)).put(tag(to))));
      int recordedChanges = 0;
      PopupFinalFocusTest.collectEvents(true);
      long mouseDown = 0;
      KeyEvent pressed = null;
      for (int step = 0; ; step++) {
        String packet = id + "-" + step;
        JSONObject request = ToolbarFocusTest.read(directory.resolve(packet + "-send.json"), 120);
        JSONObject action = request.getJSONObject("action");
        String name = action.getString("name");
        if (name.equals("done")) return;
        int beforeCommit = tag(decor.findFocus());
        projection.layoutEvents = new JSONArray();
        projection.rejectedCommands = new JSONArray();
        projection.apply(request);
        shadowOf(Looper.getMainLooper()).idle();
        int beforeInput = tag(decor.findFocus());
        int hit = View.NO_ID;
        switch (name) {
          case "focus-editor" -> {
            ReactEditText input = root.findViewById(action.getInt("tag"));
            assertNotNull(input);
            input.requestFocusFromJS();
            assertTrue(input.isFocused());
          }
          case "focus-popup-control" -> {
            ViewGroup popup = root.findViewById(action.getInt("tag"));
            assertNotNull(popup);
            int descendantFocusability = popup.getDescendantFocusability();
            popup.setDescendantFocusability(ViewGroup.FOCUS_BEFORE_DESCENDANTS);
            try {
              assertTrue(popup.requestFocusFromTouch());
            } finally {
              popup.setDescendantFocusability(descendantFocusability);
            }
            assertSame(popup, decor.findFocus());
          }
          case "key-down" -> {
            long now = SystemClock.uptimeMillis();
            int modifiers = action.getBoolean("backward") ? KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON : 0;
            pressed = new KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_TAB, 0,
                modifiers, -1, 0, 0, InputDevice.SOURCE_KEYBOARD);
            dispatch(window, pressed);
          }
          case "key-up" -> {
            assertNotNull(pressed);
            dispatch(window, KeyEvent.changeAction(pressed, KeyEvent.ACTION_UP));
          }
          case "mouse-down", "mouse-up" -> {
            boolean down = name.equals("mouse-down");
            if (down) mouseDown = SystemClock.uptimeMillis();
            JSONArray point = action.getJSONArray("point");
            float x = (float) point.getDouble(0);
            float y = (float) point.getDouble(1);
            hit = TouchTargetHelper.findTargetTagForTouch(x, y, root);
            int[] origin = new int[2];
            root.getLocationInWindow(origin);
            dispatch(window, secondaryMouse(down, mouseDown, x + origin[0], y + origin[1]));
          }
          case "settle" -> shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(20));
          default -> throw new AssertionError(name);
        }
        shadowOf(Looper.getMainLooper()).idle();
        assertTrue(decor.hasWindowFocus());
        View focused = decor.findFocus();
        assertSame(packet, focused, root.findFocus());
        if (focused != null) assertSame(packet, projection.mounted.get(focused.getId()), focused);
        JSONObject focusedProps = focused == null ? new JSONObject() : projection.previous.get(focused.getId());
        var changes = new JSONArray();
        while (recordedChanges < focusChanges.length()) changes.put(focusChanges.get(recordedChanges++));
        JSONObject reading = projection.result(hit, false, true)
            .put("windowFocus", decor.hasWindowFocus()).put("genericKeys", genericKeys)
            .put("touchMode", decor.isInTouchMode())
            .put("focusBeforeCommit", beforeCommit).put("focusBeforeInput", beforeInput)
            .put("focusClass", focused == null ? "" : focused.getClass().getSimpleName())
            .put("focusTestID", focusedProps.optString("testID"))
            .put("focusAccessibility", focusedProps.optString("importantForAccessibility"))
            .put("focusIdentity", System.identityHashCode(focused)).put("focusChanges", changes);
        ToolbarFocusTest.write(directory.resolve(packet + "-receive.json"), reading);
      }
    }
  }

  private static int tag(View view) {
    return view == null ? View.NO_ID : view.getId();
  }

  private static void dispatch(Object window, InputEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
  }

  private static MotionEvent secondaryMouse(boolean down, long downTime, float x, float y) {
    var pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = MotionEvent.TOOL_TYPE_MOUSE;
    var position = new MotionEvent.PointerCoords();
    position.x = x;
    position.y = y;
    position.pressure = down ? 1 : 0;
    return MotionEvent.obtain(downTime, SystemClock.uptimeMillis(), down ? MotionEvent.ACTION_DOWN : MotionEvent.ACTION_UP,
        1, new MotionEvent.PointerProperties[]{pointer}, new MotionEvent.PointerCoords[]{position},
        0, down ? MotionEvent.BUTTON_SECONDARY : 0, 1, 1, 0, 0, InputDevice.SOURCE_MOUSE, 0);
  }
}
