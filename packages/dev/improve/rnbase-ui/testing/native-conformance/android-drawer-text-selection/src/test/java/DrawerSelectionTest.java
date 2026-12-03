import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNotSame;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.graphics.Point;
import android.os.Looper;
import android.os.SystemClock;
import android.text.Layout;
import android.text.SpannableString;
import android.view.ActionMode;
import android.view.Gravity;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.widget.Magnifier;
import android.widget.PopupWindow;
import com.facebook.react.ReactRootView;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.JSPointerDispatcher;
import com.facebook.react.uimanager.JSTouchDispatcher;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.events.BlackHoleEventDispatcher;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcherProvider;
import com.facebook.react.uimanager.events.RCTModernEventEmitter;
import com.facebook.react.views.text.ReactTextUpdate;
import com.facebook.react.views.text.ReactTextView;
import com.facebook.react.views.text.ReactTextViewManager;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.annotation.RealObject;
import org.robolectric.shadows.ShadowMotionEvent;
import org.robolectric.shadows.ShadowUiAutomation;
import org.robolectric.util.ReflectionHelpers;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp", shadows = {
    DrawerSelectionTest.MapFactory.class, DrawerSelectionTest.MagnifierSurface.class,
    DrawerSelectionTest.MouseCursor.class
})
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class DrawerSelectionTest {
  private static final List<String> HOST_IDS =
      List.of("portal-host", "portal", "viewport", "popup", "content", "paragraph", "surface",
          "outside-paragraph", "outside-surface");

  // Keep TouchesHelper and its payload construction. Only the JNI allocations are replaced.
  @Implements(value = Arguments.class, isInAndroidSdk = false)
  public static class MapFactory {
    @Implementation protected static WritableMap createMap() { return new JavaOnlyMap(); }
    @Implementation protected static WritableArray createArray() { return new JavaOnlyArray(); }
  }

  // The JVM lacks the surface that Android uses for magnifier pixel copies.
  @Implements(Magnifier.class)
  public static class MagnifierSurface {
    @Implementation protected void show(float x, float y) {}
    @Implementation protected void show(float x, float y, float windowX, float windowY) {}
    @Implementation protected Point getPosition() { return null; }
  }

  @Implements(MotionEvent.class)
  public static class MouseCursor extends ShadowMotionEvent {
    @RealObject private MotionEvent event;

    // Fill Robolectric's missing cursor coordinates, including ViewGroup's coordinate offsets.
    @Implementation protected float getXCursorPosition() { return event.getX(); }
    @Implementation protected float getYCursorPosition() { return event.getY(); }
  }

  private static class LocalReactContext extends BridgeReactContext implements EventDispatcherProvider {
    LocalReactContext(Activity activity) { super(activity); }
    @Override public boolean isBridgeless() { return true; }
    @Override public EventDispatcher getEventDispatcher() { return BlackHoleEventDispatcher.INSTANCE; }
  }

  private static class Root extends ReactRootView {
    private final JSTouchDispatcher dispatcher = new JSTouchDispatcher(this);
    private final EventDispatcher transport;
    private JSPointerDispatcher pointerDispatcher;
    private JSONArray events = new JSONArray();

    Root(ThemedReactContext context, int surface) {
      super(context);
      setRootViewTag(surface);
      setIsFabric(true);
      var emitter = (RCTModernEventEmitter) Proxy.newProxyInstance(
          RCTModernEventEmitter.class.getClassLoader(), new Class<?>[] { RCTModernEventEmitter.class },
          (proxy, method, args) -> {
            assertEquals("receiveEvent", method.getName());
            assertEquals(surface, args[0]);
            var payload = (ReadableMap) args[5];
            events.put(new JSONObject().put("type", args[2]).put("payload", jsonMap(payload)));
            return null;
          });
      transport = (EventDispatcher) Proxy.newProxyInstance(
          EventDispatcher.class.getClassLoader(), new Class<?>[] { EventDispatcher.class },
          (proxy, method, args) -> {
            assertEquals("dispatchEvent", method.getName());
            Event<?> event = (Event<?>) args[0];
            event.dispatchModern(emitter);
            event.dispose();
            return null;
          });
    }

    @Override protected void dispatchJSTouchEvent(MotionEvent event) {
      dispatcher.handleTouchEvent(event, transport);
    }

    void enablePointerEvents() {
      ReactFeatureFlags.dispatchPointerEvents = true;
      pointerDispatcher = new JSPointerDispatcher(this);
    }

    @Override protected void dispatchJSPointerEvent(MotionEvent event, boolean isCapture) {
      if (pointerDispatcher != null) {
        pointerDispatcher.handleMotionEvent(event, transport, isCapture);
      }
    }

    JSONArray takeEvents() {
      JSONArray result = events;
      events = new JSONArray();
      return result;
    }
  }

  private static JSONObject jsonMap(ReadableMap map) {
    // The stock single-contact transport contains only scalar values and arrays of touch maps.
    var fields = map.toHashMap();
    for (String key : List.of("touches", "changedTouches")) {
      if (fields.get(key) instanceof ReadableArray contacts) {
        fields.put(key, contacts.toArrayList().stream().map(contact -> ((ReadableMap) contact).toHashMap()).toList());
      }
    }
    return new JSONObject(fields);
  }

  private static void idle(long millis) {
    shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(millis));
  }

  private static int[] screenLocation(View view) {
    int[] location = new int[2];
    view.getLocationOnScreen(location);
    return location;
  }

  private static void touch(long down, int action, float x, float y, View owner) {
    MotionEvent event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, x, y, 0);
    event.setSource(InputDevice.SOURCE_TOUCHSCREEN);
    try {
      if (owner == null) {
        assertTrue(ShadowUiAutomation.injectInputEvent(event));
      } else {
        // UiAutomation re-hit-tests every sample. Keep delivering the stream to the real
        // window proven to own DOWN, using its current origin and preserving raw coordinates.
        int[] location = screenLocation(owner);
        event.offsetLocation(-location[0], -location[1]);
        assertTrue(owner.dispatchTouchEvent(event));
      }
    } finally {
      event.recycle();
    }
  }

  private static void touch(long down, int action, float x, float y) {
    touch(down, action, x, y, null);
  }

  private static void mouse(long down, int action, float x, float y) {
    var pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = MotionEvent.TOOL_TYPE_MOUSE;
    var coords = new MotionEvent.PointerCoords();
    coords.x = x;
    coords.y = y;
    coords.pressure = action == MotionEvent.ACTION_UP ? 0 : 1;
    int buttons = action == MotionEvent.ACTION_UP ? 0 : MotionEvent.BUTTON_PRIMARY;
    MotionEvent event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, 1,
        new MotionEvent.PointerProperties[] { pointer }, new MotionEvent.PointerCoords[] { coords },
        0, buttons, 1, 1, 0, 0, InputDevice.SOURCE_MOUSE, 0);
    try {
      assertTrue(ShadowUiAutomation.injectInputEvent(event));
    } finally {
      event.recycle();
    }
  }

  private static void trackMouse(View view, List<Integer> actions) {
    view.setOnTouchListener((target, event) -> {
      assertSame(view, target);
      assertEquals(InputDevice.SOURCE_MOUSE, event.getSource());
      assertEquals(MotionEvent.TOOL_TYPE_MOUSE, event.getToolType(0));
      int action = event.getActionMasked();
      assertEquals(action == MotionEvent.ACTION_UP ? 0 : MotionEvent.BUTTON_PRIMARY,
          event.getButtonState());
      actions.add(action);
      return false;
    });
  }

  private static JSONObject range(ReactTextView text) throws Exception {
    int start = text.getSelectionStart();
    int end = text.getSelectionEnd();
    return new JSONObject().put("owner", text.getId()).put("focused", text.isFocused())
        .put("start", start).put("end", end).put("selected",
            text.hasSelection() ? text.getText().subSequence(Math.min(start, end),
                Math.max(start, end)).toString() : "");
  }

  private static float offsetX(ReactTextView text, int offset) {
    return screenLocation(text)[0] + text.getTotalPaddingLeft()
        + text.getLayout().getPrimaryHorizontal(offset);
  }

  private static float firstLineY(ReactTextView text) {
    return screenLocation(text)[1] + text.getTotalPaddingTop() + text.getLayout().getLineBaseline(0) - 4;
  }

  private static final List<Integer> MOUSE_DRAG =
      List.of(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE, MotionEvent.ACTION_MOVE, MotionEvent.ACTION_UP);

  private static JSONArray selectByMouse(Root root, ReactTextView text) {
    var actions = new ArrayList<Integer>();
    trackMouse(text, actions);
    float y = firstLineY(text);
    long down = SystemClock.uptimeMillis();
    mouse(down, MotionEvent.ACTION_DOWN, offsetX(text, 6), y);
    assertFalse(text.hasSelection());
    idle(60);
    mouse(down, MotionEvent.ACTION_MOVE, offsetX(text, 8), y);
    idle(60);
    mouse(down, MotionEvent.ACTION_MOVE, offsetX(text, 11), y);
    assertWord(text);
    mouse(down, MotionEvent.ACTION_UP, offsetX(text, 11), y);
    idle(400);
    assertWord(text);
    assertTrue(text.isFocused());
    assertEquals(MOUSE_DRAG, actions);
    text.setOnTouchListener(null);
    return root.takeEvents();
  }

  private static JSONObject clickSelectedText(Root root, ReactTextView text) throws Exception {
    assertWord(text);
    var actions = new ArrayList<Integer>();
    trackMouse(text, actions);
    float x = offsetX(text, 2);
    float y = firstLineY(text);
    long down = SystemClock.uptimeMillis();
    mouse(down, MotionEvent.ACTION_DOWN, x, y);
    JSONObject afterDown = range(text);
    idle(60);
    mouse(down, MotionEvent.ACTION_UP, x, y);
    idle(400);
    assertFalse("Clicking the Text itself collapses its native range", text.hasSelection());
    assertEquals(List.of(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP), actions);
    text.setOnTouchListener(null);
    return new JSONObject().put("down", afterDown).put("settled", range(text))
        .put("events", root.takeEvents());
  }

  private static JSONObject mouseTrial(Root root, ReactTextView selected, View target, float x, float y)
      throws Exception {
    var result = new JSONObject().put("before", range(selected));
    var actions = new ArrayList<Integer>();
    trackMouse(target, actions);
    long down = SystemClock.uptimeMillis();
    var phases = new JSONArray();
    int[] displacement = {0, 20, 40, 40};
    for (int i = 0; i < MOUSE_DRAG.size(); i++) {
      mouse(down, MOUSE_DRAG.get(i), x, y + displacement[i]);
      phases.put(new JSONObject().put("range", range(selected)).put("events", root.takeEvents()));
      idle(220);
    }
    assertEquals(MOUSE_DRAG, actions);
    target.setOnTouchListener(null);
    return result.put("target", target.getId()).put("phases", phases).put("settled", range(selected));
  }

  private static JSONObject mouseTrials(Root root, ReactTextView inside, ReactTextView outside,
      View popup, View outsideSurface) throws Exception {
    int[] popupLocation = screenLocation(popup);
    int[] outsideLocation = screenLocation(outsideSurface);
    // Use Popup's exposed edge. The touch listener verifies the native hit for all four samples.
    float popupX = popupLocation[0] + popup.getWidth() - 4;
    float popupY = popupLocation[1] + 180;
    return new JSONObject()
        .put("selectInside", selectByMouse(root, inside))
        .put("inside", mouseTrial(root, inside, popup, popupX, popupY))
        .put("clearInside", clickSelectedText(root, inside))
        .put("selectOutside", selectByMouse(root, outside))
        .put("outside", mouseTrial(root, outside, popup, popupX, popupY))
        .put("outsideControl", mouseTrial(root, outside, outsideSurface,
            outsideLocation[0] + popup.getWidth() - 4, outsideLocation[1] + 10))
        .put("clearOutside", clickSelectedText(root, outside));
  }

  private static void assertWord(ReactTextView text) {
    assertEquals("Native word selection start", 6, text.getSelectionStart());
    assertEquals("Native word selection end", 11, text.getSelectionEnd());
    assertEquals("bravo", text.getText().subSequence(6, 11).toString());
  }

  private static JSONObject heldContact(Root root, ReactTextView text, float x, float y,
      ActionMode clearSelection) throws Exception {
    JSONObject before = range(text);
    long down = SystemClock.uptimeMillis();
    touch(down, MotionEvent.ACTION_DOWN, x, y);
    JSONObject started = range(text);
    if (clearSelection != null) clearSelection.finish();
    idle(650);
    JSONObject held = range(text);
    touch(down, MotionEvent.ACTION_UP, x, y);
    return new JSONObject().put("before", before).put("down", started).put("held", held)
        .put("settled", range(text)).put("events", root.takeEvents());
  }

  private static void assertTargets(JSONArray events, View target, String... phases) throws Exception {
    assertEquals("event count for tag " + target.getId(), phases.length, events.length());
    for (int i = 0; i < phases.length; i++) {
      JSONObject event = events.getJSONObject(i);
      assertEquals(phases[i], event.getString("type"));
      assertEquals(target.getId(), event.getJSONObject("payload").getInt("target"));
    }
  }

  @Test
  public void nativeRangeAndWindowOwnership() throws Exception {
    assertEquals(0, ReactNativeVersion.VERSION.get("major"));
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    var contract = new JSONObject(Files.readString(Path.of(System.getProperty("drawer.hosts"))));
    JSONArray hosts = contract.getJSONArray("hosts");
    int surface = contract.getInt("surface");
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Activity activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var app = new LocalReactContext(activity);
      var context = new ThemedReactContext(app, activity, "DrawerSelection", surface);
      var root = new Root(context, surface);
      var mounted = new HashMap<String, View>();
      var views = new ReactViewManager();
      var paragraphs = new ReactTextViewManager();
      var responder = new JSResponderHandler();
      JSONObject tags = new JSONObject();
      for (int i = 0; i < hosts.length(); i++) {
        JSONObject host = hosts.getJSONObject(i);
        String id = host.getString("id");
        int tag = host.getInt("tag");
        View view;
        if (id.endsWith("paragraph")) {
          assertEquals(paragraphs.getName(), host.getString("name"));
          var props = new ReactStylesDiffMap(JavaOnlyMap.of("selectable", contract.getBoolean("selectable")));
          ReactTextView text = paragraphs.createView(tag, context, props, null, responder);
          paragraphs.updateExtraData(text, new ReactTextUpdate(new SpannableString(contract.getString("text")),
              -1, Gravity.START, Layout.BREAK_STRATEGY_SIMPLE, Layout.JUSTIFICATION_MODE_NONE));
          text.setTextSize(20);
          view = text;
        } else {
          assertEquals(views.getName(), host.getString("name"));
          view = views.createView(tag, context, null, null, responder);
          var group = (ReactViewGroup) view;
          views.setPointerEvents(group, host.isNull("pointerEvents") ? null : host.getString("pointerEvents"));
          views.setPointerMove(group, host.getBoolean("onPointerMove"));
        }
        ViewGroup parent = host.has("parent") ? (ViewGroup) mounted.get(host.getString("parent")) : root;
        assertNotNull("Missing committed parent for " + id, parent);
        parent.addView(view);
        mounted.put(id, view);
        tags.put(id, new JSONObject().put("tag", view.getId())
            .put("parentTag", view.getParent() == root ? surface : ((View) view.getParent()).getId()));
      }
      var text = (ReactTextView) mounted.get("paragraph");
      var outside = (ReactTextView) mounted.get("outside-paragraph");
      View surfaceView = mounted.get("surface");
      surfaceView.setClickable(true); // Keep receiving the native stream after DOWN.
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      idle(100);
      mounted.get("portal-host").layout(0, 0, 320, 360);
      for (var entry : mounted.entrySet()) {
        if (!HOST_IDS.contains(entry.getKey())) {
          entry.getValue().layout(0, 0, 320, 360);
        }
      }
      mounted.get("portal").layout(0, 0, 320, 360);
      mounted.get("viewport").layout(0, 0, 320, 360);
      mounted.get("popup").layout(0, 0, 320, 360);
      // Leave an exposed edge of Popup beside the touch content.
      mounted.get("content").layout(0, 0, 312, 360);
      text.measure(View.MeasureSpec.makeMeasureSpec(310, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(130, View.MeasureSpec.EXACTLY));
      text.layout(0, 0, 310, 130);
      surfaceView.layout(0, 150, 312, 340);
      outside.measure(View.MeasureSpec.makeMeasureSpec(310, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(130, View.MeasureSpec.EXACTLY));
      outside.layout(0, 370, 310, 500);
      View outsideSurface = mounted.get("outside-surface");
      outsideSurface.layout(0, 510, 320, 640);
      assertTrue(text.isAttachedToWindow());
      assertEquals(ReactTextView.class, text.getClass());
      assertTrue(text.isTextSelectable());
      assertEquals(3, text.getLayout().getLineCount());

      JSONObject layouts = new JSONObject();
      for (String id : HOST_IDS) {
        View view = mounted.get(id);
        layouts.put(id, new JSONObject().put("x", view.getLeft()).put("y", view.getTop())
            .put("width", view.getWidth()).put("height", view.getHeight()));
      }
      var trials = new JSONObject().put("runId", contract.getString("runId")).put("surface", surface)
          .put("tags", tags).put("layouts", layouts);

      int[] textLocation = screenLocation(text);
      float wordX = textLocation[0] + text.getLayout().getPrimaryHorizontal(8);
      float wordY = textLocation[1] + text.getTotalPaddingTop() + text.getLayout().getLineBaseline(0) - 4;
      long down = SystemClock.uptimeMillis();
      touch(down, MotionEvent.ACTION_DOWN, wordX, wordY);
      idle(ViewConfiguration.getLongPressTimeout() + 300);
      assertWord(text);
      touch(down, MotionEvent.ACTION_UP, wordX, wordY);
      idle(400);
      assertWord(text);
      JSONArray setup = root.takeEvents();
      assertTargets(setup, text, "topTouchStart", "topTouchEnd");
      trials.put("setup", setup);

      // Line 204. Check the range immediately after actual DOWN, while held, and after UP.
      int[] surfaceLocation = screenLocation(surfaceView);
      float surfaceX = surfaceLocation[0] + 220;
      float surfaceY = surfaceLocation[1] + 32;
      JSONObject hold = heldContact(root, text, surfaceX, surfaceY, null);
      assertTargets(hold.getJSONArray("events"), surfaceView, "topTouchStart", "topTouchEnd");
      trials.put("hold", hold);

      // Line 2150. Discover Android's own mounted handle, then acquire it by window hit testing.
      root.getViewTreeObserver().dispatchOnPreDraw();
      idle(100);
      Object editor = ReflectionHelpers.getField(text, "mEditor");
      ActionMode mode = ReflectionHelpers.getField(editor, "mTextActionMode");
      assertNotNull("Active selection action mode", mode);
      assertNotNull(mode.getMenu().findItem(android.R.id.copy));
      Object selection = ReflectionHelpers.callInstanceMethod(editor, "getSelectionController");
      View handle = ReflectionHelpers.getField(selection, "mEndHandle");
      PopupWindow window = ReflectionHelpers.getField(handle, "mContainer");
      assertTrue(window.isShowing());
      assertTrue(handle.isAttachedToWindow());
      assertSame(handle, window.getContentView());
      View handleRoot = handle.getRootView();
      assertNotSame(root.getRootView(), handleRoot);
      var actions = new ArrayList<Integer>();
      var windowY = new ArrayList<Float>();
      window.setTouchInterceptor((view, event) -> {
        assertSame(handleRoot, view);
        actions.add(event.getActionMasked());
        windowY.add(event.getRawY());
        return false;
      });
      int[] handleLocation = screenLocation(handle);
      float handleX = handleLocation[0] + handle.getWidth() / 2f;
      float handleY = handleLocation[1] + handle.getHeight() / 2f;
      JSONObject beforeHandle = range(text);
      down = SystemClock.uptimeMillis();
      touch(down, MotionEvent.ACTION_DOWN, handleX, handleY);
      assertEquals("Selection window acquired DOWN", List.of(MotionEvent.ACTION_DOWN), actions);
      assertTrue(ReflectionHelpers.callInstanceMethod(handle, "isDragging"));
      for (int dy = 10; dy <= 40; dy += 10) {
        idle(100);
        touch(down, MotionEvent.ACTION_MOVE, handleX + 10, handleY + dy, handleRoot);
      }
      idle(300);
      int end = text.getSelectionEnd();
      assertEquals(6, text.getSelectionStart());
      JSONObject movedHandle = range(text);
      touch(down, MotionEvent.ACTION_UP, handleX + 10, handleY + 40, handleRoot);
      assertFalse(ReflectionHelpers.callInstanceMethod(handle, "isDragging"));
      assertEquals(end, text.getSelectionEnd());
      assertEquals(List.of(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE, MotionEvent.ACTION_MOVE,
          MotionEvent.ACTION_MOVE, MotionEvent.ACTION_MOVE, MotionEvent.ACTION_UP), actions);
      JSONArray handleEvents = root.takeEvents();
      trials.put("handle", new JSONObject().put("before", beforeHandle).put("moved", movedHandle)
          .put("settled", range(text)).put("endLine", text.getLayout().getLineForOffset(end))
          .put("windowActions", new JSONArray(actions)).put("windowY", new JSONArray(windowY))
          .put("events", handleEvents));

      // Give the same displacement to the application surface with the selection still active.
      JSONObject beforePan = range(text);
      down = SystemClock.uptimeMillis();
      touch(down, MotionEvent.ACTION_DOWN, surfaceX, surfaceY);
      idle(220);
      touch(down, MotionEvent.ACTION_MOVE, surfaceX + 10, surfaceY + 20);
      idle(220);
      touch(down, MotionEvent.ACTION_MOVE, surfaceX + 10, surfaceY + 40);
      idle(220);
      touch(down, MotionEvent.ACTION_UP, surfaceX + 10, surfaceY + 40);
      JSONArray pan = root.takeEvents();
      assertTargets(pan, surfaceView, "topTouchStart", "topTouchMove", "topTouchMove", "topTouchEnd");
      trials.put("pan", new JSONObject().put("before", beforePan).put("settled", range(text))
          .put("events", pan));

      // Repeat the held contact after selecting the same word afresh, then clear it during DOWN.
      mode.finish();
      idle(400);
      assertFalse(text.hasSelection());
      assertFalse(window.isShowing());
      assertFalse(handle.isAttachedToWindow());
      down = SystemClock.uptimeMillis();
      touch(down, MotionEvent.ACTION_DOWN, wordX, wordY);
      idle(ViewConfiguration.getLongPressTimeout() + 300);
      assertWord(text);
      touch(down, MotionEvent.ACTION_UP, wordX, wordY);
      idle(400);
      assertWord(text);
      assertTargets(root.takeEvents(), text, "topTouchStart", "topTouchEnd");
      ActionMode clearSelection = ReflectionHelpers.getField(editor, "mTextActionMode");
      assertNotNull("Selection action mode for the held-contact control", clearSelection);
      JSONObject clearedHold = heldContact(root, text, surfaceX, surfaceY, clearSelection);
      assertTargets(clearedHold.getJSONArray("events"), surfaceView, "topTouchStart", "topTouchEnd");
      trials.put("clearedHold", clearedHold);
      assertFalse(ReactFeatureFlags.dispatchPointerEvents);
      View popup = mounted.get("popup");
      var mouse = new JSONObject().put("default", mouseTrials(root, text, outside, popup, outsideSurface));
      try {
        root.enablePointerEvents();
        mouse.put("pointerEnabled", mouseTrials(root, text, outside, popup, outsideSurface));
      } finally {
        ReactFeatureFlags.dispatchPointerEvents = false;
      }
      trials.put("mouse", mouse);
      Files.writeString(Path.of(System.getProperty("drawer.trials")), trials.toString());
      System.out.printf("Android selection held at 6–11, then dragged to 6–%d via its own PopupWindow%n", end);
    }
  }
}
