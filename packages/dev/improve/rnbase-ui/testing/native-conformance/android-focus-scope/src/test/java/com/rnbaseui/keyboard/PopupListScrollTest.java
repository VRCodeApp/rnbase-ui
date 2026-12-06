package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityManager;
import android.widget.FrameLayout;
import android.widget.ScrollView;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.JSKeyDispatcher;
import com.facebook.react.uimanager.JSPointerDispatcher;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
import com.facebook.react.uimanager.ViewManager;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.util.ReactFindViewUtil;
import com.facebook.react.views.scroll.ReactScrollView;
import com.facebook.react.views.scroll.ReactScrollViewManager;
import com.facebook.react.views.text.ReactTextView;
import com.facebook.react.views.text.ReactTextViewManager;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.textinput.ReactTextInputManager;
import com.facebook.react.views.view.ReactViewManager;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Assume;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.annotation.RealObject;
import org.robolectric.shadows.ShadowMotionEvent;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp-mdpi", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupListScrollTest.MouseCursor.class, TextPopupFieldWindowTest.ReactStrings.class,
})
public class PopupListScrollTest {
  @Implements(MotionEvent.class)
  public static class MouseCursor extends ShadowMotionEvent {
    @RealObject private MotionEvent event;
    @Implementation protected float getXCursorPosition() { return event.getX(); }
    @Implementation protected float getYCursorPosition() { return event.getY(); }
  }

  @Test public void exchangePackedPopupLists() throws Exception {
    String path = System.getProperty("rnbase.popupScrollExchange");
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    Path directory = Path.of(path);
    var scenarios = new JSONArray(read(directory.resolve("scenarios.json")));
    for (int index = 0; index < scenarios.length(); index++) {
      replay(directory, scenarios.getString(index));
    }
  }

  private static void replay(Path directory, String id) throws Exception {
    boolean lateSelection = id.startsWith("combobox-late-");
    boolean trailingSpace = id.equals("select-typeahead-trailing-space");
    boolean pointerEvents = !(trailingSpace || lateSelection) || Boolean.parseBoolean(
        System.getProperty("rnbase.popupScrollPointerEvents", "true"));
    boolean navigationDefault = id.contains("-navigation-default");
    boolean rovingMenu = id.startsWith("menu-roving-") || id.startsWith("menu-forward-tab-");
    boolean enableGenericKeys = Boolean.parseBoolean(System.getProperty("rnbase.popupScrollGenericKeys", "true"))
        && !id.equals("menu-space-no-generic");
    boolean useDefaultFlags = !enableGenericKeys &&
        (navigationDefault || Boolean.getBoolean("rnbase.popupScrollDefaultFlags"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    if (!useDefaultFlags) {
      ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
        @Override public boolean enableKeyEvents() { return enableGenericKeys; }
        @Override public boolean enableImperativeFocus() { return true; }
        @Override public boolean enableImperativeEvents() { return true; }
        @Override public boolean enableCustomFocusSearchOnClippedElementsAndroid() {
          // The pre-repair single-item case can request the C++ clipped-node search.
          // It can also be replayed with just Android's stock View focus search.
          return Boolean.parseBoolean(System.getProperty("rnbase.popupScrollClippedFocus", "true"))
              && super.enableCustomFocusSearchOnClippedElementsAndroid();
        }
      });
    }
    assertEquals(enableGenericKeys, ReactNativeFeatureFlags.enableKeyEvents());
    assertEquals(!useDefaultFlags, ReactNativeFeatureFlags.enableImperativeFocus());
    boolean previousPointerEvents = ReactFeatureFlags.dispatchPointerEvents;
    if (lateSelection) ReactFeatureFlags.dispatchPointerEvents = pointerEvents;
    RnbaseMouseModifiers mouseObserver = null;
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Activity activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var react = lateSelection ? new ContextMenuReleaseTest.ReleaseContext(activity) : new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(react, activity, "PopupListScroll", 1);
      mouseObserver = lateSelection ? new RnbaseMouseModifiers(react) : null;
      if (mouseObserver != null) mouseObserver.initialize();
      var clickProbe = lateSelection ? ContextMenuReleaseTest.mousePressProbe("isPrimaryResponderClick") : null;
      var keys = new JSKeyDispatcher();
      var accessibilityEvents = new ArrayList<JSONArray>();
      EventDispatcher transport = ToolbarFocusTest.EventBoundary.getEventDispatcher(context);
      // Select's Pressable receives real mouse clicks through the stock responder stream.
      var root = trailingSpace || lateSelection
          ? PopupFinalFocusTest.inputRoot(context, enableGenericKeys, pointerEvents)
          : new FrameLayout(activity) {
        final JSPointerDispatcher pointer = new JSPointerDispatcher(this);

        @Override public boolean requestSendAccessibilityEvent(View child, AccessibilityEvent event) {
          if ((event.getContentChangeTypes() & AccessibilityEvent.CONTENT_CHANGE_TYPE_STATE_DESCRIPTION) != 0) {
            long source = ReflectionHelpers.callInstanceMethod(event, "getSourceNodeId");
            accessibilityEvents.add(new JSONArray().put(Long.toString(source)).put(event.getEventType())
                .put(event.getContentChangeTypes()));
          }
          return super.requestSendAccessibilityEvent(child, event);
        }

        @Override public boolean dispatchTouchEvent(MotionEvent event) {
          pointer.handleMotionEvent(event, transport, false);
          return super.dispatchTouchEvent(event);
        }

        @Override public boolean dispatchKeyEvent(KeyEvent event) {
          // The opening arrow belongs to the trigger's scope. Sending it through both
          // paths would queue competing focus commands and clear the stock View's press.
          boolean genericMenuKeys = (id.startsWith("menu-space-") || id.startsWith("menu-typeahead") || rovingMenu)
              && event.getKeyCode() != KeyEvent.KEYCODE_DPAD_DOWN;
          boolean genericKeys = enableGenericKeys && (navigationDefault || id.contains("-commit-")
              || id.endsWith("-dialog-escape")
              || id.startsWith("select-") || genericMenuKeys);
          if (genericKeys) {
            View focused = findFocus();
            keys.setFocusedView(focused == null ? View.NO_ID : focused.getId());
            keys.handleKeyEvent(event, transport, 1);
          }
          return super.dispatchKeyEvent(event);
        }
      };
      var ancestor = navigationDefault ? new NavigationScrollView(activity, root) : null;
      activity.setContentView(ancestor == null ? root : ancestor);
      controller.windowFocusChanged(true);
      var decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      root.setId(1);
      var pointer = new JSPointerDispatcher(root);
      var projection = new Projection(context, root, rovingMenu || id.contains("-boundary-") || id.contains("-commit-"));
      projection.rovingMenu = rovingMenu;
      KeyEvent held = null;
      long mouseDownTime = 0;
      AndroidMenuTabBridgeTest.EventBridge.events.clear();

      for (int step = 0; ; step++) {
        accessibilityEvents.clear();
        String prefix = id + "-" + step;
        var request = new JSONObject(read(directory.resolve(prefix + "-request.json")));
        var action = request.getJSONObject("action");
        String name = action.getString("name");
        if (name.equals("done")) break;
        if (step == 0 && request.optBoolean("observeActiveOption")) {
          shadowOf(activity.getSystemService(AccessibilityManager.class)).setEnabled(true);
        }
        boolean observeFocus = request.getBoolean("observeFocus");
        projection.layoutEvents = new JSONArray();
        projection.rejectedCommands = new JSONArray();
        projection.apply(request);
        if (ancestor != null) ancestor.resetKeyObservation();
        View focusBefore = ancestor == null ? root.findFocus() : ancestor.findFocus();
        int hit = View.NO_ID;
        switch (name) {
          case "focus" -> assertTrue(projection.mounted.get(action.getInt("tag")).requestFocus());
          case "user-scroll" -> projection.scroll.scrollTo(0, action.getInt("y"));
          case "position-ancestor" -> ancestor.scrollTo(0, 160);
          case "focus-navigation-control" -> assertTrue(ancestor.focusControl());
          case "down", "up" -> {
            if (name.equals("down")) {
              held = key(action.getString("key"), action.optString("modifier"), SystemClock.uptimeMillis());
            }
            assertNotNull(held);
            var event = name.equals("down") ? held : held instanceof OgonekKey
                ? new OgonekKey(held.getDownTime(), KeyEvent.ACTION_UP)
                : KeyEvent.changeAction(held, KeyEvent.ACTION_UP);
            if (action.optBoolean("canceled")) {
              event = KeyEvent.changeFlags(event, event.getFlags() | KeyEvent.FLAG_CANCELED);
            }
            ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
            if (name.equals("up")) held = null;
          }
          case "hover", "mouse-down", "mouse-up", "finger-down", "finger-up" -> {
            long time = SystemClock.uptimeMillis();
            if (name.endsWith("-down")) mouseDownTime = time;
            long downTime = name.endsWith("-up") && mouseDownTime != 0 ? mouseDownTime : time;
            var motion = motion(name, action.getInt("x"), action.getInt("y"), downTime, time);
            if (name.endsWith("-up")) mouseDownTime = 0;
            hit = TouchTargetHelper.findTargetTagForTouch(motion.getX(), motion.getY(), root);
            if (observeFocus && (lateSelection || !name.equals("hover"))) {
              int[] origin = new int[2];
              root.getLocationInWindow(origin);
              motion.offsetLocation(origin[0], origin[1]);
              // ViewRoot owns and recycles the queued input event.
              ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, motion));
            } else {
              pointer.handleMotionEvent(motion, transport, false);
              motion.recycle();
            }
          }
          case "settle" -> {}
          default -> throw new AssertionError(action);
        }
        // Let Android flush coalesced accessibility content changes after each committed frame.
        long idleMillis = request.optBoolean("observeActiveOption") && name.equals("settle") ? 150 : 17;
        shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(idleMillis));
        var result = projection.result(hit, observeFocus, true)
            .put("genericKeys", ReactNativeFeatureFlags.enableKeyEvents())
            .put("pointerEvents", pointerEvents)
            .put("imperativeFocus", ReactNativeFeatureFlags.enableImperativeFocus())
            .put("accessibilityEvents", new JSONArray(accessibilityEvents));
        if (ancestor != null) result.put("navigation", ancestor.observation(focusBefore));
        if (clickProbe != null) {
          ContextMenuReleaseTest.recordOwnership(result, mouseObserver, clickProbe, "topTouchEnd", "primaryResponderClick", false);
        }
        write(directory.resolve(prefix + "-result.json"), result);
      }
    } finally {
      if (mouseObserver != null) mouseObserver.invalidate();
      if (lateSelection) ReactFeatureFlags.dispatchPointerEvents = previousPointerEvents;
    }
  }

  private static final class NavigationScrollView extends ScrollView {
    private final View root;
    private final View control;
    private Boolean preImeHandled;
    private Boolean dispatchHandled;
    private Boolean defaultHandled;

    NavigationScrollView(Activity activity, View root) {
      super(activity);
      this.root = root;
      setSmoothScrollingEnabled(false);
      setFocusable(false);
      var content = new FrameLayout(activity);
      content.setMinimumHeight(1800);
      var position = new FrameLayout.LayoutParams(LayoutParams.MATCH_PARENT, 600);
      position.topMargin = 300;
      content.addView(root, position);
      control = new View(activity);
      control.setFocusableInTouchMode(true);
      control.setVisibility(View.INVISIBLE);
      var controlPosition = new FrameLayout.LayoutParams(40, 40);
      controlPosition.topMargin = 380;
      content.addView(control, controlPosition);
      addView(content);
    }

    boolean focusControl() {
      root.setVisibility(View.INVISIBLE);
      control.setVisibility(View.VISIBLE);
      return control.requestFocus();
    }

    void resetKeyObservation() {
      preImeHandled = dispatchHandled = defaultHandled = null;
    }

    @Override public boolean dispatchKeyEventPreIme(KeyEvent event) {
      preImeHandled = super.dispatchKeyEventPreIme(event);
      return preImeHandled;
    }

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
      dispatchHandled = super.dispatchKeyEvent(event);
      return dispatchHandled;
    }

    @Override public boolean executeKeyEvent(KeyEvent event) {
      defaultHandled = super.executeKeyEvent(event);
      return defaultHandled;
    }

    JSONObject observation(View focusBefore) throws Exception {
      return new JSONObject()
          .put("offset", getScrollY())
          .put("controlFocused", focusBefore == control)
          .put("focusBefore", focusBefore == null ? NO_ID : focusBefore.getId())
          .put("preImeHandled", preImeHandled == null ? JSONObject.NULL : preImeHandled)
          .put("dispatchHandled", dispatchHandled == null ? JSONObject.NULL : dispatchHandled)
          .put("defaultHandled", defaultHandled == null ? JSONObject.NULL : defaultHandled);
    }
  }

  private static KeyEvent key(String key, String modifier, long time) {
    int code = switch (key) {
      case "ArrowUp" -> KeyEvent.KEYCODE_DPAD_UP;
      case "ArrowDown" -> KeyEvent.KEYCODE_DPAD_DOWN;
      case "Enter" -> KeyEvent.KEYCODE_ENTER;
      case "Escape" -> KeyEvent.KEYCODE_ESCAPE;
      case "Tab" -> KeyEvent.KEYCODE_TAB;
      case "End" -> KeyEvent.KEYCODE_MOVE_END;
      case "Home" -> KeyEvent.KEYCODE_MOVE_HOME;
      case " " -> KeyEvent.KEYCODE_SPACE;
      case "9" -> KeyEvent.KEYCODE_9;
      default -> KeyEvent.KEYCODE_A + Character.toUpperCase(key.charAt(0)) - 'A';
    };
    int modifiers = switch (modifier) {
      case "Control" -> KeyEvent.META_CTRL_ON;
      case "Alt" -> KeyEvent.META_ALT_ON;
      case "Meta" -> KeyEvent.META_META_ON;
      case "Shift" -> KeyEvent.META_SHIFT_ON;
      default -> key.equals("I") ? KeyEvent.META_SHIFT_ON : 0;
    };
    return key.equals("ą") ? new OgonekKey(time, KeyEvent.ACTION_DOWN)
        : new KeyEvent(time, time, KeyEvent.ACTION_DOWN,
        code, 0, modifiers, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
  }

  // Model the character returned by a physical keyboard layout that maps this key to ą.
  // Android and RN still dispatch and consume the ordinary hardware key phases.
  private static class OgonekKey extends KeyEvent {
    OgonekKey(long time, int action) {
      super(time, time, action, KEYCODE_A, 0, 0, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
    }

    @Override public int getUnicodeChar() { return 'ą'; }
    @Override public int getUnicodeChar(int metaState) { return 'ą'; }
    @Override public boolean isPrintingKey() { return true; }
  }

  private static MotionEvent motion(String name, int x, int y, long downTime, long time) {
    var properties = new MotionEvent.PointerProperties();
    properties.id = 0;
    boolean finger = name.startsWith("finger-");
    properties.toolType = finger ? MotionEvent.TOOL_TYPE_FINGER : MotionEvent.TOOL_TYPE_MOUSE;
    var coordinates = new MotionEvent.PointerCoords();
    coordinates.x = x;
    coordinates.y = y;
    int action = switch (name) {
      case "hover" -> MotionEvent.ACTION_HOVER_MOVE;
      case "mouse-down", "finger-down" -> MotionEvent.ACTION_DOWN;
      default -> MotionEvent.ACTION_UP;
    };
    return MotionEvent.obtain(downTime, time, action, 1,
        new MotionEvent.PointerProperties[]{properties}, new MotionEvent.PointerCoords[]{coordinates},
        0, name.equals("mouse-down") ? MotionEvent.BUTTON_PRIMARY : 0, 1, 1, 0, 0,
        finger ? InputDevice.SOURCE_TOUCHSCREEN : InputDevice.SOURCE_MOUSE, 0);
  }

  static class Projection {
    final ThemedReactContext context;
    final ViewGroup root;
    final ReactViewManager views = new ReactViewManager();
    final RnbaseSliderControlManager sliders = new RnbaseSliderControlManager();
    final ReactScrollViewManager scrolls = new ReactScrollViewManager();
    final ReactTextInputManager texts = new ReactTextInputManager();
    final ReactTextViewManager labels = new ReactTextViewManager();
    final RnbaseHardwareKeyScopeManager scopes = new RnbaseHardwareKeyScopeManager();
    final RnbaseDisabledFocusManager disabledFocus = new RnbaseDisabledFocusManager();
    final JSResponderHandler responder = new JSResponderHandler();
    final Map<Integer, View> mounted = new HashMap<>();
    final Map<Integer, JSONObject> previous = new HashMap<>();
    final Map<Integer, ViewManager<?, ?>> managers = new HashMap<>();
    final Set<Integer> layoutSent = new HashSet<>();
    JSONArray layoutEvents;
    JSONArray rejectedCommands;
    ReactScrollView scroll;

    final boolean hasOutsideButtons;
    boolean rovingMenu;

    Projection(ThemedReactContext context, ViewGroup root, boolean hasOutsideButtons) {
      this.hasOutsideButtons = hasOutsideButtons;
      this.context = context;
      this.root = root;
    }

    @SuppressWarnings({"rawtypes", "unchecked"})
    void apply(JSONObject request) throws Exception {
      scroll = null;
      View tree = sync(root, request.getJSONObject("tree"), 0);
      layout(tree, 0, 0, 380, 600);
      var commands = request.getJSONArray("commands");
      for (int i = 0; i < commands.length(); i++) {
        var command = commands.getJSONObject(i);
        int tag = command.getInt("tag");
        View target = mounted.get(tag);
        String name = command.getString("name");
        if (target == null && (name.equals("focus") || name.equals("focusMenuTarget") || name.equals("blur"))) {
          rejectedCommands.put(command.put("missingDestination", true));
          continue;
        }
        assertNotNull("Missing command destination " + command, target);
        ViewManager manager = managers.get(tag);
        try {
          manager.receiveCommand(target, name, (JavaOnlyArray) nativeValue(command.getJSONArray("args")));
        } catch (IllegalArgumentException error) {
          // Fabric reports a failed ScrollView focus command and continues processing mutations.
          if (manager != scrolls || !(name.equals("focus") || name.equals("blur"))) throw error;
          rejectedCommands.put(command);
        }
      }
    }

    @SuppressWarnings({"rawtypes", "unchecked"})
    View sync(ViewGroup parent, JSONObject node, int index) throws Exception {
      int tag = node.getInt("tag");
      JSONObject props = node.getJSONObject("props");
      JSONObject old = previous.put(tag, props);
      ViewManager manager = switch (node.getString("name")) {
        case "RCTScrollView" -> scrolls;
        case "AndroidTextInput" -> texts;
        case "RCTText", "Paragraph", "Text" -> labels;
        case "RnbaseHardwareKeyScope" -> scopes;
        case "RnbaseSliderControl" -> sliders;
        case "RnbaseDisabledFocusRegistration" -> disabledFocus;
        default -> views;
      };
      View view = mounted.get(tag);
      var changes = new JavaOnlyMap();
      for (var keys = props.keys(); keys.hasNext();) {
        String key = keys.next();
        if (key.equals("height")) continue;
        if (old == null || !String.valueOf(old.opt(key)).equals(String.valueOf(props.get(key)))) {
          put(changes, key, nativeValue(props.get(key)));
        }
      }
      if (old != null) for (var keys = old.keys(); keys.hasNext();) {
        String key = keys.next();
        if (!props.has(key) && !key.equals("height")) changes.putNull(key);
      }
      if (view == null) {
        view = manager.createView(tag, context, new ReactStylesDiffMap(changes), null, responder);
        if (view instanceof ReactEditText input) {
          input.setSingleLine();
          input.setShowSoftInputOnFocus(false);
        }
        mounted.put(tag, view);
        managers.put(tag, manager);
      } else if (!changes.toHashMap().isEmpty()) {
        manager.updateProperties(view, new ReactStylesDiffMap(changes));
      }
      // The projected Fabric host carries its RawText separately from native View props.
      if (view instanceof ReactTextView text && node.has("text")) {
        if (props.has("fontSize")) {
          text.setTextSize(TypedValue.COMPLEX_UNIT_SP, (float) props.getDouble("fontSize"));
        }
        if (props.has("lineHeight")) text.setLineHeight(props.getInt("lineHeight"));
        text.setText(node.getString("text"));
      }
      if (view instanceof ReactScrollView found && props.optString("testID").equals("scroller")) {
        scroll = found;
      }
      if (view.getParent() == null) parent.addView(view, index);
      if (view instanceof ViewGroup group) {
        JSONArray children = node.getJSONArray("children");
        var currentTags = new HashSet<Integer>();
        for (int i = 0; i < children.length(); i++) currentTags.add(children.getJSONObject(i).getInt("tag"));
        for (int i = group.getChildCount() - 1; i >= 0; i--) {
          if (!currentTags.contains(group.getChildAt(i).getId())) group.removeViewAt(i);
        }
        for (int i = 0; i < children.length(); i++) sync(group, children.getJSONObject(i), i);
      }
      return view;
    }

    void layout(View view, int left, int top, int width, int height) throws Exception {
      JSONObject props = previous.get(view.getId());
      String id = props.optString("testID");
      height = props.optInt("height", height);
      if (id.equals("before")) {
        left = 5;
        top = rovingMenu ? 0 : 4;
        width = 64;
        height = 28;
      } else if (id.equals("after") || id.equals("submit")) {
        top = id.equals("submit") ? 350 : 300;
        height = 40;
      } else if (id.equals("caller-target")) {
        top = 355;
        height = 40;
      } else if (id.equals("trigger")) {
        if (hasOutsideButtons) {
          left = 80;
          width = 200;
        }
        height = 40;
      } else if (id.equals("outer-trigger")) {
        left = 5;
        top = 0;
        width = 64;
        height = 35;
      } else if (id.startsWith("row-") && scroll == null) {
        top = Integer.parseInt(id.substring("row-".length())) * 30;
        height = 30;
      }
      if (id.equals("outer-popup")) top = 55;
      if (id.equals("popup")) top = 80;
      if (view instanceof ReactScrollView viewport && id.equals("scroller")) {
        top = 40;
        height = props.getInt("height");
        ViewGroup content = (ViewGroup) viewport.getChildAt(0);
        int contentHeight = layoutRows(content, width);
        frame(content, 0, 0, width, contentHeight);
        reportLayout(content);
      } else if (id.equals("fruit-group") || id.equals("vegetable-group")) {
        assertEquals(height, layoutRows((ViewGroup) view, width));
      } else if (managers.get(view.getId()) == disabledFocus
          || view instanceof RnbaseHardwareKeyScope && props.optInt("height", -1) == 0) {
        width = height = 0;
      } else if (view instanceof ViewGroup group && !id.startsWith("row-")) {
        for (int index = 0; index < group.getChildCount(); index++) {
          layout(group.getChildAt(index), 0, 0, width, height);
        }
      }
      frame(view, left, top, width, height);
      if (view == scroll || id.equals("trigger")) reportLayout(view);
    }

    int layoutRows(ViewGroup content, int width) throws Exception {
      int top = 0;
      for (int index = 0; index < content.getChildCount(); index++) {
        View row = content.getChildAt(index);
        int height = managers.get(row.getId()) == disabledFocus ? 0 : previous.get(row.getId()).getInt("height");
        layout(row, 0, top, width, height);
        top += height;
      }
      return top;
    }

    static void frame(View view, int left, int top, int width, int height) {
      view.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
      view.layout(left, top, left + width, top + height);
    }

    void reportLayout(View view) throws Exception {
      if (!layoutSent.add(view.getId())) return;
      var layout = new JSONObject().put("x", view.getLeft()).put("y", view.getTop())
          .put("width", view.getWidth()).put("height", view.getHeight());
      layoutEvents.put(event(view.getId(), "topLayout", new JSONObject().put("layout", layout)));
    }

    JSONObject result(int hit, boolean observeFocus, boolean fabricTimestamp) throws Exception {
      var bounds = new JSONObject();
      var identities = new JSONObject();
      int[] origin = new int[2];
      root.getLocationOnScreen(origin);
      for (var entry : mounted.entrySet()) {
        View view = entry.getValue();
        if (!view.isAttachedToWindow()) continue;
        int[] point = new int[2];
        view.getLocationOnScreen(point);
        bounds.put(entry.getKey().toString(), new JSONArray().put(point[0] - origin[0])
            .put(point[1] - origin[1]).put(view.getWidth()).put(view.getHeight()));
        JSONObject props = previous.get(view.getId());
        if (observeFocus && props.has("testID")) {
          var node = view.createAccessibilityNodeInfo();
          var identity = new JSONObject().put("testID", node.getViewIdResourceName())
              .put("focused", node.isFocused()).put("enabled", node.isEnabled()).put("shown", view.isShown())
              .put("focusable", view.isFocusable())
              .put("nodeId", Long.toString(ReflectionHelpers.<Long>callInstanceMethod(node, "getSourceNodeId")))
              .put("description", stringOrNull(node.getContentDescription()))
              .put("stateDescription", stringOrNull(node.getStateDescription()))
              .put("text", stringOrNull(node.getText()))
              .put("selected", node.isSelected());
          String nativeID = props.optString("nativeID", null);
          if (nativeID != null && ReactFindViewUtil.findView(root, nativeID) == view) {
            identity.put("nativeID", nativeID);
          }
          identities.put(entry.getKey().toString(), identity);
          node.recycle();
        }
      }
      var events = PopupFinalFocusTest.collectEvents(fabricTimestamp);
      for (int i = 0; i < events.length(); i++) layoutEvents.put(events.get(i));
      View focus = root.findFocus();
      return new JSONObject().put("bounds", bounds).put("identities", identities).put("offset", scroll == null ? 0 : scroll.getScrollY())
          .put("events", layoutEvents).put("rejectedCommands", rejectedCommands)
          .put("focus", focus == null ? View.NO_ID : focus.getId()).put("hit", hit);
    }
  }

  private static Object stringOrNull(CharSequence text) {
    return text == null ? JSONObject.NULL : text.toString();
  }

  private static JSONObject event(int tag, String type, JSONObject payload) throws Exception {
    return new JSONObject().put("tag", tag).put("type", type).put("payload", payload);
  }

  static String read(Path file) throws Exception {
    long deadline = System.nanoTime() + 120_000_000_000L;
    while (!Files.isRegularFile(file) && System.nanoTime() < deadline) Thread.sleep(10);
    return Files.readString(file);
  }

  static void write(Path file, JSONObject data) throws Exception {
    Path temporary = file.resolveSibling(file.getFileName() + ".tmp");
    Files.writeString(temporary, data.toString());
    Files.move(temporary, file, StandardCopyOption.ATOMIC_MOVE);
  }

  private static Object nativeValue(Object value) throws Exception {
    if (value instanceof JSONObject json) {
      var map = new JavaOnlyMap();
      for (var keys = json.keys(); keys.hasNext();) {
        String key = keys.next();
        put(map, key, nativeValue(json.get(key)));
      }
      return map;
    }
    if (value instanceof JSONArray json) {
      var array = new JavaOnlyArray();
      for (int i = 0; i < json.length(); i++) {
        Object item = nativeValue(json.get(i));
        if (item instanceof Number number) array.pushDouble(number.doubleValue());
        else if (item instanceof String text) array.pushString(text);
        else if (item instanceof Boolean flag) array.pushBoolean(flag);
        else if (item instanceof JavaOnlyMap map) array.pushMap(map);
        else array.pushNull();
      }
      return array;
    }
    return value == JSONObject.NULL ? null : value;
  }

  private static void put(JavaOnlyMap map, String key, Object value) {
    if (value instanceof Number number) map.putDouble(key, number.doubleValue());
    else if (value instanceof String text) map.putString(key, text);
    else if (value instanceof Boolean flag) map.putBoolean(key, flag);
    else if (value instanceof JavaOnlyMap nested) map.putMap(key, nested);
    else if (value instanceof JavaOnlyArray array) map.putArray(key, array);
    else map.putNull(key);
  }
}
