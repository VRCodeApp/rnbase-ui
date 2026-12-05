package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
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
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.scroll.ReactHorizontalScrollView;
import com.facebook.react.views.scroll.ReactScrollView;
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
public class DialogScrollTrapWindowTest {
  @Test public void dispatchTabInTheActivity() throws Exception {
    String directory = System.getProperty("rnbase.dialogScrollTrapExchange");
    Assume.assumeNotNull(directory);
    Path exchange = Path.of(directory);
    JSONArray cases = ToolbarFocusTest.read(exchange.resolve("scenarios.json"), 180).getJSONArray("ids");
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    assertFalse(ReactNativeFeatureFlags.enableKeyEvents());
    assertFalse(ReactNativeFeatureFlags.enableImperativeFocus());
    for (int i = 0; i < cases.length(); i++) replay(exchange, cases.getString(i));
  }

  private static void replay(Path exchange, String id) throws Exception {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Activity activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var bridge = new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
        // The committed hosts are already mounted. There is no in-process Fabric shadow tree
        // to search for clipped descendants when stock Android delegates a Tab.
        @Override public UIManager getFabricUIManager() { return null; }
      };
      var context = new ThemedReactContext(bridge, activity, "DialogScrollTrap", 1);
      var root = PopupFinalFocusTest.inputRoot(context, false);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new ToolbarFocusTest.Projection(context, root, true);
      PopupFinalFocusTest.collectEvents(true);
      KeyEvent held = null;
      boolean trapDisabled = false;
      for (int index = 0; ; index++) {
        String packet = id + "-" + index;
        var request = ToolbarFocusTest.read(exchange.resolve(packet + "-send.json"), 60);
        String action = request.getString("action");
        if (action.equals("done")) return;

        projection.mount(request.getJSONObject("tree"));
        int contentHeight = request.getInt("height");
        View popup = find(projection, "dialog-popup");
        var viewport = (ReactScrollView) find(projection, "viewport");
        View content = find(projection, "content");
        ReactHorizontalScrollView horizontal = null;
        RnbaseHardwareKeyScope trap = null;
        for (View view : projection.mounted.values()) {
          if (view instanceof ReactHorizontalScrollView scrollView && view.isAttachedToWindow()) horizontal = scrollView;
          if (view instanceof RnbaseHardwareKeyScope scope
              && "trap".equals(projection.previous.get(view.getId()).optString("dialogKeyboardMode"))) trap = scope;
        }
        layout(projection, root, contentHeight);
        JSONArray events = new JSONArray();
        if (action.equals("mount")) {
          assertTrue(find(projection, "outside-before").isFocusable());
          assertTrue(find(projection, "outside-after").isFocusable());
          if (popup != null) {
            assertNotNull("published viewport", viewport);
            assertNotNull("stock inner horizontal viewport", horizontal);
            assertNotNull("published content", content);
            events.put(layoutEvent(viewport)).put(layoutEvent(viewport.getChildAt(0)))
                .put(layoutEvent(horizontal)).put(layoutEvent(horizontal.getChildAt(0)));
          }
        }

        String control = request.optString("control");
        JSONArray commands = request.getJSONArray("commands");
        if (control.equals("no-initial-command")) {
          JSONArray retained = new JSONArray();
          for (int i = 0; i < commands.length(); i++) {
            JSONObject command = commands.getJSONObject(i);
            if (!command.getString("name").equals("focusDialogTarget")) retained.put(command);
          }
          commands = retained;
        }
        projection.applyCommands(commands);
        if (action.equals("down")) {
          if (control.equals("no-tab-scope") && !trapDisabled) {
            assertNotNull("armed boundary", trap);
            assertEquals(popup, decor.findFocus());
            // Disable only traversal policy, preserving the fallback host's acquired focus.
            ReflectionHelpers.setField(trap.dialogKeyboard, "mode", null);
            trapDisabled = true;
          }
          long now = SystemClock.uptimeMillis();
          int modifiers = request.getBoolean("shiftKey")
              ? KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON : 0;
          held = new KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_TAB, 0,
              modifiers, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
          dispatch(window, held);
        } else if (action.equals("up")) {
          assertNotNull(held);
          dispatch(window, KeyEvent.changeAction(held, KeyEvent.ACTION_UP));
          held = null;
        }
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(16));
        assertTrue(decor.hasWindowFocus());
        JSONArray nativeEvents = PopupFinalFocusTest.collectEvents(true);
        for (int i = 0; i < nativeEvents.length(); i++) events.put(nativeEvents.get(i));
        View focused = decor.findFocus();
        ToolbarFocusTest.write(exchange.resolve(packet + "-receive.json"), new JSONObject()
            .put("focus", focused == null ? View.NO_ID : focused.getId())
            .put("focusClass", focused == null ? JSONObject.NULL : focused.getClass().getSimpleName())
            .put("insidePopup", inside(popup, focused))
            .put("popupShown", popup != null && popup.isShown())
            .put("viewport", viewport == null ? JSONObject.NULL : size(viewport)
                .put("scrollsDown", viewport.canScrollVertically(1)))
            .put("horizontal", horizontal == null ? JSONObject.NULL : new JSONObject()
                .put("scrollsRight", horizontal.canScrollHorizontally(1)))
            .put("content", content == null ? JSONObject.NULL : size(content))
            .put("events", events));
      }
    }
  }

  private static View find(ToolbarFocusTest.Projection projection, String name) {
    for (var entry : projection.previous.entrySet()) {
      View view = projection.mounted.get(entry.getKey());
      if (view.isAttachedToWindow() && name.equals(entry.getValue().optString("testID"))) return view;
    }
    return null;
  }

  private static void dispatch(Object window, KeyEvent key) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, key));
    shadowOf(Looper.getMainLooper()).idle();
  }

  private static boolean inside(View popup, View focus) {
    if (popup == null) return false;
    for (View view = focus; view != null; view = view.getParent() instanceof View parent ? parent : null) {
      if (view == popup) return true;
    }
    return false;
  }

  private static JSONObject size(View view) throws Exception {
    return new JSONObject().put("width", view.getWidth()).put("height", view.getHeight());
  }

  private static JSONObject layoutEvent(View view) throws Exception {
    return new JSONObject().put("tag", view.getId()).put("type", "topLayout").put("payload",
        new JSONObject().put("layout", size(view).put("x", view.getLeft()).put("y", view.getTop())));
  }

  private static void layout(ToolbarFocusTest.Projection projection, View view, int contentHeight) {
    JSONObject props = projection.previous.get(view.getId());
    String id = props == null ? "" : props.optString("testID");
    int x = 0, y = 0, width = 400, height = 690;
    if (id.equals("outside-before") || id.equals("outside-after")) {
      x = 16;
      y = id.equals("outside-before") ? 24 : 468;
      width = 140;
      height = 48;
    } else if (id.equals("dialog-popup")) {
      x = 48;
      y = 128;
      width = height = 200;
    } else if (id.equals("viewport") || id.equals("scroll-area")) {
      width = height = 200;
    } else if (id.equals("content")) {
      width = 100;
      height = contentHeight;
    } else if (view instanceof ReactHorizontalScrollView
        || view.getParent() instanceof ReactScrollView || view.getParent() instanceof ReactHorizontalScrollView) {
      width = 200;
      height = contentHeight;
    }
    view.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
    view.layout(x, y, x + width, y + height);
    if (view instanceof ViewGroup group) {
      for (int child = 0; child < group.getChildCount(); child++) {
        layout(projection, group.getChildAt(child), contentHeight);
      }
    }
  }
}
