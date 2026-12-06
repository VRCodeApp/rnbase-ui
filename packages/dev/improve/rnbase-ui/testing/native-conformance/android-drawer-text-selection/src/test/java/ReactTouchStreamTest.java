import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.os.SystemClock;
import android.view.Choreographer.FrameCallback;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.ChoreographerProvider;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.core.ReactChoreographer;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.views.scroll.ReactScrollView;
import com.facebook.react.views.scroll.ReactScrollViewManager;
import com.facebook.react.views.text.ReactTextView;
import com.facebook.react.views.text.ReactTextViewManager;
import com.facebook.react.views.textinput.ReactTextInputManager;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp-mdpi",
    shadows = {ReactInputTestRoot.MapFactory.class, DrawerSelectionTest.MouseCursor.class})
public class ReactTouchStreamTest {
  private final JSResponderHandler responder = new JSResponderHandler();
  private final Map<Integer, View> views = new HashMap<>();
  private ThemedReactContext context;
  private ReactViewManager manager;
  private ReactViewManager sliderScopeManager;
  private ReactViewManager sliderControlManager;
  private ReactTextViewManager textManager;
  private ReactTextInputManager inputManager;
  private NativeModule mouseModifiers;
  private ReactScrollViewManager scrollManager;
  private long downTime;

  @Test public void exchangeContacts() throws Exception {
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    if (Boolean.getBoolean("react.touch.viewFocus")) {
      ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
        @Override public boolean enableImperativeFocus() { return true; }
      });
    }
    var directory = Path.of(System.getProperty("react.touch.exchange"));
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      var activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      assertEquals(1f, activity.getResources().getDisplayMetrics().density, 0f);
      var application = new ReactInputTestRoot.Context(activity);
      context = new ThemedReactContext(application, activity, "TouchStream", 1);
      manager = new ReactViewManager();
      if (System.getProperty("react.touch.sliderBridge") != null) {
        sliderScopeManager = sliderManager("RnbaseHardwareKeyScopeManager");
        sliderControlManager = sliderManager("RnbaseSliderControlManager");
        assertEquals("Packed Slider focus capability",
            "current".equals(System.getProperty("react.touch.sliderBridge")),
            sliderScopeManager.getNativeProps().containsKey("sliderContactFocus"));
      }
      textManager = new ReactTextViewManager();
      inputManager = new ReactTextInputManager();
      scrollManager = new ReactScrollViewManager();
      ReactInputTestRoot root = null;
      boolean choreographerInitialized = false;
      for (int step = 0; ; step++) {
        var request = read(directory.resolve("request-" + step + ".json"), step == 0 ? 300 : 45);
        if (request.optBoolean("done")) break;
        if (request.has("pointerEvents")) {
          ReactFeatureFlags.dispatchPointerEvents = false;
          boolean fabricTransport = request.optBoolean("fabricTransport");
          if (!choreographerInitialized && fabricTransport) {
            // Discrete dispatch is synchronous. Keep the JVM from scheduling frames for a JS batch consumer.
            ReactChoreographer.initialize(() -> new ChoreographerProvider.Choreographer() {
              @Override public void postFrameCallback(FrameCallback callback) {}
              @Override public void removeFrameCallback(FrameCallback callback) {}
            });
            choreographerInitialized = true;
          }
          if (mouseModifiers != null) mouseModifiers.invalidate();
          root = new ReactInputTestRoot(context, 1, fabricTransport ? application : null);
          if (Boolean.getBoolean("react.touch.mouseModifiers")) {
            mouseModifiers = (NativeModule) Class.forName("com.rnbaseui.keyboard.RnbaseMouseModifiers")
                .getConstructor(ReactApplicationContext.class).newInstance(application);
            mouseModifiers.initialize();
          }
          responder.clearJSResponder();
          views.clear();
          downTime = 0;
          if (request.getBoolean("pointerEvents")) root.enablePointerEvents();
          if (request.optBoolean("relayNativeGestures")) root.relayNativeGestures();
          activity.setContentView(root);
          controller.windowFocusChanged(true);
          DrawerSelectionTest.idle(16);
          assertTrue(root.isAttachedToWindow());
        }
        mount(root, request.getJSONObject("tree"), 0, 0, 0);
        root.takeEvents();
        var capture = request.optJSONObject("capture");
        var focus = request.optJSONObject("focus");
        var response = focus != null ? focusFrame(activity.getWindow(), root, request, focus)
            : capture != null ? captureFrame(root, capture)
            : request.has("scrollTag") ? scrollFrame(activity.getWindow(), root, request) : dispatch(root, request);
        var name = "response-" + step;
        var temporary = directory.resolve(name + ".tmp");
        Files.writeString(temporary, response.toString());
        Files.move(temporary, directory.resolve(name + ".json"), StandardCopyOption.ATOMIC_MOVE);
      }
    } finally {
      if (mouseModifiers != null) mouseModifiers.invalidate();
      ReactFeatureFlags.dispatchPointerEvents = false;
    }
  }

  private static ReactViewManager sliderManager(String name) throws Exception {
    return (ReactViewManager) Class.forName("com.rnbaseui.keyboard." + name)
        .getConstructor().newInstance();
  }

  private JSONObject focusFrame(Window window, ReactInputTestRoot root, JSONObject sample,
      JSONObject focus) throws Exception {
    var decor = window.getDecorView();
    var viewRoot = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
    if (focus.has("prepare")) {
      ReflectionHelpers.callInstanceMethod(viewRoot, "ensureTouchModeLocally",
          ClassParameter.from(boolean.class, false));
      View target = root.findViewById(focus.getInt("prepare"));
      assertTrue("Missing precondition focus host", target != null && target.isAttachedToWindow());
      assertTrue("Precondition host must take keyboard focus", target.requestFocus());
    }
    int before = focusedTag(window);
    var commands = focus.getJSONArray("commands");
    for (int i = 0; i < commands.length(); i++) {
      var command = commands.getJSONObject(i);
      var target = (ReactViewGroup) root.findViewById(command.getInt("tag"));
      assertTrue("Focus command target is attached", target != null && target.isAttachedToWindow());
      String name = command.getString("name");
      if (name.equals("focusSliderThumb")) {
        assertTrue("Focus command belongs to a packed scope",
            target.getClass().getSimpleName().equals("RnbaseHardwareKeyScope"));
        sliderScopeManager.receiveCommand(target, name, null);
      } else {
        manager.receiveCommand(target, name, null);
      }
    }
    int afterCommands = focusedTag(window);
    var result = sample.has("action") ? dispatch(root, sample, viewRoot)
        : new JSONObject().put("events", root.takeEvents());
    assertTrue("The mounted root has Window focus", root.hasWindowFocus());
    assertEquals(focusedTag(window), decor.findFocus() == null ? View.NO_ID : decor.findFocus().getId());
    var nodes = new JSONObject();
    var probes = focus.getJSONArray("probes");
    for (int i = 0; i < probes.length(); i++) {
      int tag = probes.getInt(i);
      View node = root.findViewById(tag);
      assertTrue("Inspected focus host is attached", node != null && node.isAttachedToWindow());
      assertEquals(ReactViewGroup.class, node.getClass());
      nodes.put(String.valueOf(tag), new JSONObject()
          .put("identity", System.identityHashCode(node)).put("focused", node.isFocused())
          .put("focusable", node.isFocusable()).put("touchFocusable", node.isFocusableInTouchMode()));
    }
    return result.put("focus", new JSONObject().put("before", before)
        .put("afterCommands", afterCommands).put("actual", focusedTag(window))
        .put("touchMode", root.isInTouchMode()).put("nodes", nodes));
  }

  private static int focusedTag(Window window) {
    View focus = window.getCurrentFocus();
    return focus == null ? View.NO_ID : focus.getId();
  }

  private JSONObject captureFrame(ReactInputTestRoot root, JSONObject probe) throws Exception {
    var target = (ReactViewGroup) views.get(probe.getInt("target"));
    var peer = views.get(probe.getInt("peer"));
    assertTrue(target.isAttachedToWindow());
    assertTrue(root.hasWindowFocus());
    var viewRoot = ReflectionHelpers.callInstanceMethod(root, "getViewRootImpl");
    var notices = new JSONArray();
    var observer = new View(context) {
      @Override public void onPointerCaptureChange(boolean captured) {
        super.onPointerCaptureChange(captured);
        notices.put(captured);
      }
    };
    observer.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
    target.addView(observer);
    boolean before = target.hasPointerCapture();
    var input = new JSONArray();
    String phase = probe.getString("phase");
    try {
      switch (phase) {
        case "focus" -> {
          var editor = (ReactEditText) views.get(probe.getInt("editor"));
          editor.setShowSoftInputOnFocus(false);
          inputManager.receiveCommand(editor, "focus", new JavaOnlyArray());
        }
        case "request" -> target.requestPointerCapture();
        case "release" -> target.releasePointerCapture();
        case "model-grant", "model-loss" ->
          // Inject the asynchronous window notification without claiming a system grant.
          ReflectionHelpers.callInstanceMethod(viewRoot, "dispatchPointerCaptureChanged",
              ClassParameter.from(boolean.class, phase.equals("model-grant")));
        case "relative-mouse", "relative-trackpad" ->
          capturedMotion(root, viewRoot, input, phase.equals("relative-trackpad"), probe.getInt("buttons"));
        default -> throw new IllegalArgumentException(phase);
      }
      DrawerSelectionTest.idle(phase.equals("request") || phase.equals("release") ? 0 : 16);
      var focus = root.findFocus();
      var result = new JSONObject()
          .put("phase", phase)
          .put("target", target.getId())
          .put("targetClass", target.getClass().getSimpleName())
          .put("focus", focus == null ? View.NO_ID : focus.getId())
          .put("inputChannel", ReflectionHelpers.callInstanceMethod(viewRoot, "getInputToken") != null)
          .put("before", before)
          .put("targetCapture", target.hasPointerCapture())
          .put("peerCapture", peer.hasPointerCapture())
          .put("notices", notices)
          .put("capturedInput", input);
      return new JSONObject().put("capture", result).put("events", root.takeEvents());
    } finally {
      target.removeView(observer);
    }
  }

  private static void capturedMotion(ReactInputTestRoot root, Object viewRoot, JSONArray input,
      boolean trackpad, int buttons) throws Exception {
    var focused = root.findFocus();
    assertTrue("captured motion needs a focused native host", focused != null && focused != root);
    var properties = new MotionEvent.PointerProperties();
    properties.id = 1;
    properties.toolType = trackpad ? MotionEvent.TOOL_TYPE_FINGER : MotionEvent.TOOL_TYPE_MOUSE;
    var coords = new MotionEvent.PointerCoords();
    coords.x = trackpad ? 73 : 9;
    coords.y = trackpad ? 51 : -4;
    if (trackpad) {
      coords.setAxisValue(MotionEvent.AXIS_RELATIVE_X, 9);
      coords.setAxisValue(MotionEvent.AXIS_RELATIVE_Y, -4);
    }
    int source = trackpad ? InputDevice.SOURCE_TOUCHPAD : InputDevice.SOURCE_MOUSE_RELATIVE;
    long time = SystemClock.uptimeMillis();
    var motion = MotionEvent.obtain(time, time, MotionEvent.ACTION_MOVE, 1,
        new MotionEvent.PointerProperties[] {properties}, new MotionEvent.PointerCoords[] {coords},
        0, buttons, 1, 1, 0, 0, source, 0);
    focused.setOnCapturedPointerListener((view, event) -> {
      try {
        input.put(new JSONObject().put("target", view.getId()).put("source", event.getSource())
            .put("tool", event.getToolType(0)).put("buttons", event.getButtonState())
            .put("x", event.getX()).put("y", event.getY())
            .put("relativeX", event.getAxisValue(MotionEvent.AXIS_RELATIVE_X))
            .put("relativeY", event.getAxisValue(MotionEvent.AXIS_RELATIVE_Y)));
      } catch (org.json.JSONException error) {
        throw new AssertionError(error);
      }
      return false;
    });
    try {
      ReflectionHelpers.callInstanceMethod(viewRoot, "dispatchInputEvent",
          ClassParameter.from(InputEvent.class, motion));
      DrawerSelectionTest.idle(16);
    } finally {
      focused.setOnCapturedPointerListener(null);
    }
  }

  private void mount(ViewGroup parent, JSONObject node, int index, int parentX, int parentY)
      throws Exception {
    int tag = node.getInt("tag");
    String name = node.getString("name");
    var view = views.computeIfAbsent(tag, key -> switch (name) {
      case "RCTView", "RCTScrollContentView" -> manager.createView(key, context, null, null, responder);
      case "RnbaseHardwareKeyScope" -> sliderScopeManager.createView(key, context, null, null, responder);
      case "RnbaseSliderControl" -> sliderControlManager.createView(key, context, null, null, responder);
      case "RCTText" -> textManager.createView(key, context, null, null, responder);
      case "AndroidTextInput" -> inputManager.createView(key, context, null, null, responder);
      case "RCTScrollView" -> scrollManager.createView(key, context, null, null, responder);
      default -> throw new IllegalArgumentException(name);
    });
    if (view.getParent() != parent || parent.indexOfChild(view) != index) {
      if (view.getParent() instanceof ViewGroup oldParent) oldParent.removeView(view);
      parent.addView(view, index);
    }
    view.setClickable(true);
    if (view instanceof ReactViewGroup group) {
      manager.setPointerMove(group, node.getBoolean("move"));
      manager.setPointerEvents(group, node.optString("pointerEvents", "auto"));
      var registration = node.optJSONObject("sliderRegistration");
      if (registration != null) {
        var props = new JavaOnlyMap();
        props.putInt("inputTag", registration.getInt("inputTag"));
        for (String property : List.of("sliderThumb", "sliderTabOnly", "sliderContactFocus",
            "sliderAccessibilityRange", "skipKeyboardTab")) {
          if (registration.has(property)) props.putBoolean(property, registration.getBoolean(property));
        }
        sliderScopeManager.updateProperties(group, new ReactStylesDiffMap(props));
      }
      var focusProps = node.optJSONObject("focusProps");
      if (focusProps != null) {
        var props = new JavaOnlyMap();
        for (String property : List.of("accessible", "focusable")) {
          if (focusProps.has(property)) props.putBoolean(property, focusProps.getBoolean(property));
        }
        if (focusProps.has("accessibilityRole")) {
          props.putString("accessibilityRole", focusProps.getString("accessibilityRole"));
        }
        manager.updateProperties(group, new ReactStylesDiffMap(props));
      }
    } else if (view instanceof ReactTextView text) {
      text.setText(node.getString("text"));
    }
    var rect = node.getJSONArray("rect");
    int x = rect.getInt(0);
    int y = rect.getInt(1);
    if (view instanceof ReactScrollView scroll) {
      var snap = node.getJSONObject("snap");
      scrollManager.setPagingEnabled(scroll, snap.getBoolean("paging"));
      scrollManager.setSnapToInterval(scroll, snap.getInt("interval"));
      var offsets = snap.optJSONArray("offsets");
      var nativeOffsets = offsets == null ? null : new JavaOnlyArray();
      if (offsets != null) for (int i = 0; i < offsets.length(); i++) nativeOffsets.pushInt(offsets.getInt(i));
      scrollManager.setSnapToOffsets(scroll, nativeOffsets);
      scrollManager.setScrollEventThrottle(scroll, 16);
      view.measure(View.MeasureSpec.makeMeasureSpec(rect.getInt(2), View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(rect.getInt(3), View.MeasureSpec.EXACTLY));
    }
    view.layout(x - parentX, y - parentY, x - parentX + rect.getInt(2), y - parentY + rect.getInt(3));
    var children = node.getJSONArray("children");
    if (view instanceof ViewGroup group) {
      for (int child = 0; child < children.length(); child++) {
        mount(group, children.getJSONObject(child), child, x, y);
      }
      while (group.getChildCount() > children.length()) group.removeViewAt(children.length());
    } else {
      assertEquals(0, children.length());
    }
  }

  private JSONObject scrollFrame(Window window, ReactInputTestRoot root, JSONObject sample) throws Exception {
    var scroll = (ReactScrollView) views.get(sample.getInt("scrollTag"));
    var responderChanges = sample.getJSONArray("responders");
    for (int i = 0; i < responderChanges.length(); i++) {
      var change = responderChanges.getJSONObject(i);
      if (change.getBoolean("active")) {
        var target = views.get(change.getInt("tag"));
        responder.setJSResponder(target.getId(), change.getBoolean("block") ? target.getParent() : null);
      } else {
        responder.clearJSResponder();
      }
    }
    var commands = sample.getJSONArray("commands");
    for (int i = 0; i < commands.length(); i++) {
      var command = commands.getJSONObject(i);
      int tag = command.getInt("tag");
      String name = command.getString("name");
      if (views.get(tag) instanceof ReactEditText editor) {
        assertTrue("Expected an editor focus command", name.equals("focus") || name.equals("blur"));
        inputManager.receiveCommand(editor, name, new JavaOnlyArray());
        continue;
      }
      assertEquals(scroll.getId(), tag);
      var args = command.getJSONArray("args");
      scrollManager.receiveCommand(scroll, name,
          JavaOnlyArray.of(args.getDouble(0), args.getDouble(1), args.getBoolean(2)));
    }
    boolean observeFocus = sample.optBoolean("observeEditorFocus");
    Object viewRoot = observeFocus
        ? ReflectionHelpers.callInstanceMethod(window.getDecorView(), "getViewRootImpl") : null;
    var result = sample.has("action") ? dispatch(root, sample, viewRoot)
        : new JSONObject().put("events", root.takeEvents());
    if (mouseModifiers != null) {
      var events = result.getJSONArray("events");
      for (int i = 0; i < events.length(); i++) {
        var event = events.getJSONObject(i);
        if (!event.getString("type").equals("topTouchStart")) continue;
        var touch = event.getJSONObject("payload");
        event.put("nonPrimaryPress", mouseModifiers.getClass()
            .getMethod("isNonPrimaryPress", double.class, double.class, double.class, double.class)
            .invoke(mouseModifiers, touch.getDouble("targetSurface"), touch.getDouble("target"),
                touch.getDouble("identifier"), touch.getDouble("timestamp")));
      }
    }
    if (observeFocus) {
      assertTrue(root.hasWindowFocus());
      View focused = window.getCurrentFocus();
      assertEquals(focused, root.findFocus());
      result.put("editorFocus", new JSONObject().put("tag", focusedTag(window))
          .put("identity", System.identityHashCode(focused)).put("isEditor", focused instanceof ReactEditText)
          .put("pointerEvents", ReactFeatureFlags.dispatchPointerEvents));
    }
    List<Integer> offsets = ReflectionHelpers.getField(scroll, "snapOffsets");
    int interval = ReflectionHelpers.getField(scroll, "snapInterval");
    boolean paging = ReflectionHelpers.getField(scroll, "pagingEnabled");
    int owner = ReflectionHelpers.getField(responder, "currentJSResponder");
    boolean blocksNative = ReflectionHelpers.getField(responder, "viewParentBlockingNativeResponder") != null;
    return result.put("scroll", new JSONObject()
        .put("x", scroll.getScrollX()).put("y", scroll.getScrollY())
        .put("width", scroll.getWidth()).put("height", scroll.getHeight())
        .put("contentHeight", scroll.getChildAt(0).getHeight()).put("interval", interval)
        .put("offsets", offsets == null ? JSONObject.NULL : new JSONArray(offsets))
        .put("paging", paging).put("owner", owner).put("blocksNative", blocksNative));
  }

  private JSONObject dispatch(ReactInputTestRoot root, JSONObject sample) throws Exception {
    return dispatch(root, sample, null);
  }

  private JSONObject dispatch(ReactInputTestRoot root, JSONObject sample, Object viewRoot)
      throws Exception {
    var contacts = sample.getJSONArray("contacts");
    int actionIndex = sample.optInt("index");
    int action = sample.getInt("action") | (actionIndex << MotionEvent.ACTION_POINTER_INDEX_SHIFT);
    int tool = sample.getInt("tool");
    int source = switch (tool) {
      case MotionEvent.TOOL_TYPE_MOUSE -> InputDevice.SOURCE_MOUSE;
      case MotionEvent.TOOL_TYPE_STYLUS -> InputDevice.SOURCE_STYLUS;
      default -> InputDevice.SOURCE_TOUCHSCREEN;
    };
    var properties = new MotionEvent.PointerProperties[contacts.length()];
    var coordinates = new MotionEvent.PointerCoords[contacts.length()];
    for (int i = 0; i < contacts.length(); i++) {
      var contact = contacts.getJSONArray(i);
      properties[i] = new MotionEvent.PointerProperties();
      properties[i].id = contact.getInt(0);
      properties[i].toolType = tool;
      coordinates[i] = new MotionEvent.PointerCoords();
      coordinates[i].x = (float) contact.getDouble(1);
      coordinates[i].y = (float) contact.getDouble(2);
      coordinates[i].pressure = 1;
    }
    var hit = coordinates[actionIndex];
    int hitTag = TouchTargetHelper.findTargetTagForTouch(hit.x, hit.y, root);
    if (viewRoot != null) {
      int[] origin = new int[2];
      root.getLocationInWindow(origin);
      for (var point : coordinates) {
        point.x += origin[0];
        point.y += origin[1];
      }
    }
    long now = sample.optLong("eventTime", SystemClock.uptimeMillis());
    if (action == MotionEvent.ACTION_DOWN) downTime = now;
    int flags = sample.optBoolean("canceled") ? MotionEvent.FLAG_CANCELED : 0;
    var motion = MotionEvent.obtain(downTime, now, action, contacts.length(), properties, coordinates,
        0, sample.optInt("buttons"), 1, 1, 0, 0, source, flags);
    try {
      if (motion.getActionMasked() == MotionEvent.ACTION_POINTER_UP) {
        assertEquals(flags, motion.getFlags() & MotionEvent.FLAG_CANCELED);
      }
      assertEquals(now, motion.getEventTime());
      assertEquals(downTime, motion.getDownTime());
      if (viewRoot != null) {
        ReflectionHelpers.callInstanceMethod(viewRoot, "dispatchInputEvent",
            ClassParameter.from(InputEvent.class, motion));
      } else if (motion.getActionMasked() == MotionEvent.ACTION_HOVER_MOVE) root.dispatchGenericMotionEvent(motion);
      else root.dispatchTouchEvent(motion);
      DrawerSelectionTest.idle(16);
    } finally {
      if (viewRoot == null) motion.recycle();
    }
    return new JSONObject().put("hit", hitTag).put("eventTime", now).put("events", root.takeEvents());
  }

  private static JSONObject read(Path file, int timeoutSeconds) throws Exception {
    long end = System.nanoTime() + timeoutSeconds * 1_000_000_000L;
    while (!Files.exists(file) && System.nanoTime() < end) Thread.sleep(10);
    assertTrue("Missing exchange request " + file, Files.exists(file));
    return new JSONObject(Files.readString(file));
  }
}
