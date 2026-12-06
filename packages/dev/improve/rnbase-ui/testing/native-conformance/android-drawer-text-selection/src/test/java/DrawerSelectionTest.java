import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNotSame;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.view.Choreographer.FrameCallback;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.internal.ChoreographerProvider;
import com.facebook.react.modules.core.ReactChoreographer;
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
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.text.ReactTextUpdate;
import com.facebook.react.views.text.ReactTextView;
import com.facebook.react.views.text.ReactTextViewManager;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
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
    ReactInputTestRoot.MapFactory.class, DrawerSelectionTest.MagnifierSurface.class,
    DrawerSelectionTest.MouseCursor.class
})
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class DrawerSelectionTest {
  private static final List<String> HOST_IDS =
      List.of("portal-host", "portal", "viewport", "popup", "content", "paragraph", "surface",
          "outside-paragraph", "outside-surface");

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

  static void idle(long millis) {
    shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(millis));
  }

  private static int[] screenLocation(View view) {
    int[] location = new int[2];
    view.getLocationOnScreen(location);
    return location;
  }

  private static void collectSelectionTouches(Object sample, NativeModule module, int popup, JSONArray found)
      throws Exception {
    if (sample instanceof JSONArray array) {
      for (int i = 0; i < array.length(); i++) collectSelectionTouches(array.get(i), module, popup, found);
    } else if (sample instanceof JSONObject object) {
      if (object.optString("type").startsWith("topTouch")) {
        JSONObject event = object.getJSONObject("payload");
        var query = module.getClass().getMethod("ownsTouch", double.class, double.class, double.class, double.class, double.class);
        double surface = event.getDouble("targetSurface"), target = event.getDouble("target");
        double pointer = event.getDouble("identifier"), time = event.getDouble("timestamp");
        if (Boolean.TRUE.equals(query.invoke(module, popup, surface, target, pointer, time))) {
          found.put(new JSONArray().put(popup).put(surface).put(target).put(pointer).put(time));
          assertEquals(false, query.invoke(module, popup + 1, surface, target, pointer, time));
          assertEquals(false, query.invoke(module, popup, surface + 1, target, pointer, time));
          assertEquals(false, query.invoke(module, popup, surface, target, pointer + 1, time));
        }
      } else {
        for (var keys = object.keys(); keys.hasNext();) collectSelectionTouches(object.get(keys.next()), module, popup, found);
      }
    }
  }

  private static void touch(long down, int action, float x, float y, View owner) {
    var finger = new MotionEvent.PointerProperties();
    finger.id = 0;
    finger.toolType = MotionEvent.TOOL_TYPE_FINGER;
    var coords = new MotionEvent.PointerCoords();
    coords.x = x;
    coords.y = y;
    coords.pressure = action == MotionEvent.ACTION_UP ? 0 : 1;
    MotionEvent event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, 1,
        new MotionEvent.PointerProperties[]{finger}, new MotionEvent.PointerCoords[]{coords},
        0, 0, 1, 1, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0);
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

  private static JSONObject surfaceDrag(ReactInputTestRoot root, ReactTextView text,
      View surfaceView, float surfaceX, float surfaceY) throws Exception {
    JSONObject beforePan = range(text);
    long down = SystemClock.uptimeMillis();
    touch(down, MotionEvent.ACTION_DOWN, surfaceX, surfaceY);
    idle(220);
    touch(down, MotionEvent.ACTION_MOVE, surfaceX + 10, surfaceY + 20);
    idle(220);
    touch(down, MotionEvent.ACTION_MOVE, surfaceX + 10, surfaceY + 40);
    idle(220);
    touch(down, MotionEvent.ACTION_UP, surfaceX + 10, surfaceY + 40);
    JSONArray pan = takeInputEvents(root);
    assertTargets(pan, surfaceView, "topTouchStart", "topTouchMove", "topTouchMove", "topTouchEnd");
    return new JSONObject().put("before", beforePan).put("settled", range(text))
        .put("events", pan);
  }

  static void mouse(long down, int action, float x, float y) {
    mouse(down, action, x, y, 0);
  }

  static void mouse(long down, int action, float x, float y, int metaState) {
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
        metaState, buttons, 1, 1, 0, 0, InputDevice.SOURCE_MOUSE, 0);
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

  private static JSONArray selectByMouse(ReactInputTestRoot root, ReactTextView text) throws Exception {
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
    return takeInputEvents(root);
  }

  private static JSONObject clickSelectedText(ReactInputTestRoot root, ReactTextView text) throws Exception {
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
        .put("events", takeInputEvents(root));
  }

  private static JSONObject mouseTrial(ReactInputTestRoot root, ReactTextView selected, View target, float x, float y)
      throws Exception {
    var result = new JSONObject().put("before", range(selected));
    var actions = new ArrayList<Integer>();
    trackMouse(target, actions);
    long down = SystemClock.uptimeMillis();
    var phases = new JSONArray();
    int[] displacement = {0, 20, 40, 40};
    for (int i = 0; i < MOUSE_DRAG.size(); i++) {
      mouse(down, MOUSE_DRAG.get(i), x, y + displacement[i]);
      phases.put(new JSONObject().put("range", range(selected)).put("events", takeInputEvents(root)));
      idle(220);
    }
    assertEquals(MOUSE_DRAG, actions);
    target.setOnTouchListener(null);
    return result.put("target", target.getId()).put("phases", phases).put("settled", range(selected));
  }

  private static JSONObject mouseTrials(ReactInputTestRoot root, ReactTextView inside, ReactTextView outside,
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

  private static JSONObject heldContact(ReactInputTestRoot root, ReactTextView text, float x, float y,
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
        .put("settled", range(text)).put("events", takeInputEvents(root));
  }

  // The Fabric dispatcher also delivers the TextView's focus notifications.
  // Focus is measured on the owning View alongside each native range.
  private static JSONArray takeInputEvents(ReactInputTestRoot root) throws Exception {
    JSONArray input = new JSONArray(), all = root.takeEvents();
    for (int i = 0; i < all.length(); i++) {
      JSONObject event = all.getJSONObject(i);
      String type = event.getString("type");
      if (!type.equals("topFocus") && !type.equals("topBlur")) input.put(event);
    }
    return input;
  }

  private static void assertTargets(JSONArray events, View target, String... phases) throws Exception {
    assertEquals("events for tag " + target.getId() + ": " + events, phases.length, events.length());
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
      var app = new ReactInputTestRoot.Context(activity) {
        @Override public UIManager getFabricUIManager() {
          return (UIManager) java.lang.reflect.Proxy.newProxyInstance(UIManager.class.getClassLoader(),
              new Class<?>[]{UIManager.class}, (proxy, method, args) -> {
                if (method.getName().equals("resolveView")) return activity.findViewById((int) args[0]);
                return null;
              });
        }
      };
      ReactChoreographer.initialize(() -> new ChoreographerProvider.Choreographer() {
        @Override public void postFrameCallback(FrameCallback callback) {}
        @Override public void removeFrameCallback(FrameCallback callback) {}
      });
      var context = new ThemedReactContext(app, activity, "DrawerSelection", surface);
      var root = new ReactInputTestRoot(context, surface, app);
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

      int watchedTag = contract.getInt("watchedTag");
      assertEquals(mounted.get("popup").getId(), watchedTag);
      // Other test configurations compile this source without the optional packed Android classes.
      var moduleType = Class.forName("com.rnbaseui.keyboard.RnbaseDrawerTextSelection");
      NativeModule selectionModule = (NativeModule) moduleType.getConstructor(ReactApplicationContext.class).newInstance(app);
      selectionModule.initialize();
      var watch = moduleType.getMethod("watchPopup", double.class, boolean.class);
      assertEquals(true, watch.invoke(selectionModule, (double) watchedTag, true));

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
      JSONArray setup = takeInputEvents(root);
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
      JSONArray handleEvents = takeInputEvents(root);
      trials.put("handle", new JSONObject().put("before", beforeHandle).put("moved", movedHandle)
          .put("settled", range(text)).put("endLine", text.getLayout().getLineForOffset(end))
          .put("windowActions", new JSONArray(actions)).put("windowY", new JSONArray(windowY))
          .put("events", handleEvents));

      // Give the same displacement to the application surface with the selection still active.
      trials.put("pan", surfaceDrag(root, text, surfaceView, surfaceX, surfaceY));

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
      assertTargets(takeInputEvents(root), text, "topTouchStart", "topTouchEnd");
      ActionMode clearSelection = ReflectionHelpers.getField(editor, "mTextActionMode");
      assertNotNull("Selection action mode for the held-contact control", clearSelection);
      JSONObject clearedHold = heldContact(root, text, surfaceX, surfaceY, clearSelection);
      assertTargets(clearedHold.getJSONArray("events"), surfaceView, "topTouchStart", "topTouchEnd");
      trials.put("clearedHold", clearedHold);
      trials.put("clearedPan", surfaceDrag(root, text, surfaceView, surfaceX, surfaceY));
      idle(500);
      for (ReactTextView paragraph : List.of(outside, text)) {
        float x = offsetX(paragraph, 8);
        float y = firstLineY(paragraph);
        long press = SystemClock.uptimeMillis();
        touch(press, MotionEvent.ACTION_DOWN, x, y);
        idle(ViewConfiguration.getLongPressTimeout() + 300);
        assertWord(paragraph);
        JSONObject held = range(paragraph);
        JSONArray phases = new JSONArray();
        phases.put(new JSONObject().put("range", held).put("events", takeInputEvents(root)));
        for (int dy : List.of(10, 20, 40)) {
          idle(100);
          touch(press, MotionEvent.ACTION_MOVE, x + 10, y + dy);
          phases.put(new JSONObject().put("range", range(paragraph)).put("events", takeInputEvents(root)));
        }
        touch(press, MotionEvent.ACTION_UP, x + 10, y + 40);
        idle(300);
        phases.put(new JSONObject().put("range", range(paragraph)).put("events", takeInputEvents(root)));
        trials.put(paragraph == text ? "paragraphDrag" : "outsideParagraphDrag", phases);
        Object paragraphEditor = ReflectionHelpers.getField(paragraph, "mEditor");
        ActionMode paragraphMode = ReflectionHelpers.getField(paragraphEditor, "mTextActionMode");
        if (paragraphMode != null) paragraphMode.finish();
        idle(500);
      }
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
      JSONArray protectedTouches = new JSONArray();
      collectSelectionTouches(trials, selectionModule, watchedTag, protectedTouches);
      assertTrue("Expected at least one protected finger event", protectedTouches.length() > 0);
      watch.invoke(selectionModule, (double) watchedTag, false);
      JSONArray detached = new JSONArray();
      collectSelectionTouches(trials, selectionModule, watchedTag, detached);
      assertEquals(0, detached.length());
      selectionModule.invalidate();
      trials.put("protectedTouches", protectedTouches);
      Files.writeString(Path.of(System.getProperty("drawer.trials")), trials.toString());
      System.out.printf("Android selection held at 6–11, then dragged to 6–%d via its own PopupWindow%n", end);
    }
  }
}
