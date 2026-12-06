package com.rnbaseui.keyboard;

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
import android.widget.FrameLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.JSKeyDispatcher;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.ViewManager;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.scroll.ReactHorizontalScrollContainerViewManager;
import com.facebook.react.views.scroll.ReactHorizontalScrollViewManager;
import com.facebook.react.views.scroll.ReactScrollViewManager;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.textinput.ReactTextInputManager;
import com.facebook.react.views.text.ReactTextView;
import com.facebook.react.views.text.ReactTextViewManager;
import com.facebook.react.views.view.ReactViewManager;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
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
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class,
})
public class ToolbarFocusTest {
  private static final int SURFACE = 1;
  private static final JSResponderHandler responder = new JSResponderHandler();

  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class EventBoundary {
    @Implementation protected static EventDispatcher getEventDispatcher(ReactContext context) {
      return getEventDispatcherForReactTag(context, 0);
    }

    @Implementation protected static EventDispatcher getEventDispatcherForReactTag(ReactContext context, int tag) {
      return AndroidMenuTabBridgeTest.EventBridge.getEventDispatcherForReactTag(context, tag);
    }

    @Implementation protected static UIManager getUIManagerForReactTag(ReactContext context, int tag) {
      return null;
    }
  }

  @Test public void exchangePackedToolbarEvents() throws Exception {
    runExchange("rnbase.toolbarFocusExchange");
  }

  @Test @GraphicsMode(GraphicsMode.Mode.NATIVE)
  public void exchangePackedCompositeEditorEvents() throws Exception {
    runExchange("rnbase.compositeEditorExchange");
  }

  private static void runExchange(String property) throws Exception {
    String path = System.getProperty(property);
    Assume.assumeNotNull(path);
    Path directory = Path.of(path);
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    if (Boolean.getBoolean("rnbase.toolbarDefaultFlags")) {
      assertFalse(ReactNativeFeatureFlags.enableKeyEvents());
      assertFalse(ReactNativeFeatureFlags.enableImperativeFocus());
      assertFalse(ReactNativeFeatureFlags.enableImperativeEvents());
    } else {
      ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
        @Override public boolean enableKeyEvents() { return Boolean.parseBoolean(System.getProperty("rnbase.toolbarGenericKeys", "true")); }
        @Override public boolean enableImperativeFocus() { return true; }
        @Override public boolean enableImperativeEvents() { return true; }
      });
    }
    try (var startup = Robolectric.buildActivity(Activity.class).setup().visible()) {
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(startup.get());
    }
    write(directory.resolve("android-ready.json"), new JSONObject());
    JSONArray scenarios = read(directory.resolve("scenarios.json"), 300).getJSONArray("ids");
    for (int index = 0; index < scenarios.length(); index++) {
      String id = scenarios.getString(index);
      replay(directory, id);
    }
  }

  private static void replay(Path directory, String id) throws Exception {
    JSONObject plan = read(directory.resolve(id + "-plan.json"));
    boolean pointerInput = plan.optBoolean("pointerInput");
    boolean previousPointerEvents = ReactFeatureFlags.dispatchPointerEvents;
    if (pointerInput) ReactFeatureFlags.dispatchPointerEvents = plan.optBoolean("pointerEvents", true);
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var react = new BridgeReactContext(activity) {
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "Toolbar", SURFACE);
      var keys = new JSKeyDispatcher();
      boolean genericKeys = ReactNativeFeatureFlags.enableKeyEvents();
      ViewGroup container = pointerInput ? PopupFinalFocusTest.inputRoot(context, genericKeys) : new FrameLayout(activity) {
        @Override public boolean dispatchKeyEvent(KeyEvent event) {
          if (genericKeys) {
            View source = findFocus();
            keys.setFocusedView(source == null ? View.NO_ID : source.getId());
            keys.handleKeyEvent(event, EventBoundary.getEventDispatcher(context), SURFACE);
          }
          return super.dispatchKeyEvent(event);
        }
      };
      activity.setContentView(container);
      controller.windowFocusChanged(true);
      var view = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(view, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new Projection(context, container, plan.optBoolean("vertical"));
      projection.update(plan.getJSONObject("tree"));
      assertTrue(id + " starting view", container.findViewById(plan.getInt("start")).requestFocus());
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
      JSONArray steps = plan.getJSONArray("steps");
      int button = plan.optInt("button", View.NO_ID);
      boolean traceEditor = plan.optBoolean("traceEditor");
      boolean tracePointer = plan.optBoolean("tracePointer");
      boolean traceHostDetails = tracePointer || plan.optBoolean("traceHostDetails");
      var trackedHosts = plan.optJSONObject("trackedHosts");
      for (int index = 0; index < steps.length(); index++) {
        var step = steps.getJSONObject(index);
        View source = view.findFocus();
        JSONArray selection = step.optJSONArray("selection");
        if (selection != null && source instanceof ReactEditText editor) {
          editor.setSelection(selection.getInt(0), selection.getInt(1));
        }
        String prefix = id + "-" + index;
        write(directory.resolve(prefix + "-before.json"), frame(view, button, pointerInput, traceEditor, traceHostDetails, projection, activity, trackedHosts));
        var commit = read(directory.resolve(prefix + "-start.json"));
        projection.apply(commit);
        String pointer = step.optString("pointer");
        boolean click = !pointer.isEmpty();
        boolean hover = step.optBoolean("hover");
        int toolType = "touch".equals(pointer)
            ? MotionEvent.TOOL_TYPE_FINGER : MotionEvent.TOOL_TYPE_MOUSE;
        long downTime = SystemClock.uptimeMillis();
        var down = click || step.has("multiple") ? null : key(step);
        View pointerTarget = click ? container.findViewById(step.has("target")
            ? trackedHosts.getInt(step.getString("target")) : button) : null;
        var downContact = tracePointer && click ? contact(pointerTarget) : null;
        if (click) {
          PopupFinalFocusTest.pointer(window, pointerTarget,
              hover ? MotionEvent.ACTION_HOVER_MOVE : MotionEvent.ACTION_DOWN, downTime, toolType);
        } else if (down != null) {
          dispatch(window, down);
        }
        var downFrame = frame(view, button, pointerInput, traceEditor, traceHostDetails, projection, activity, trackedHosts);
        if (downContact != null) downFrame.put("contact", downContact);
        write(directory.resolve(prefix + "-down.json"), downFrame);
        projection.apply(read(directory.resolve(prefix + "-down-commit.json")));
        write(directory.resolve(prefix + "-settled.json"), frame(view, button, pointerInput, traceEditor, traceHostDetails, projection, activity, trackedHosts));
        projection.apply(read(directory.resolve(prefix + "-settled-commit.json")));
        var upContact = tracePointer && click && !hover ? contact(pointerTarget) : null;
        if (click && !hover) {
          PopupFinalFocusTest.pointer(window, pointerTarget, MotionEvent.ACTION_UP, downTime, toolType);
        } else if (down != null) {
          dispatch(window, KeyEvent.changeAction(down, KeyEvent.ACTION_UP));
        }
        var upFrame = frame(view, button, pointerInput, traceEditor, traceHostDetails, projection, activity, trackedHosts);
        if (upContact != null) upFrame.put("contact", upContact);
        write(directory.resolve(prefix + "-up.json"), upFrame);
        projection.apply(read(directory.resolve(prefix + "-up-commit.json")));
        if (traceHostDetails) {
          write(directory.resolve(prefix + "-after.json"), frame(view, button, pointerInput, traceEditor, true, projection, activity, trackedHosts));
          projection.apply(read(directory.resolve(prefix + "-after-commit.json")));
        }
      }
    } finally {
      if (pointerInput) ReactFeatureFlags.dispatchPointerEvents = previousPointerEvents;
    }
  }

  private static JSONObject contact(View view) throws Exception {
    var point = PopupFinalFocusTest.centerInWindow(view);
    return new JSONObject().put("tag", view.getId()).put("x", point.x).put("y", point.y);
  }

  private static JSONObject frame(View decor, int button, boolean pointerInput, boolean traceEditor,
      boolean traceHostDetails, Projection projection, Activity activity, JSONObject trackedHosts) throws Exception {
    var events = pointerInput || traceHostDetails ? PopupFinalFocusTest.collectEvents(false, traceHostDetails) : null;
    var frame = result(decor, button);
    if (events != null) frame.put("events", events);
    if (traceHostDetails) {
      assertSame("Window focus agrees with the decor", decor.findFocus(), activity.getWindow().getCurrentFocus());
      frame.put("touchMode", decor.isInTouchMode());
    }
    if (traceEditor) {
      View focused = decor.findFocus();
      assertSame("Window focus agrees with the decor", focused, activity.getWindow().getCurrentFocus());
      frame.put("genericKeys", ReactNativeFeatureFlags.enableKeyEvents());
      if (focused != null) {
        assertSame("the committed native host holds focus", projection.mounted.get(focused.getId()), focused);
        frame.put("focusClass", focused.getClass().getSimpleName())
            .put("focusIdentity", System.identityHashCode(focused));
      } else {
        assertTrue("only a pointer sequence can transiently clear focus", pointerInput);
      }
    }
    if (trackedHosts != null) {
      var hosts = new JSONObject();
      for (var keys = trackedHosts.keys(); keys.hasNext();) {
        String key = keys.next();
        int tag = trackedHosts.getInt(key);
        View view = decor.findViewById(tag);
        assertSame("the original native host is attached", projection.mounted.get(tag), view);
        assertTrue("the projected host is attached", view != null && view.isAttachedToWindow());
        var state = new JSONObject().put("identity", System.identityHashCode(view));
        if (!traceEditor || traceHostDetails) {
          var info = view.createAccessibilityNodeInfo();
          state.put("checked", info.isChecked());
          if (traceHostDetails) {
            state.put("enabled", info.isEnabled()).put("viewEnabled", view.isEnabled())
                .put("accessibilityClass", info.getClassName()).put("checkable", info.isCheckable());
          }
        }
        if (traceEditor || traceHostDetails) {
          state.put("focusable", view.isFocusable())
              .put("touchFocusable", view.isFocusableInTouchMode())
              .put("className", view.getClass().getSimpleName());
          if (view instanceof ReactEditText editor) {
            state.put("hasKeyListener", editor.getKeyListener() != null)
                .put("editable", editor.isEnabled() && editor.getKeyListener() != null)
                .put("text", editor.getText().toString());
          }
        }
        hosts.put(key, state);
      }
      frame.put("trackedHosts", hosts);
    }
    return frame;
  }

  private static KeyEvent key(JSONObject step) throws Exception {
    String name = step.getString("key");
    int code = switch (name) {
      case "Tab" -> KeyEvent.KEYCODE_TAB;
      case "ArrowLeft" -> KeyEvent.KEYCODE_DPAD_LEFT;
      case "ArrowRight" -> KeyEvent.KEYCODE_DPAD_RIGHT;
      case "ArrowUp" -> KeyEvent.KEYCODE_DPAD_UP;
      case "ArrowDown" -> KeyEvent.KEYCODE_DPAD_DOWN;
      case "Enter" -> KeyEvent.KEYCODE_ENTER;
      case " " -> KeyEvent.KEYCODE_SPACE;
      case "Escape" -> KeyEvent.KEYCODE_ESCAPE;
      case "A" -> KeyEvent.KEYCODE_A;
      default -> throw new AssertionError("Unknown key: " + name);
    };
    long time = SystemClock.uptimeMillis();
    return new KeyEvent(time, time, KeyEvent.ACTION_DOWN, code, 0,
        step.optBoolean("shift") ? KeyEvent.META_SHIFT_ON : 0, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
  }

  private static void dispatch(Object window, KeyEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }

  static JSONObject result(View window) throws Exception {
    return result(window, View.NO_ID);
  }

  private static JSONObject result(View window, int button) throws Exception {
    var records = new JSONArray();
    var events = AndroidMenuTabBridgeTest.EventBridge.events;
    for (var event : events) {
      var data = event.internal_getEventData$ReactAndroid();
      records.put(new JSONObject().put("type", event.getEventName()).put("tag", event.getViewTag())
          .put("payload", data == null ? new JSONObject() : toJson(data)));
    }
    events.clear();
    View focused = window.findFocus();
    JSONObject result = new JSONObject().put("focus", focused == null ? View.NO_ID : focused.getId())
        .put("events", records);
    if (button != View.NO_ID && focused != null && focused.getId() == button) {
      var info = focused.createAccessibilityNodeInfo();
      result.put("accessibilityEnabled", info.isEnabled());
      result.put("accessibilityLabel", info.getContentDescription());
    }
    if (focused instanceof ReactEditText editor) {
      result.put("selection", new JSONArray().put(editor.getSelectionStart()).put(editor.getSelectionEnd()));
      result.put("text", editor.getText().toString());
      result.put("editorEditable", editor.getKeyListener() != null);
    }
    return result;
  }

  private static JSONObject read(Path file) throws Exception {
    return read(file, 45);
  }

  static JSONObject read(Path file, int timeoutSeconds) throws Exception {
    long deadline = System.nanoTime() + timeoutSeconds * 1_000_000_000L;
    while (!Files.isRegularFile(file) && System.nanoTime() < deadline) Thread.sleep(10);
    return new JSONObject(Files.readString(file));
  }

  static void write(Path file, JSONObject content) throws Exception {
    Path temporary = file.resolveSibling(file.getFileName() + ".tmp");
    Files.writeString(temporary, content.toString());
    Files.move(temporary, file, StandardCopyOption.ATOMIC_MOVE);
  }

  static final class Projection {
    final ThemedReactContext context;
    final ViewGroup container;
    final boolean vertical;
    final boolean initializeEditorState;
    final Map<Integer, JSONObject> previous = new HashMap<>();
    final Map<Integer, ViewManager<?, ?>> managers = new HashMap<>();
    final ReactViewManager views = new ReactViewManager();
    final ReactTextViewManager texts = new ReactTextViewManager();
    final ReactTextInputManager editors = new ReactTextInputManager();
    final ReactScrollViewManager scrollViews = new ReactScrollViewManager();
    final ReactHorizontalScrollViewManager horizontalScrollViews = new ReactHorizontalScrollViewManager();
    final ReactHorizontalScrollContainerViewManager horizontalScrollContent =
        new ReactHorizontalScrollContainerViewManager();
    final RnbaseDisabledFocusManager disabledFocus = new RnbaseDisabledFocusManager();
    final RnbaseHardwareKeyScopeManager scopes = new RnbaseHardwareKeyScopeManager();
    final Map<Integer, View> mounted = new HashMap<>();
    boolean reconcileChildOrder;

    Projection(ThemedReactContext context, ViewGroup container, boolean vertical) {
      this(context, container, vertical, false);
    }

    Projection(ThemedReactContext context, ViewGroup container, boolean vertical, boolean initializeEditorState) {
      this.context = context;
      this.container = container;
      this.vertical = vertical;
      this.initializeEditorState = initializeEditorState;
    }

    void update(JSONObject tree) throws Exception {
      mount(tree);
      layout(container, 0, false);
      shadowOf(Looper.getMainLooper()).idle();
    }

    void mount(JSONObject tree) throws Exception {
      sync(container, tree, 0);
    }

    void apply(JSONObject commit) throws Exception {
      update(commit.getJSONObject("tree"));
      applyCommands(commit.getJSONArray("commands"));
    }

    void applyCommands(JSONArray commands) throws Exception {
      for (int i = 0; i < commands.length(); i++) {
        var command = commands.getJSONObject(i);
        View target = mounted.get(command.getInt("tag"));
        if (target != null && target.isAttachedToWindow()) {
          command(managers.get(target.getId()), target, command.getString("name"), command.getJSONArray("args"));
        }
      }
      shadowOf(Looper.getMainLooper()).idle();
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private void command(ViewManager manager, View view, String name, JSONArray args) throws Exception {
      manager.receiveCommand(view, name, (JavaOnlyArray) nativeValue(args));
    }

    private ViewManager<?, ?> manager(String name) {
      return switch (name) {
        case "AndroidTextInput" -> editors;
        case "RCTText" -> texts;
        case "RCTScrollView" -> scrollViews;
        case "AndroidHorizontalScrollView" -> horizontalScrollViews;
        case "AndroidHorizontalScrollContentView" -> horizontalScrollContent;
        case "RnbaseDisabledFocusRegistration" -> disabledFocus;
        case "RnbaseHardwareKeyScope" -> scopes;
        case "RnbaseRadioGroup" -> archiveManager("RnbaseRadioGroupManager");
        case "RnbaseSliderControl" -> archiveManager("RnbaseSliderControlManager");
        case "RnbaseNumberFieldWheel" -> archiveManager("RnbaseNumberFieldWheelManager");
        case "RnbaseToolbarFocus" -> archiveManager("RnbaseToolbarFocusManager");
        default -> views;
      };
    }

    // The fixture must compile against archives that predate either manager.
    private ViewManager<?, ?> archiveManager(String name) {
      try {
        return (ViewManager<?, ?>) Class.forName("com.rnbaseui.keyboard." + name)
            .getConstructor().newInstance();
      } catch (ReflectiveOperationException error) {
        throw new AssertionError(error);
      }
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private void sync(ViewGroup parent, JSONObject spec, int index) throws Exception {
      int tag = spec.getInt("tag");
      JSONObject props = spec.getJSONObject("props");
      ViewManager manager = manager(spec.getString("name"));
      View current = mounted.get(tag);
      if (current == null) {
        current = manager.createView(tag, context, new ReactStylesDiffMap((JavaOnlyMap) nativeValue(props)), null, responder);
        if (current instanceof ReactEditText editor) {
          if (!props.optBoolean("multiline")) editor.setSingleLine();
          editor.setShowSoftInputOnFocus(false);
          if (initializeEditorState) {
            // Match Fabric's initial text write without advancing the native edit counter.
            command(manager, editor, "setTextAndSelection",
                new JSONArray().put(0).put(props.optString("text")).put(-1).put(-1));
          } else {
            editor.setText(props.optString("text"));
            if (props.has("focusable")) editor.setFocusable(props.getBoolean("focusable"));
          }
        }
        mounted.put(tag, current);
        managers.put(tag, manager);
      } else {
        JSONObject old = previous.get(tag);
        JavaOnlyMap changed = new JavaOnlyMap();
        for (var keys = props.keys(); keys.hasNext();) {
          String key = keys.next();
          if (!String.valueOf(old.opt(key)).equals(String.valueOf(props.get(key)))) {
            put(changed, key, nativeValue(props.get(key)));
          }
        }
        for (var keys = old.keys(); keys.hasNext();) {
          String key = keys.next();
          if (!props.has(key)) changed.putNull(key);
        }
        if (!changed.toHashMap().isEmpty()) {
          manager.updateProperties(current, new ReactStylesDiffMap(changed));
        }
      }
      if (current instanceof ReactTextView text) {
        // The committed plain-text children supply the string normally delivered in Fabric state.
        var value = new StringBuilder();
        JSONArray children = spec.getJSONArray("children");
        for (int i = 0; i < children.length(); i++) {
          value.append(children.getJSONObject(i).getJSONObject("props").optString("text"));
        }
        if (!value.toString().contentEquals(text.getText())) text.setText(value.toString());
      }
      previous.put(tag, props);
      if (current.getParent() == null) parent.addView(current, index);
      else if (reconcileChildOrder && parent.indexOfChild(current) != index) {
        parent.removeView(current);
        parent.addView(current, index);
      }
      if (!(current instanceof ViewGroup group)) return;
      JSONArray children = spec.getJSONArray("children");
      for (int i = group.getChildCount() - 1; i >= 0; i--) {
        View child = group.getChildAt(i);
        boolean kept = false;
        for (int j = 0; j < children.length(); j++) {
          kept |= children.getJSONObject(j).getInt("tag") == child.getId();
        }
        if (!kept) group.removeViewAt(i);
      }
      for (int i = 0; i < children.length(); i++) sync(group, children.getJSONObject(i), i);
    }

    private int layout(View view, int offset, boolean inToolbar) throws Exception {
      JSONObject props = previous.get(view.getId());
      String id = props == null ? "" : props.optString("testID");
      boolean registration = managers.get(view.getId()) == disabledFocus
          || (managers.get(view.getId()) == scopes && id.isEmpty());
      if (registration) {
        view.layout(0, 0, 0, 0);
        return 0;
      }
      boolean horizontal = inToolbar && !vertical;
      boolean beginsToolbar = id.equals("toolbar") || id.equals("composite") || (!inToolbar && id.equals("toggle-group"));
      int size = 0;
      if (view instanceof ViewGroup group && !view.isFocusable()) {
        for (int index = 0; index < group.getChildCount(); index++) {
          size += layout(group.getChildAt(index), size, inToolbar || beginsToolbar);
        }
      }
      size = Math.max(48, size);
      int width = horizontal ? size : beginsToolbar && !vertical ? 450 : 240;
      int height = horizontal || beginsToolbar && !vertical ? 48 : size;
      view.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
      int left = horizontal ? offset : 0;
      int top = horizontal ? 0 : offset;
      if (view != container) view.layout(left, top, left + width, top + height);
      return beginsToolbar && !vertical ? 48 : size;
    }
  }

  private static Object nativeValue(Object value) throws Exception {
    if (value instanceof JSONObject object) {
      var result = new JavaOnlyMap();
      for (var keys = object.keys(); keys.hasNext();) {
        String key = keys.next();
        put(result, key, nativeValue(object.get(key)));
      }
      return result;
    }
    if (value instanceof JSONArray array) {
      var result = new JavaOnlyArray();
      for (int index = 0; index < array.length(); index++) {
        Object item = nativeValue(array.get(index));
        if (item instanceof Number number) result.pushInt(number.intValue());
        else if (item instanceof String string) result.pushString(string);
        else if (item instanceof Boolean bool) result.pushBoolean(bool);
        else if (item instanceof JavaOnlyMap map) result.pushMap(map);
        else result.pushNull();
      }
      return result;
    }
    return value == JSONObject.NULL ? null : value;
  }

  static Object toJson(Object value) throws Exception {
    if (value instanceof ReadableMap map) {
      var json = new JSONObject();
      for (var entry : map.toHashMap().entrySet()) json.put(entry.getKey(), toJson(entry.getValue()));
      return json;
    }
    if (value instanceof ReadableArray array) {
      var json = new JSONArray();
      for (Object item : array.toArrayList()) json.put(toJson(item));
      return json;
    }
    return value == null ? JSONObject.NULL : value;
  }

  private static void put(JavaOnlyMap map, String key, Object value) {
    if (value == null) map.putNull(key);
    else if (value instanceof Number number) map.putDouble(key, number.doubleValue());
    else if (value instanceof Boolean flag) map.putBoolean(key, flag);
    else if (value instanceof String text) map.putString(key, text);
    else if (value instanceof JavaOnlyMap object) map.putMap(key, object);
    else if (value instanceof JavaOnlyArray array) map.putArray(key, array);
  }
}
