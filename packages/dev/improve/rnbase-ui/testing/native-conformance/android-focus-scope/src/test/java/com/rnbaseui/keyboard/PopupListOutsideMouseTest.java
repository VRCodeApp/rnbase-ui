package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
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
import android.view.inputmethod.EditorInfo;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
import com.facebook.react.views.scroll.ReactScrollView;
import com.facebook.react.views.text.ReactTextView;
import com.facebook.react.views.textinput.ReactEditText;
import java.nio.file.Path;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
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
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class,
})
public class PopupListOutsideMouseTest {
  @Test public void dispatchesCoordinateMouseClicksThroughTheActivity() throws Exception {
    exchange("rnbase.popupOutsideMouseExchange");
  }

  @Test @GraphicsMode(GraphicsMode.Mode.NATIVE)
  public void measuresSelectTextAlignmentThroughTheActivity() throws Exception {
    exchange("rnbase.selectTextAlignmentExchange");
  }

  private static void exchange(String property) throws Exception {
    String path = System.getProperty(property);
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    assertFalse(ReactNativeFeatureFlags.enableKeyEvents());
    assertFalse(ReactNativeFeatureFlags.enableImperativeEvents());
    assertFalse(ReactNativeFeatureFlags.enableImperativeFocus());
    Path directory = Path.of(path);
    ToolbarFocusTest.write(directory.resolve("android-ready.json"), new JSONObject());
    var manifest = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 180);
    JSONArray ids = manifest.getJSONArray("ids");
    boolean pointerEvents = manifest.optBoolean("pointerEvents", true);
    boolean previous = ReactFeatureFlags.dispatchPointerEvents;
    // W3C pointer delivery is the same explicit setting used by the event exchange.
    ReactFeatureFlags.dispatchPointerEvents = pointerEvents;
    try {
      for (int i = 0; i < ids.length(); i++) replay(directory, ids.getString(i), pointerEvents);
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = previous;
    }
  }

  private static void replay(Path directory, String id, boolean pointerEvents) throws Exception {
    boolean selectAlignment = id.startsWith("select-popup-alignment-");
    boolean pageScroll = id.startsWith("menu-page-scroll-");
    boolean comboboxRelease = id.startsWith("combobox-7793-") || id.startsWith("combobox-trigger-");
    boolean heldMenuDialog = id.startsWith("menu-held-dialog-");
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Activity activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var react = !pointerEvents ? ContextMenuReleaseTest.hitTestContext(activity) : new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "Popup List Outside Mouse", 1);
      var root = pointerEvents ? PopupFinalFocusTest.inputRoot(context) : PopupFinalFocusTest.inputRoot(context, false, false);
      var observer = pointerEvents ? null : new RnbaseMouseModifiers(react);
      if (observer != null) observer.initialize();
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));

      var projection = new PopupListScrollTest.Projection(context, root, true) {
        private final Map<Integer, String> lastFrames = new HashMap<>();
        private JSONObject frames;

        @Override void apply(JSONObject request) throws Exception {
          frames = request.optJSONObject("frames");
          super.apply(request);
        }

        @Override void layout(View view, int left, int top, int width, int height) throws Exception {
          JSONObject props = previous.get(view.getId());
          if (frames != null) {
            var frame = frames.getJSONArray(Integer.toString(view.getId()));
            int x = frame.getInt(0);
            int y = frame.getInt(1);
            int w = frame.getInt(2);
            int h = frame.getInt(3);
            frame(view, x, y, w, h);
            if (view instanceof ViewGroup group) {
              for (int i = 0; i < group.getChildCount(); i++) {
                layout(group.getChildAt(i), 0, 0, 0, 0);
              }
            }
            if (props.optBoolean("onLayout") && !frame.toString().equals(lastFrames.put(view.getId(), frame.toString()))) {
              layoutSent.remove(view.getId());
              reportLayout(view);
            }
            return;
          }
          String testID = props.optString("testID");
          if (pageScroll) {
            switch (testID) {
              case "menu-page-trigger" -> {
                left = 78;
                top = 200;
                width = 136;
                height = 48;
              }
              case "menu-page-sibling" -> {
                left = 288;
                top = 440;
                width = 80;
                height = 42;
              }
              case "menu-page-positioner" -> {
                left = props.optInt("left");
                top = props.optInt("top");
                width = 160;
                height = 120;
              }
              default -> {}
            }
          }
          if (props.optString("position").equals("absolute") && (heldMenuDialog || testID.isEmpty())) {
            left = props.optInt("left", 0);
            top = props.optInt("top", 0);
            int right = props.optInt("right", 0);
            int bottom = props.optInt("bottom", 0);
            if (!props.has("left") && props.has("width") && props.has("right")) {
              left = width - right - props.optInt("width");
            }
            width = Math.max(0, props.optInt("width", width - left - right));
            height = Math.max(0, props.optInt("height", height - top - bottom));
          }
          if (props.optString("testID").equals("popup")) height = 160;
          if (comboboxRelease && testID.equals("editor")) height = 40;
          if (comboboxRelease && testID.equals("trigger-edge")) {
            left = 68;
            top = 0;
            width = 24;
            height = 40;
          }
          if (props.optString("testID").equals("outside-surface")) {
            top = 400;
            height = 40;
          }
          if (pageScroll && testID.equals("page")) {
            // ScrollView derives its scroll range from its immediate native content wrapper.
            layout(((ReactScrollView) view).getChildAt(0), 0, 0, width, 1440);
            frame(view, left, top, width, height);
          } else {
            super.layout(view, left, top, width, height);
          }
          if (heldMenuDialog) reportLayout(view);
        }
      };
      PopupFinalFocusTest.collectEvents(true);
      ReactScrollView mountedPage = null;
      long downTime = 0;
      for (int step = 0; ; step++) {
        String packet = id + "-" + step;
        JSONObject request = ToolbarFocusTest.read(directory.resolve(packet + "-send.json"), 120);
        JSONObject action = request.getJSONObject("action");
        String name = action.getString("name");
        if (name.equals("done")) {
          if (observer != null) observer.invalidate();
          return;
        }
        projection.layoutEvents = new JSONArray();
        projection.rejectedCommands = new JSONArray();
        projection.apply(request);
        for (var entry : projection.previous.entrySet()) {
          View view = projection.mounted.get(entry.getKey());
          if (!view.isAttachedToWindow()) continue;
          view.setVisibility(entry.getValue().optString("display").equals("none") ? View.GONE : View.VISIBLE);
        }
        int hit = View.NO_ID;
        JSONObject input = null;
        var ancestors = new JSONArray();
        ReactScrollView page = pageScroll ? root.findViewById(request.getInt("page")) : null;
        int pageOffsetBefore = pageScroll ? page.getScrollY() : 0;
        if (pageScroll) {
          if (mountedPage == null) mountedPage = page;
          assertSame("The page persists through popup changes", mountedPage, page);
          assertTrue("The stock content wrapper is taller than its viewport",
              page.getChildAt(0).getHeight() > page.getHeight());
        }
        if (name.equals("reset-scroll")) {
          page.scrollTo(0, 0);
        } else if (comboboxRelease && name.equals("commit-text")) {
          View target = root.findViewById(action.getInt("editor"));
          assertTrue("the committed editor holds Window focus", target instanceof ReactEditText
              && target == root.findFocus());
          var connection = ((ReactEditText) target).onCreateInputConnection(new EditorInfo());
          assertTrue("stock InputConnection accepts text", connection.commitText(action.getString("text"), 1));
        } else if (selectAlignment && name.equals("escape")) {
          long time = SystemClock.uptimeMillis();
          for (int phase : new int[]{KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP}) {
            var key = new KeyEvent(time, SystemClock.uptimeMillis(), phase, KeyEvent.KEYCODE_ESCAPE,
                0, 0, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
            ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent",
                ClassParameter.from(InputEvent.class, key));
          }
        } else if (!name.equals("settle")) {
          JSONArray point = action.getJSONArray("point");
          float x = (float) point.getDouble(0);
          float y = (float) point.getDouble(1);
          hit = TouchTargetHelper.findTargetTagForTouch(x, y, root);
          for (View target = root.findViewById(hit); target != null;
              target = target.getParent() instanceof View parent ? parent : null) {
            ancestors.put(target.getId());
          }
          long time = SystemClock.uptimeMillis();
          int phase = switch (name) {
            case "hover" -> MotionEvent.ACTION_HOVER_MOVE;
            case "down" -> MotionEvent.ACTION_DOWN;
            case "move" -> MotionEvent.ACTION_MOVE;
            case "up" -> MotionEvent.ACTION_UP;
            case "cancel" -> MotionEvent.ACTION_CANCEL;
            case "pan" -> MotionEvent.ACTION_DOWN;
            case "wheel" -> MotionEvent.ACTION_SCROLL;
            default -> throw new AssertionError(name);
          };
          boolean heldBefore = downTime != 0;
          if (name.equals("move")) assertTrue("a held press precedes mouse movement", heldBefore);
          if (heldMenuDialog && action.has("elapsed")) {
            assertTrue("elapsed time refers to the held contact", heldBefore);
            long remaining = downTime + action.getLong("elapsed") - time;
            assertTrue("the requested mouse sample is still due", remaining >= 0);
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(remaining));
            time = SystemClock.uptimeMillis();
          }
          if (phase == MotionEvent.ACTION_DOWN) downTime = time;
          int[] origin = new int[2];
          root.getLocationInWindow(origin);
          boolean touch = name.equals("pan") || action.optBoolean("touch");
          int buttons = !touch && (phase == MotionEvent.ACTION_DOWN || phase == MotionEvent.ACTION_MOVE)
              ? MotionEvent.BUTTON_PRIMARY : 0;
          var motion = contact(x + origin[0], y + origin[1], phase, buttons,
              phase == MotionEvent.ACTION_HOVER_MOVE || name.equals("wheel") || downTime == 0
                  ? time : downTime, time, touch);
          input = new JSONObject().put("point", point).put("action", motion.getActionMasked())
              .put("buttons", motion.getButtonState()).put("source", motion.getSource())
              .put("tool", motion.getToolType(0)).put("downTime", motion.getDownTime());
          if (heldMenuDialog) input.put("eventTime", motion.getEventTime());
          if (request.has("frames")) input.put("pointerId", motion.getPointerId(0));
          if (comboboxRelease) input.put("heldBefore", heldBefore);
          if (name.equals("wheel")) input.put("verticalWheel", motion.getAxisValue(MotionEvent.AXIS_VSCROLL));
          ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, motion));
          if (name.equals("pan")) {
            for (int stepIndex = 1; stepIndex <= 10; stepIndex++) {
              shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(60));
              var sample = contact(x + origin[0], y + origin[1] - stepIndex * 10,
                  MotionEvent.ACTION_MOVE, 0, downTime, SystemClock.uptimeMillis(), true);
              ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent",
                  ClassParameter.from(InputEvent.class, sample));
            }
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(150));
            var up = contact(x + origin[0], y + origin[1] - 100, MotionEvent.ACTION_UP,
                0, downTime, SystemClock.uptimeMillis(), true);
            ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, up));
          }
          if (phase == MotionEvent.ACTION_UP || phase == MotionEvent.ACTION_CANCEL || name.equals("pan")) downTime = 0;
        }
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(17));
        assertTrue(id, decor.hasWindowFocus());
        assertSame(id, activity.getWindow().getCurrentFocus(), root.findFocus());
        var result = projection.result(hit, comboboxRelease || heldMenuDialog, true)
            .put("input", input).put("hitAncestors", ancestors);
        if (comboboxRelease && root.findFocus() instanceof ReactEditText editor) {
          assertSame("focus resolves to the projected editor", projection.mounted.get(editor.getId()), editor);
          result.put("editorText", editor.getText().toString())
              .put("editorIdentity", System.identityHashCode(editor));
        }
        if (observer != null) {
          var probe = ContextMenuReleaseTest.mousePressProbe("getPrimaryPressRoute");
          ContextMenuReleaseTest.recordPressOwnership(result, observer, probe, "primaryPressRoute", 0.0);
          var beginDrag = ContextMenuReleaseTest.mousePressProbe("beginPrimaryMouseDrag");
          if (beginDrag != null) {
            ContextMenuReleaseTest.recordPressOwnership(result, observer, beginDrag, "beganDrag", false);
            var events = result.getJSONArray("events");
            for (int i = 0; i < events.length(); i++) {
              var event = events.getJSONObject(i);
              String type = event.getString("type");
              if (!type.equals("topTouchMove") && !type.equals("topTouchEnd")) continue;
              var payload = event.getJSONObject("payload");
              // Reading keyboard modifiers and resolving the release target are independent.
              if (id.equals("combobox-trigger-547") && type.equals("topTouchEnd")) {
                assertEquals(0.0, observer.consumeReleaseModifiers(payload.getDouble("targetSurface"),
                    payload.getDouble("target"), payload.getDouble("identifier"), payload.getDouble("timestamp")), 0.0);
              }
              var path = observer.getPrimaryMouseDragPath(payload.getDouble("targetSurface"), payload.getDouble("target"),
                  payload.getDouble("identifier"), payload.getDouble("timestamp"), type.equals("topTouchEnd"));
              event.put("dragPath", new JSONArray(path.toArrayList()));
            }
          }
        }
        if (selectAlignment) {
          var textMetrics = new JSONObject();
          for (var entry : projection.mounted.entrySet()) {
            if (!(entry.getValue() instanceof ReactTextView text) || !text.isAttachedToWindow()) continue;
            int left = text.getLeft();
            int top = text.getTop();
            int width = text.getWidth();
            int height = text.getHeight();
            text.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED);
            textMetrics.put(entry.getKey().toString(), new JSONObject()
                .put("size", new JSONArray().put(text.getMeasuredWidth()).put(text.getMeasuredHeight()))
                .put("text", text.getText().toString())
                .put("class", text.getClass().getSimpleName())
                .put("identity", System.identityHashCode(text)));
            PopupListScrollTest.Projection.frame(text, left, top, width, height);
          }
          result.put("textMetrics", textMetrics);
        }
        if (pageScroll) {
          assertTrue("Mounted stock page ScrollView", page.isAttachedToWindow());
          result.put("pageOffsetBefore", pageOffsetBefore).put("pageOffset", page.getScrollY())
              .put("pageClass", page.getClass().getSimpleName())
              .put("pageTag", page.getId()).put("pageHeight", page.getHeight())
              .put("pageContentHeight", page.getChildAt(0).getHeight());
        }
        ToolbarFocusTest.write(directory.resolve(packet + "-receive.json"), result);
      }
    }
  }

  private static MotionEvent contact(
      float x, float y, int action, int buttons, long downTime, long time, boolean touch) {
    var properties = new MotionEvent.PointerProperties();
    properties.id = 0;
    properties.toolType = touch ? MotionEvent.TOOL_TYPE_FINGER : MotionEvent.TOOL_TYPE_MOUSE;
    var coords = new MotionEvent.PointerCoords();
    coords.x = x;
    coords.y = y;
    coords.pressure = action == MotionEvent.ACTION_DOWN || action == MotionEvent.ACTION_MOVE ? 1 : 0;
    if (action == MotionEvent.ACTION_SCROLL) coords.setAxisValue(MotionEvent.AXIS_VSCROLL, -1);
    return MotionEvent.obtain(downTime, time, action, 1,
        new MotionEvent.PointerProperties[]{properties}, new MotionEvent.PointerCoords[]{coords},
        0, buttons, 1, 1, 0, 0,
        touch ? InputDevice.SOURCE_TOUCHSCREEN : InputDevice.SOURCE_MOUSE, 0);
  }
}
