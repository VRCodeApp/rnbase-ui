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
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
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
import org.robolectric.shadows.ShadowUiAutomation;
import org.robolectric.util.ReflectionHelpers;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    DrawerSelectionTest.MapFactory.class, DrawerSelectionTest.MagnifierSurface.class
})
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class DrawerSelectionTest {
  private static final List<String> HOST_IDS =
      List.of("viewport", "popup", "content", "paragraph", "surface");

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

  private static class LocalReactContext extends BridgeReactContext implements EventDispatcherProvider {
    LocalReactContext(Activity activity) { super(activity); }
    @Override public boolean isBridgeless() { return true; }
    @Override public EventDispatcher getEventDispatcher() { return BlackHoleEventDispatcher.INSTANCE; }
  }

  private static class Root extends ReactRootView {
    private final JSTouchDispatcher dispatcher = new JSTouchDispatcher(this);
    private final EventDispatcher transport;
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

  private static void assertWord(ReactTextView text) {
    assertEquals("Native word selection start", 6, text.getSelectionStart());
    assertEquals("Native word selection end", 11, text.getSelectionEnd());
    assertEquals("bravo", text.getText().subSequence(6, 11).toString());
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
    JSONObject hosts = contract.getJSONObject("hosts");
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
      for (String id : HOST_IDS) {
        JSONObject host = hosts.getJSONObject(id);
        int tag = host.getInt("tag");
        View view;
        if (id.equals("paragraph")) {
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
        }
        ViewGroup parent = host.has("parent") ? (ViewGroup) mounted.get(host.getString("parent")) : root;
        assertNotNull("Missing committed parent for " + id, parent);
        parent.addView(view);
        mounted.put(id, view);
      }
      var text = (ReactTextView) mounted.get("paragraph");
      View surfaceView = mounted.get("surface");
      surfaceView.setClickable(true); // Keep receiving the native stream after DOWN.
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      idle(100);
      mounted.get("viewport").layout(0, 0, 320, 360);
      mounted.get("popup").layout(0, 0, 320, 360);
      mounted.get("content").layout(0, 0, 320, 360);
      text.measure(View.MeasureSpec.makeMeasureSpec(310, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(130, View.MeasureSpec.EXACTLY));
      text.layout(0, 0, 310, 130);
      surfaceView.layout(0, 150, 320, 340);
      assertTrue(text.isAttachedToWindow());
      assertTrue(text.isTextSelectable());
      assertEquals(3, text.getLayout().getLineCount());

      JSONObject layouts = new JSONObject();
      for (String id : HOST_IDS) {
        View view = mounted.get(id);
        layouts.put(id, new JSONObject().put("x", view.getLeft()).put("y", view.getTop())
            .put("width", view.getWidth()).put("height", view.getHeight()));
      }
      var trials = new JSONObject().put("layouts", layouts);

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
      down = SystemClock.uptimeMillis();
      touch(down, MotionEvent.ACTION_DOWN, surfaceX, surfaceY);
      assertWord(text);
      idle(650);
      assertWord(text);
      touch(down, MotionEvent.ACTION_UP, surfaceX, surfaceY);
      assertWord(text);
      JSONArray hold = root.takeEvents();
      assertTargets(hold, surfaceView, "topTouchStart", "topTouchEnd");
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
      window.setTouchInterceptor((view, event) -> {
        assertSame(handleRoot, view);
        actions.add(event.getActionMasked());
        return false;
      });
      int[] handleLocation = screenLocation(handle);
      float handleX = handleLocation[0] + handle.getWidth() / 2f;
      float handleY = handleLocation[1] + handle.getHeight() / 2f;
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
      assertEquals(1, text.getLayout().getLineForOffset(end));
      assertTrue("Expanded range includes the second line", text.getText().subSequence(6, end).toString()
          .startsWith("bravo charlie delta\necho"));
      touch(down, MotionEvent.ACTION_UP, handleX + 10, handleY + 40, handleRoot);
      assertFalse(ReflectionHelpers.callInstanceMethod(handle, "isDragging"));
      assertEquals(end, text.getSelectionEnd());
      assertEquals(List.of(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE, MotionEvent.ACTION_MOVE,
          MotionEvent.ACTION_MOVE, MotionEvent.ACTION_MOVE, MotionEvent.ACTION_UP), actions);
      JSONArray handleEvents = root.takeEvents();
      assertEquals("No root touches while the mounted selection window owns contact", 0, handleEvents.length());
      trials.put("handle", handleEvents);

      // Native action mode teardown proves that the range checks can observe a lost selection.
      mode.finish();
      idle(400);
      assertFalse(text.hasSelection());
      assertFalse(window.isShowing());
      assertFalse(handle.isAttachedToWindow());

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
      trials.put("pan", pan);
      Files.writeString(Path.of(System.getProperty("drawer.trials")), trials.toString());
      System.out.printf("Android selection held at 6–11, then dragged to 6–%d via its own PopupWindow%n", end);
    }
  }
}
