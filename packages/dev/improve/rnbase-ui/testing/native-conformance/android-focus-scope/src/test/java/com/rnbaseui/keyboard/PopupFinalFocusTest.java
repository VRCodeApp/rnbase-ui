package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.graphics.PointF;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.accessibility.AccessibilityNodeInfo;
import com.facebook.react.R;
import com.facebook.react.ReactRootView;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.JSKeyDispatcher;
import com.facebook.react.uimanager.JSPointerDispatcher;
import com.facebook.react.uimanager.JSTouchDispatcher;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.RCTModernEventEmitter;
import com.facebook.react.views.textinput.ReactEditText;
import java.lang.reflect.Proxy;
import java.nio.file.Path;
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
import org.robolectric.annotation.RealObject;
import org.robolectric.shadows.ShadowMotionEvent;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class,
})
public class PopupFinalFocusTest {
  @Implements(value = Arguments.class, isInAndroidSdk = false)
  public static class MapFactory extends AndroidMenuTabBridgeTest.MapFactory {
    @Implementation protected static WritableArray createArray() { return new JavaOnlyArray(); }
  }

  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class AccessibilityEventBoundary extends ToolbarFocusTest.EventBoundary {
    @Implementation protected static UIManager getUIManager(ReactContext context, int type) {
      var dispatcher = getEventDispatcher(context);
      return (UIManager) Proxy.newProxyInstance(UIManager.class.getClassLoader(),
          new Class<?>[] { UIManager.class }, (proxy, method, args) ->
              method.getName().equals("getEventDispatcher") ? dispatcher : null);
    }
  }

  @Implements(MotionEvent.class)
  public static class MouseCursor extends ShadowMotionEvent {
    @RealObject private MotionEvent event;
    @Implementation protected float getXCursorPosition() { return event.getX(); }
    @Implementation protected float getYCursorPosition() { return event.getY(); }
  }

  @Test public void applyPublicPopupFocusCommandsInTheActivity() throws Exception {
    runExchange("rnbase.popupFinalFocusExchange", true, Boolean.getBoolean("rnbase.popupFocusDefaultFlags"));
  }

  @Test public void dispatchPopupRetentionEscapeInTheActivity() throws Exception {
    runExchange("rnbase.popupRetentionExchange", true, Boolean.getBoolean("rnbase.popupFocusDefaultFlags"));
  }

  @Test public void dispatchFilterListFocusInTheActivity() throws Exception {
    runExchange("rnbase.filterListFocusExchange", true, Boolean.getBoolean("rnbase.filterListFocusDefaultFlags"));
  }

  @Test public void dispatchHoverPopupEscapeInTheActivity() throws Exception {
    runExchange("rnbase.hoverPopupEscapeExchange", true, Boolean.getBoolean("rnbase.popupFocusDefaultFlags"));
  }

  @Test public void dispatchRetainedFilterEditorKeysInTheActivity() throws Exception {
    runExchange("rnbase.retainedFilterEditorExchange", true,
        Boolean.getBoolean("rnbase.retainedFilterEditorStockFlags"));
  }

  @Test public void dispatchPopupInitialFocusInputInTheActivity() throws Exception {
    runExchange("rnbase.popupInitialFocusExchange", true, Boolean.getBoolean("rnbase.popupFocusDefaultFlags"));
  }

  @Test public void dispatchPopoverChildFocusInTheActivity() throws Exception {
    runExchange("rnbase.popoverChildFocusExchange", true, true);
  }

  @Test public void dispatchDialogFocusOwnershipInTheActivity() throws Exception {
    runExchange("rnbase.dialogFocusOwnershipExchange", true, Boolean.getBoolean("rnbase.dialogFocusStockFlags"));
  }

  @Test public void dispatchMenuFocusOwnershipInTheActivity() throws Exception {
    runExchange("rnbase.menuFocusOwnershipExchange",
        Boolean.parseBoolean(System.getProperty("rnbase.menuFocusOwnershipViewFocus", "true")),
        Boolean.getBoolean("rnbase.popupFocusDefaultFlags"));
  }

  @Test
  @Config(shadows = AccessibilityEventBoundary.class)
  public void dispatchPopupPressFocusInputInTheActivity() throws Exception {
    runExchange("rnbase.popupPressFocusExchange", true, Boolean.getBoolean("rnbase.popupFocusDefaultFlags"));
  }

  @Test public void dispatchPopupReferenceFocusOutInTheActivity() throws Exception {
    runExchange("rnbase.popupReferenceFocusOutExchange", true,
        Boolean.getBoolean("rnbase.popupFocusDefaultFlags"));
  }

  @Test public void dispatchPopupReturnPolicyInTheActivity() throws Exception {
    runExchange("rnbase.popupReturnPolicyExchange", true,
        Boolean.getBoolean("rnbase.popupFocusDefaultFlags"));
  }

  @Test public void dispatchDialogProgrammaticFocusInTheActivity() throws Exception {
    runExchange("rnbase.dialogProgrammaticFocusExchange", false,
        Boolean.getBoolean("rnbase.popupFocusDefaultFlags"));
  }

  @Test public void dispatchPopoverTabWithStockKeyFlags() throws Exception {
    Assume.assumeFalse(Boolean.getBoolean("rnbase.popoverTabGenericKeys"));
    runExchange("rnbase.popoverTabExchange", false, true);
  }

  @Test public void dispatchPopoverTabWithGenericKeyFlags() throws Exception {
    Assume.assumeTrue(Boolean.getBoolean("rnbase.popoverTabGenericKeys"));
    runExchange("rnbase.popoverTabExchange", false, false, true, false, false);
  }

  @Test public void dispatchDisclosureTriggerInputInTheActivity() throws Exception {
    runExchange("rnbase.disclosureTriggerExchange", false, true);
  }

  @Test @GraphicsMode(GraphicsMode.Mode.NATIVE)
  public void dispatchPopoverToolbarArrows() throws Exception {
    boolean genericKeys = Boolean.parseBoolean(System.getProperty("rnbase.popoverToolbarGenericKeys", "true"));
    boolean pointerEvents = Boolean.parseBoolean(System.getProperty("rnbase.popoverToolbarPointerEvents", "true"));
    boolean imperative = Boolean.parseBoolean(System.getProperty(
        "rnbase.popoverToolbarImperativeFlags", Boolean.toString(pointerEvents)));
    runExchange("rnbase.popoverToolbarExchange", imperative, !imperative && !genericKeys,
        genericKeys, imperative, pointerEvents);
  }

  @Test public void dispatchMenubarTabInTheActivity() throws Exception {
    runExchange("rnbase.menubarTabExchange", true, Boolean.getBoolean("rnbase.popupFocusDefaultFlags"));
  }

  @Config(shadows = TextPopupFieldWindowTest.ReactStrings.class)
  @Test public void dispatchSelectFocusCasesInTheActivity() throws Exception {
    runExchange("rnbase.selectFocusExchange", true, Boolean.getBoolean("rnbase.selectFocusDefaultFlags"));
  }

  @Test public void dispatchInvalidSubmitInTheActivity() throws Exception {
    boolean genericKeys = Boolean.getBoolean("rnbase.invalidSubmitGenericKeys");
    runExchange("rnbase.invalidSubmitExchange", genericKeys, !genericKeys);
  }

  @Test public void dispatchNavigationFocusCasesInTheActivity() throws Exception {
    boolean defaults = Boolean.getBoolean("rnbase.navigationDefaultFlags");
    runExchange("rnbase.navigationFocusExchange", true, defaults,
        !defaults && !Boolean.getBoolean("rnbase.navigationStockKeyEvents"));
  }

  @Test public void dispatchNestedMenuTabInTheActivity() throws Exception {
    runExchange("rnbase.menuSubmenuTabExchange",
        Boolean.parseBoolean(System.getProperty("rnbase.menuSubmenuTabViewFocus", "true")),
        Boolean.getBoolean("rnbase.menuSubmenuTabStockFlags"),
        Boolean.getBoolean("rnbase.menuSubmenuTabGenericKeys"));
  }

  @Test public void dispatchNestedMenuDialogInputInTheActivity() throws Exception {
    runExchange("rnbase.menuDialogExchange",
        Boolean.parseBoolean(System.getProperty("rnbase.menuDialogStockFocus", "true")),
        Boolean.getBoolean("rnbase.menuDialogDefaultFlags"));
  }

  private static void runExchange(String property, boolean stockFocus) throws Exception {
    runExchange(property, stockFocus, false);
  }

  private static void runExchange(String property, boolean stockFocus, boolean defaultFlags) throws Exception {
    runExchange(property, stockFocus, defaultFlags, !defaultFlags);
  }

  private static void runExchange(String property, boolean stockFocus, boolean defaultFlags,
      boolean genericKeys) throws Exception {
    runExchange(property, stockFocus, defaultFlags, genericKeys, true, false);
  }

  private static void runExchange(String property, boolean stockFocus, boolean defaultFlags,
      boolean genericKeys, boolean imperativeEvents, boolean toolbarPointerEvents) throws Exception {
    String exchange = System.getProperty(property);
    Assume.assumeNotNull(exchange);
    Path directory = Path.of(exchange);
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    if (defaultFlags) {
      assertFalse(ReactNativeFeatureFlags.enableKeyEvents());
      assertFalse(ReactNativeFeatureFlags.enableImperativeFocus());
      assertFalse(ReactNativeFeatureFlags.enableImperativeEvents());
    } else {
      ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
        @Override public boolean enableKeyEvents() { return genericKeys; }
        @Override public boolean enableImperativeFocus() { return stockFocus; }
        @Override public boolean enableImperativeEvents() { return imperativeEvents; }
      });
    }
    boolean dispatchGenericKeys = ReactNativeFeatureFlags.enableKeyEvents();
    assertEquals("configured generic keys", !defaultFlags && genericKeys, dispatchGenericKeys);

    if (property.equals("rnbase.popoverToolbarExchange")) {
      try (var startup = Robolectric.buildActivity(Activity.class).setup().visible()) {
        DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(startup.get());
      }
      ToolbarFocusTest.write(directory.resolve("android-ready.json"), new JSONObject());
    }
    JSONArray scenarios = ToolbarFocusTest.read(directory.resolve("scenarios.json"), 150)
        .getJSONArray("ids");
    if (property.equals("rnbase.popoverToolbarExchange")) {
      if (defaultFlags) assertFalse(ReactFeatureFlags.dispatchPointerEvents);
      ReactFeatureFlags.dispatchPointerEvents = toolbarPointerEvents;
    } else if (property.equals("rnbase.menuFocusOwnershipExchange")) {
      ReactFeatureFlags.dispatchPointerEvents = Boolean.parseBoolean(
          System.getProperty("rnbase.menuFocusOwnershipPointerEvents", "true"));
    } else if (property.equals("rnbase.popupFinalFocusExchange")) {
      ReactFeatureFlags.dispatchPointerEvents = Boolean.parseBoolean(
          System.getProperty("rnbase.popupFinalFocusPointerEvents", "true"));
    } else if (property.equals("rnbase.popoverTabExchange")) {
      ReactFeatureFlags.dispatchPointerEvents = Boolean.parseBoolean(
          System.getProperty("rnbase.popoverTabPointerEvents", "true"));
    } else if (property.equals("rnbase.disclosureTriggerExchange")) {
      assertFalse(ReactFeatureFlags.dispatchPointerEvents);
      ReactFeatureFlags.dispatchPointerEvents = Boolean.getBoolean("rnbase.disclosureTriggerPointerEvents");
    } else {
      ReactFeatureFlags.dispatchPointerEvents = !(defaultFlags &&
          (property.equals("rnbase.filterListFocusExchange") || property.equals("rnbase.navigationFocusExchange")));
    }
    try {
      for (int i = 0; i < scenarios.length(); i++) {
        exchange(directory, scenarios.getString(i), dispatchGenericKeys);
      }
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = false;
    }
  }

  private static void exchange(Path directory, String id, boolean genericKeys) throws Exception {
    var scenario = ToolbarFocusTest.read(directory.resolve(id + "-plan.json"), 60);
    boolean selectReplay = scenario.optBoolean("selectReplay");
    boolean traceSelectFieldFocus = scenario.optBoolean("traceSelectFieldFocus");
    boolean tracePopupFocus = scenario.optBoolean("tracePopupFocus");
    boolean traceSelectSelection = scenario.optBoolean("traceSelectSelection");
    boolean reportFeatureFlags = scenario.optBoolean("reportFeatureFlags");
    boolean navigationReplay = scenario.optBoolean("navigationReplay");
    boolean initialFocusReplay = scenario.optBoolean("initialFocusReplay");
    boolean menuFocusOwnershipReplay = scenario.optBoolean("menuFocusOwnershipReplay");
    boolean pressFocusReplay = scenario.optBoolean("pressFocusReplay");
    boolean filterDrag = scenario.optBoolean("filterDrag");
    boolean filterListKeys = scenario.optBoolean("filterListKeys");
    boolean filterListReplay = scenario.optBoolean("filterListReplay");
    boolean filterOpeningContact = scenario.optBoolean("filterOpeningContact");
    boolean tracePopupPressRoute = scenario.optBoolean("tracePopupPressRoute");
    boolean tracePopupClick = scenario.optBoolean("tracePopupClick");
    boolean observeMousePress = filterOpeningContact || tracePopupPressRoute || tracePopupClick;
    boolean invalidSubmitReplay = scenario.optBoolean("invalidSubmitReplay");
    boolean retainedFilterEditor = scenario.optBoolean("retainedFilterEditor");
    boolean popoverToolbar = scenario.optBoolean("popoverToolbar");
    boolean recordStockPayloads = selectReplay || navigationReplay || initialFocusReplay || pressFocusReplay
        || filterListReplay || invalidSubmitReplay || retainedFilterEditor || menuFocusOwnershipReplay;
    RnbaseMouseModifiers mouseObserver = null;
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      var activity = controller.get();
      if (recordStockPayloads) {
        activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      }
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var react = filterDrag ? ContextMenuReleaseTest.hitTestContext(activity)
          : observeMousePress ? new ContextMenuReleaseTest.ReleaseContext(activity) : new BridgeReactContext(activity) {
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
        @Override public boolean hasActiveReactInstance() {
          return pressFocusReplay || menuFocusOwnershipReplay || super.hasActiveReactInstance();
        }
      };
      var context = new ThemedReactContext(react, activity, "PopupFinalFocus", 1);
      var root = inputRoot(context, genericKeys, ReactFeatureFlags.dispatchPointerEvents);
      int focusPolicy = root.getDescendantFocusability();
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      assertTrue(id + " window focus", decor.hasWindowFocus());

      var focusTimeline = new JSONArray[1];
      var focusPhase = new String[1];
      if (traceSelectFieldFocus || tracePopupFocus) {
        decor.getViewTreeObserver().addOnGlobalFocusChangeListener((oldFocus, newFocus) -> {
          if (focusTimeline[0] != null) {
            focusTimeline[0].put(new JSONArray().put(focusPhase[0])
                .put(oldFocus == null ? View.NO_ID : oldFocus.getId())
                .put(newFocus == null ? View.NO_ID : newFocus.getId()));
          }
        });
      }
      mouseObserver = observeMousePress ? new RnbaseMouseModifiers(react) : null;
      var pressProbe = observeMousePress ? ContextMenuReleaseTest.mousePressProbe("getPrimaryPressRoute") : null;
      var clickProbe = tracePopupClick ? ContextMenuReleaseTest.mousePressProbe("isPrimaryResponderClick") : null;
      if (mouseObserver != null) mouseObserver.initialize();
      var projection = new ToolbarFocusTest.Projection(context, root, true);
      projection.reconcileChildOrder = scenario.optBoolean("reconcileChildOrder");
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
      int packets = scenario.optInt("packets", Integer.MAX_VALUE);
      long pointerDown = 0;
      PointF mousePosition = null;
      KeyEvent keyDown = null;
      long keyDownTime = 0;
      long shiftDown = 0;
      int packetTimeoutSeconds = Integer.parseInt(System.getenv().getOrDefault("RNBASE_POPUP_RETENTION_PACKET_SECONDS", "40"));
      for (int i = 0; i < packets; i++) {
        String packet = id + "-" + i;
        var command = ToolbarFocusTest.read(directory.resolve(packet + "-send.json"), packetTimeoutSeconds);
        var action = command.optString("action");
        if (action.equals("done")) break;
        focusTimeline[0] = traceSelectFieldFocus || tracePopupFocus ? new JSONArray() : null;
        focusPhase[0] = "mount";
        projection.mount(command.getJSONObject("tree"));
        shadowOf(Looper.getMainLooper()).idle();
        for (var entry : projection.previous.entrySet()) {
          View host = projection.mounted.get(entry.getKey());
          if (host.isAttachedToWindow()) {
            host.setVisibility(entry.getValue().optString("display").equals("none") ? View.GONE : View.VISIBLE);
          }
        }
        layoutColumn(root, 0, height(root, recordStockPayloads), projection, recordStockPayloads,
            scenario.optBoolean("horizontal"), scenario.optBoolean("reverseNavigationList"));
        if (popoverToolbar) layoutPopoverToolbar(projection);
        View beforeCommands = decor.findFocus();
        var rejectedCommands = new JSONArray();
        var commands = command.getJSONArray("commands");
        focusPhase[0] = "commands";
        if (recordStockPayloads) {
          for (int index = 0; index < commands.length(); index++) {
            var entry = commands.getJSONObject(index);
            try {
              projection.applyCommands(new JSONArray().put(entry));
            } catch (IllegalArgumentException exception) {
              rejectedCommands.put(entry.put("error", exception.getMessage()));
            }
          }
        } else {
          projection.applyCommands(commands);
        }
        View before = decor.findFocus();
        View target = root.findViewById(command.optInt("target", View.NO_ID));
        if (scenario.optBoolean("keepDisclosureTriggerEnabled")) {
          View trigger = root.findViewById(command.getInt("trigger"));
          assertNotNull(id + " discrimination control has the same mounted trigger", trigger);
          trigger.setEnabled(true);
        }
        int hit = View.NO_ID;
        boolean focusAccepted = false;
        boolean accessibilityClick = action.equals("accessibility-click");
        JSONArray mouseInput = new JSONArray();
        KeyEvent keyboardInput = null;
        focusPhase[0] = "action";
        if (action.equals("mouse-down") || action.equals("mouse-up")) {
          if (target != null) {
            int phase = action.equals("mouse-down") ? MotionEvent.ACTION_DOWN : MotionEvent.ACTION_UP;
            PointF point = centerInWindow(target);
            if (phase == MotionEvent.ACTION_DOWN) {
              pointerDown = SystemClock.uptimeMillis();
              if (navigationReplay) {
                mousePosition = point;
                if (!scenario.optBoolean("omitMouseHover")) {
                  mouse(window, root, point, MotionEvent.ACTION_HOVER_MOVE, pointerDown, mouseInput,
                      scenario.optInt("hoverPointerId"));
                }
              }
            } else if (navigationReplay && mousePosition != null) {
              point = mousePosition;
            }
            hit = mouse(window, root, point, phase, pointerDown, mouseInput, 0);
          }
        } else if (action.equals("mouse-drag")) {
          assertTrue(id + " drag has a mounted destination and a held down event",
              target != null && target.isShown() && pointerDown != 0);
          PointF point = centerInWindow(target);
          point.y += command.optInt("mouseOffsetY");
          hit = mouse(window, root, point, MotionEvent.ACTION_MOVE, pointerDown, mouseInput, 0);
        } else if (action.equals("hold-mouse")) {
          assertTrue(id + " mouse is held", pointerDown != 0);
          shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(500));
        } else if ((initialFocusReplay || filterListReplay || tracePopupPressRoute)
            && (action.equals("touch-down") || action.equals("touch-up") || action.equals("pen-down") || action.equals("pen-up"))) {
          assertTrue(id + " touch target is shown", target != null && target.isShown());
          boolean down = action.endsWith("-down");
          if (down) pointerDown = SystemClock.uptimeMillis();
          PointF point = centerInWindow(target);
          if (filterListReplay || tracePopupPressRoute) hit = hitTag(root, point);
          dispatch(window, pointerEvent(point, down ? MotionEvent.ACTION_DOWN : MotionEvent.ACTION_UP,
              pointerDown, action.startsWith("pen-") ? MotionEvent.TOOL_TYPE_STYLUS : MotionEvent.TOOL_TYPE_FINGER, 0));
        } else if (action.equals("hover") || action.equals("mouse-hover")) {
          if (target != null && target.isShown()) {
            hit = mouse(window, root, centerInWindow(target), MotionEvent.ACTION_HOVER_MOVE,
                SystemClock.uptimeMillis(), mouseInput, 0);
          }
        } else if (accessibilityClick) {
          dispatchAccessibilityClick(id, target);
        } else if (action.equals("activate")) {
          assertTrue(id + " stock click target is shown", target != null && target.isShown());
          assertTrue(id + " stock click listener", target.performClick());
        } else if (action.equals("focus")) {
          if (target != null) focusAccepted = target.requestFocus();
        } else if (popoverToolbar && action.equals("selection-start")) {
          assertTrue(id + " focused stock editor", target instanceof ReactEditText && target == before);
          ((ReactEditText) target).setSelection(0);
        } else if (action.equals("focus-from-touch")) {
          assertTrue(id + " focus target is shown", target != null && target.isShown());
          focusAccepted = target.requestFocusFromTouch();
          shadowOf(Looper.getMainLooper()).idle();
        } else if (action.equals("clear-window-focus")) {
          assertNotNull(id + " has a real focused View to blur", before);
          root.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
          try {
            before.clearFocus();
          } finally {
            root.setDescendantFocusability(focusPolicy);
          }
        } else if (action.equals("focus-list")) {
          assertTrue(id + " focus target is shown", target != null && target.isShown());
          // The popup focus primitive requests the group itself, including for stock ScrollView.
          focusAccepted = RnbaseDialogKeyboard.requestFocus(target, false);
          shadowOf(Looper.getMainLooper()).idle();
        } else if (action.equals("hold-no-focus")) {
          root.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
        } else if (action.equals("resume-default-focus")) {
          root.setDescendantFocusability(focusPolicy);
        } else if (action.equals("delay")) {
          shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(command.optInt("delayMs", 20)));
        } else if (action.equals("key-down")) {
          long time = SystemClock.uptimeMillis();
          String key = command.getString("key");
          int modifiers = key.equals("Shift+Tab") ? KeyEvent.META_SHIFT_ON : 0;
          if (menuFocusOwnershipReplay) modifiers |= command.optInt("extraModifiers");
          keyDown = new KeyEvent(time, time, KeyEvent.ACTION_DOWN, keyCode(key),
              0, modifiers, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
          keyboardInput = keyDown;
          dispatch(window, keyDown);
        } else if (action.equals("key-up")) {
          assertTrue(id + " key release has a matching press", keyDown != null);
          keyboardInput = KeyEvent.changeAction(keyDown, KeyEvent.ACTION_UP);
          if (menuFocusOwnershipReplay && command.optBoolean("canceled")) {
            keyboardInput = KeyEvent.changeFlags(keyboardInput, KeyEvent.FLAG_CANCELED);
          }
          dispatch(window, keyboardInput);
          keyDown = null;
        } else if (action.equals("view-click")) {
          assertTrue(id + " stock View click", target != null && target.performClick());
          shadowOf(Looper.getMainLooper()).idle();
        } else if (!action.isEmpty()) {
          int code = switch (action) {
            case "escape-down", "escape-up" -> KeyEvent.KEYCODE_ESCAPE;
            case "shift-down", "shift-up" -> KeyEvent.KEYCODE_SHIFT_LEFT;
            case "shift-tab-down", "shift-tab-up" -> KeyEvent.KEYCODE_TAB;
            default -> throw new AssertionError("Unknown window input " + action);
          };
          int phase = action.endsWith("-down") ? KeyEvent.ACTION_DOWN : KeyEvent.ACTION_UP;
          int modifiers = action.startsWith("shift") && !action.equals("shift-up")
              ? KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON : 0;
          long now = SystemClock.uptimeMillis();
          if (phase == KeyEvent.ACTION_DOWN) {
            if (code == KeyEvent.KEYCODE_SHIFT_LEFT) shiftDown = now;
            else keyDownTime = now;
          }
          long down = code == KeyEvent.KEYCODE_SHIFT_LEFT ? shiftDown : keyDownTime;
          keyboardInput = new KeyEvent(down, now, phase, code, 0,
              modifiers, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
          dispatch(window, keyboardInput);
        }
        assertTrue(id + " window still focused", decor.hasWindowFocus());
        assertSame(id + " window/decor focus", activity.getWindow().getCurrentFocus(), decor.findFocus());
        View focused = decor.findFocus();
        if ((navigationReplay || initialFocusReplay || pressFocusReplay || traceSelectFieldFocus || tracePopupFocus)
            && focused != null && projection.mounted.containsKey(focused.getId())) {
          assertSame(id + " projected host holds native focus", projection.mounted.get(focused.getId()), focused);
        }
        var records = collectEvents(recordStockPayloads || tracePopupPressRoute);
        View close = root.findViewById(command.optInt("closeTag", View.NO_ID));
        var result = ToolbarFocusTest.result(decor).put("events", records)
            .put("closeAttached", close != null && close.isAttachedToWindow())
            .put("closeShown", close != null && close.isShown())
            .put("touchMode", decor.isInTouchMode())
            .put("hit", hit)
            .put("focusAncestors", focusAncestors(decor.findFocus()))
            .put("visibleTags", visibleTags(root, command.optJSONArray("observeTags")))
            .put("beforeCommands", beforeCommands == null ? View.NO_ID : beforeCommands.getId())
            .put("before", before == null ? View.NO_ID : before.getId());
        if (navigationReplay || initialFocusReplay || pressFocusReplay || tracePopupFocus) {
          result.put("mouseInput", mouseInput);
        }
        if (pressFocusReplay) result.put("accessibilityClick", accessibilityClick);
        if (initialFocusReplay || pressFocusReplay || tracePopupFocus) {
          result.put("focusClass", focused == null ? JSONObject.NULL : focused.getClass().getSimpleName());
          result.put("genericKeys", ReactNativeFeatureFlags.enableKeyEvents());
        }
        if (tracePopupFocus) {
          result.put("windowFocused", decor.hasWindowFocus())
              .put("closeFocusable", close != null && close.isFocusable())
              .put("focusTimeline", focusTimeline[0]);
        }
        if (tracePopupFocus || reportFeatureFlags) {
          result.put("genericKeys", ReactNativeFeatureFlags.enableKeyEvents())
              .put("imperativeFocus", ReactNativeFeatureFlags.enableImperativeFocus())
              .put("imperativeEvents", ReactNativeFeatureFlags.enableImperativeEvents())
              .put("pointerEvents", ReactFeatureFlags.dispatchPointerEvents);
        }
        if (menuFocusOwnershipReplay || tracePopupFocus || filterListKeys) {
          result.put("focusIdentity", focused == null ? 0 : System.identityHashCode(focused));
          if (keyboardInput != null) {
            result.put("keyInput", new JSONObject().put("action", keyboardInput.getAction())
                .put("keyCode", keyboardInput.getKeyCode()).put("source", keyboardInput.getSource())
                .put("metaState", keyboardInput.getMetaState()).put("downTime", keyboardInput.getDownTime())
                .put("canceled", keyboardInput.isCanceled()));
          }
        }
        if (popoverToolbar && before != null) {
          View rightCandidate = before.focusSearch(View.FOCUS_RIGHT);
          result.put("stockRightCandidate", rightCandidate == null ? View.NO_ID : rightCandidate.getId());
        }
        if (popoverToolbar) {
          var attached = new JSONArray();
          var observed = command.getJSONArray("observeTags");
          for (int index = 0; index < observed.length(); index++) {
            View host = root.findViewById(observed.getInt(index));
            if (host != null && host.isAttachedToWindow()) attached.put(host.getId());
          }
          result.put("attachedTags", attached);
        }
        JSONArray observed = command.optJSONArray("observeHosts");
        if (observed != null) {
          JSONObject hosts = new JSONObject();
          for (int index = 0; index < observed.length(); index++) {
            int tag = observed.getInt(index);
            View host = projection.mounted.get(tag);
            if (host != null) {
              var observedHost = new JSONObject()
                  .put("identity", System.identityHashCode(host))
                  .put("nativeClass", host.getClass().getSimpleName())
                  .put("attached", host.isAttachedToWindow())
                  .put("shown", host.isShown())
                  .put("visibility", host.getVisibility());
              if (command.optBoolean("observeHostLiveRegion")) {
                observedHost.put("liveRegion", host.getAccessibilityLiveRegion());
                for (View ancestor = host; ancestor != null;
                    ancestor = ancestor.getParent() instanceof View parent ? parent : null) {
                  if (ancestor.getImportantForAccessibility() == View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS) {
                    observedHost.put("accessibilityHiddenBy", ancestor.getId());
                    break;
                  }
                }
              }
              if (command.optBoolean("observeHostOpacity")) observedHost.put("alpha", host.getAlpha());
              if (traceSelectSelection) observedHost.put("selected", host.isSelected());
              hosts.put(String.valueOf(tag), observedHost);
            }
          }
          result.put("observedHosts", hosts).put("uptimeMs", SystemClock.uptimeMillis());
        }
        JSONArray accessibility = command.optJSONArray("observeAccessibility");
        if (accessibility != null) {
          var nodes = new JSONObject();
          for (int index = 0; index < accessibility.length(); index++) {
            int tag = accessibility.getInt(index);
            View host = projection.mounted.get(tag);
            assertNotNull(id + " accessibility host is mounted", host);
            assertSame(id + " accessibility host owns its tag", host, root.findViewById(tag));
            var info = host.createAccessibilityNodeInfo();
            var actions = info.getActionList();
            int[] point = new int[2];
            host.getLocationInWindow(point);
            nodes.put(String.valueOf(tag), new JSONObject()
                .put("identity", System.identityHashCode(host))
                .put("bounds", new JSONArray().put(point[0]).put(point[1])
                    .put(host.getWidth()).put(host.getHeight()))
                .put("expandedTag", host.getTag(R.id.accessibility_state_expanded) == null
                    ? JSONObject.NULL : host.getTag(R.id.accessibility_state_expanded))
                .put("focused", info.isFocused()).put("enabled", info.isEnabled())
                .put("contentInvalid", info.isContentInvalid())
                .put("shown", host.isShown()).put("visibleToUser", info.isVisibleToUser())
                .put("expand", actions.contains(AccessibilityNodeInfo.AccessibilityAction.ACTION_EXPAND))
                .put("collapse", actions.contains(AccessibilityNodeInfo.AccessibilityAction.ACTION_COLLAPSE)));
            info.recycle();
          }
          result.put("accessibility", nodes);
        }
        if (projection.reconcileChildOrder) {
          ViewGroup orderHost = root.findViewById(command.getInt("orderHost"));
          var childOrder = new JSONArray();
          for (int index = 0; index < orderHost.getChildCount(); index++) {
            View child = orderHost.getChildAt(index);
            assertSame("retained ordered host", projection.mounted.get(child.getId()), child);
            childOrder.put(child.getId());
          }
          result.put("childOrder", childOrder);
        }
        if (recordStockPayloads) {
          result.put("rejectedCommands", rejectedCommands);
          if (focused != null) {
            result.put("focusClickable", focused.isClickable())
                .put("focusRole", String.valueOf(focused.getTag(R.id.role)));
          }
          int triggerTag = command.optInt("trigger", View.NO_ID);
          View trigger = root.findViewById(triggerTag);
          if (trigger != null) {
            int[] origin = new int[2];
            int[] location = new int[2];
            root.getLocationInWindow(origin);
            trigger.getLocationInWindow(location);
            result.put("triggerBounds", new JSONArray().put(location[0] - origin[0])
                .put(location[1] - origin[1]).put(trigger.getWidth()).put(trigger.getHeight()));
          }
        }
        if (target != null) {
          result.put("targetEnabled", target.isEnabled())
              .put("targetFocusable", target.isFocusable())
              .put("targetShown", target.isShown());
        }
        if (filterListReplay) {
          result.put("uptimeMs", SystemClock.uptimeMillis());
          result.put("focusAccepted", focusAccepted);
          if (target != null) result.put("targetClass", target.getClass().getSimpleName());
        }
        if (retainedFilterEditor || filterOpeningContact || filterListKeys) {
          var editor = root.findViewById(command.optInt("editor", View.NO_ID));
          if (editor instanceof ReactEditText input) {
            var node = input.createAccessibilityNodeInfo();
            CharSequence name = node.getContentDescription();
            result.put("editorName", name == null ? JSONObject.NULL : name.toString());
            CharSequence state = node.getStateDescription();
            result.put("editorStateDescription", state == null ? JSONObject.NULL : state.toString());
            node.recycle();
            result.put("editorText", input.getText().toString());
            result.put("editorSelection", new JSONArray()
                .put(input.getSelectionStart()).put(input.getSelectionEnd()));
          }
          result.put("genericKeys", ReactNativeFeatureFlags.enableKeyEvents());
        }
        if (menuFocusOwnershipReplay) result.put("focusAccepted", focusAccepted);
        if (traceSelectFieldFocus) {
          result.put("focusTimeline", focusTimeline[0]).put("focusAccepted", focusAccepted);
          if (target != null) result.put("targetClass", target.getClass().getSimpleName());
          if (target instanceof ViewGroup group) {
            result.put("targetDescendantFocusability", group.getDescendantFocusability());
          }
        }
        if (clickProbe != null) {
          ContextMenuReleaseTest.recordOwnership(result, mouseObserver, clickProbe, "topTouchEnd",
              "primaryResponderClick", false);
        }
        if (pressProbe != null) {
          ContextMenuReleaseTest.recordPressOwnership(result, mouseObserver, pressProbe, "primaryPressRoute", 0.0);
        }
        if (filterDrag) ContextMenuReleaseTest.recordDragPaths(result, mouseObserver, false);
        ToolbarFocusTest.write(directory.resolve(packet + "-receive.json"), result);
      }
    } finally {
      if (mouseObserver != null) mouseObserver.invalidate();
    }
  }

  static void dispatchAccessibilityClick(String id, View target) {
    assertTrue(id + " accessible trigger is shown", target != null && target.isShown());
    // Node initialization populates ReactAccessibilityDelegate's action map.
    assertTrue(id + " ACTION_CLICK is exposed", target.createAccessibilityNodeInfo().getActionList()
        .contains(AccessibilityNodeInfo.AccessibilityAction.ACTION_CLICK));
    assertTrue(id + " framework ACTION_CLICK succeeds",
        target.performAccessibilityAction(AccessibilityNodeInfo.ACTION_CLICK, null));
  }

  static ReactRootView inputRoot(ThemedReactContext context) {
    return inputRoot(context, true);
  }

  static ReactRootView inputRoot(ThemedReactContext context, boolean genericKeys) {
    return inputRoot(context, genericKeys, true);
  }

  static ReactRootView inputRoot(ThemedReactContext context, boolean genericKeys, boolean pointerEvents) {
    var events = ToolbarFocusTest.EventBoundary.getEventDispatcher(context);
    var root = new ReactRootView(context) {
      private final JSKeyDispatcher keys = new JSKeyDispatcher();
      private final JSPointerDispatcher pointers = new JSPointerDispatcher(this);
      private final JSTouchDispatcher touches = new JSTouchDispatcher(this);

      @Override public boolean dispatchKeyEvent(KeyEvent event) {
        if (genericKeys) {
          View focused = findFocus();
          keys.setFocusedView(focused == null ? View.NO_ID : focused.getId());
          keys.handleKeyEvent(event, events, 1);
        }
        return super.dispatchKeyEvent(event);
      }

      @Override protected void dispatchJSTouchEvent(MotionEvent event) {
        touches.handleTouchEvent(event, events);
      }

      @Override protected void dispatchJSPointerEvent(MotionEvent event, boolean capture) {
        if (pointerEvents) pointers.handleMotionEvent(event, events, capture);
      }

      // Forward native gesture ownership to the same dispatchers used by this projected root.
      @Override public void onChildStartedNativeGesture(View child, MotionEvent event) {
        touches.onChildStartedNativeGesture(event, events);
        if (ReactFeatureFlags.dispatchPointerEvents) {
          pointers.onChildStartedNativeGesture(child, event, events);
        }
      }

      @Override public void onChildEndedNativeGesture(View child, MotionEvent event) {
        touches.onChildEndedNativeGesture(event, events);
        if (ReactFeatureFlags.dispatchPointerEvents) pointers.onChildEndedNativeGesture();
      }
    };
    root.setIsFabric(true);
    root.setRootViewTag(1);
    return root;
  }

  private static int keyCode(String key) {
    return switch (key) {
      case "Tab", "Shift+Tab" -> KeyEvent.KEYCODE_TAB;
      case "Enter" -> KeyEvent.KEYCODE_ENTER;
      case " " -> KeyEvent.KEYCODE_SPACE;
      case "PageUp" -> KeyEvent.KEYCODE_PAGE_UP;
      case "PageDown" -> KeyEvent.KEYCODE_PAGE_DOWN;
      case "Escape" -> KeyEvent.KEYCODE_ESCAPE;
      case "ArrowDown" -> KeyEvent.KEYCODE_DPAD_DOWN;
      case "ArrowUp" -> KeyEvent.KEYCODE_DPAD_UP;
      case "ArrowLeft" -> KeyEvent.KEYCODE_DPAD_LEFT;
      case "ArrowRight" -> KeyEvent.KEYCODE_DPAD_RIGHT;
      case "End" -> KeyEvent.KEYCODE_MOVE_END;
      case "Home" -> KeyEvent.KEYCODE_MOVE_HOME;
      case "g" -> KeyEvent.KEYCODE_G;
      case "b" -> KeyEvent.KEYCODE_B;
      case "m" -> KeyEvent.KEYCODE_M;
      case "x" -> KeyEvent.KEYCODE_X;
      default -> throw new IllegalArgumentException(key);
    };
  }

  private static JSONArray focusAncestors(View view) {
    var tags = new JSONArray();
    for (View parent = view; parent != null;
        parent = parent.getParent() instanceof View host ? host : null) {
      tags.put(parent.getId());
    }
    return tags;
  }

  private static JSONArray visibleTags(View root, JSONArray observed) throws Exception {
    var tags = new JSONArray();
    if (observed == null) return tags;
    for (int i = 0; i < observed.length(); i++) {
      View host = root.findViewById(observed.getInt(i));
      if (host != null && host.isShown()) tags.put(host.getId());
    }
    return tags;
  }

  private static int height(View view, boolean selectReplay) {
    if (view.getVisibility() == View.GONE) return 0;
    if (selectReplay && view instanceof ViewGroup scope && scope.getChildCount() == 0
        && (view instanceof RnbaseHardwareKeyScope
          || view.getClass().getEnclosingClass() == RnbaseDisabledFocusManager.class)) return 0;
    if (!(view instanceof ViewGroup group) || view instanceof ReactEditText) return 48;
    int result = 0;
    for (int i = 0; i < group.getChildCount(); i++) result += height(group.getChildAt(i), selectReplay);
    return Math.max(48, result);
  }

  static void layoutPopupWindow(View root, ToolbarFocusTest.Projection projection) {
    layoutColumn(root, 0, height(root, true), projection, true, false, false);
  }

  private static void layoutPopoverToolbar(ToolbarFocusTest.Projection projection) {
    for (var entry : projection.previous.entrySet()) {
      String id = entry.getValue().optString("testID");
      if (!id.equals("toolbar") && !id.equals("popup") && !id.equals("inner-toolbar")) continue;
      if (!(projection.mounted.get(entry.getKey()) instanceof ViewGroup group)
          || !group.isAttachedToWindow()) continue;
      int width = id.equals("toolbar") ? 240 : 80;
      int left = id.equals("popup") ? 80 : group.getLeft();
      layoutAt(group, left, group.getTop(), width, 48);
      int count = group.getChildCount();
      for (int index = 0; index < count; index++) {
        int childWidth = width / count;
        layoutAt(group.getChildAt(index), index * childWidth, 0, childWidth, 48);
      }
    }
  }

  private static void layoutColumn(View view, int top, int height,
      ToolbarFocusTest.Projection projection, boolean compact, boolean horizontal,
      boolean reverseNavigationList) {
    if (!(view instanceof ReactRootView)) {
      layoutAt(view, 0, top, 240, height);
    }
    if (view instanceof ViewGroup group && !(view instanceof ReactEditText)) {
      int offset = 0;
      for (int i = 0; i < group.getChildCount(); i++) {
        View child = group.getChildAt(i);
        int size = height(child, compact);
        layoutColumn(child, offset, size, projection, compact, horizontal, reverseNavigationList);
        offset += size;
      }
      JSONObject props = projection.previous.get(view.getId());
      if (props != null && props.optString("testID").equals("horizontal-list")) {
        int count = group.getChildCount();
        for (int index = 0; index < count; index++) {
          View child = group.getChildAt(index);
          int width = 240 / count;
          int column = reverseNavigationList ? count - 1 - index : index;
          layoutAt(child, column * width, 0, width, 48);
          if (child instanceof ViewGroup item && item.getChildCount() > 0) {
            layoutAt(item.getChildAt(0), 0, 0, width, 48);
          }
        }
      }
      if (horizontal && props != null && props.optString("testID").equals("toolbar")) {
        View next = null;
        for (int i = 0; i < group.getChildCount(); i++) {
          View child = group.getChildAt(i);
          JSONObject childProps = projection.previous.get(child.getId());
          if (childProps != null && childProps.optString("testID").equals("next")) next = child;
        }
        if (next != null) layoutAt(next, 120, 0, 120, 48);
      }
    }
  }

  private static void layoutAt(View view, int left, int top, int width, int height) {
    view.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
    view.layout(left, top, left + width, top + height);
  }

  static JSONArray collectEvents(boolean fabricTimestamp) {
    return collectEvents(fabricTimestamp, false);
  }

  static JSONArray collectEvents(boolean fabricTimestamp, boolean coalesceChanges) {
    var records = new JSONArray();
    long[] timestamp = new long[1];
    var emitter = (RCTModernEventEmitter) Proxy.newProxyInstance(
        RCTModernEventEmitter.class.getClassLoader(), new Class<?>[] {RCTModernEventEmitter.class},
        (proxy, method, args) -> {
          if (method.getName().equals("receiveEvent")) {
            var payload = args[5] == null ? new JSONObject() : (JSONObject) ToolbarFocusTest.toJson(args[5]);
            // Replicate the field added by Fabric's UIManagerBinding before dispatch to React.
            if (fabricTimestamp && !payload.has("timeStamp")) payload.put("timeStamp", timestamp[0]);
            records.put(new JSONObject().put("type", args[2]).put("tag", args[1])
                .put("payload", payload));
          }
          return null;
        });
    var events = AndroidMenuTabBridgeTest.EventBridge.events;
    for (int index = 0; index < events.size(); index++) {
      var event = events.get(index);
      if (coalesceChanges && event.getEventName().equals("topChange") && event.canCoalesce()
          && index + 1 < events.size()) {
        var next = events.get(index + 1);
        if (next.getViewTag() == event.getViewTag() && next.getEventName().equals(event.getEventName())
            && next.getCoalescingKey() == event.getCoalescingKey()) {
          // Fabric dispatches these through its unique-event queue, keeping the newest sample.
          event.dispose();
          continue;
        }
      }
      timestamp[0] = event.getTimestampMs();
      event.dispatchModern(emitter);
      event.dispose();
    }
    events.clear();
    return records;
  }

  static PointF centerInWindow(View target) {
    int[] location = new int[2];
    target.getLocationInWindow(location);
    return new PointF(location[0] + target.getWidth() / 2f, location[1] + target.getHeight() / 2f);
  }

  static int mouse(Object window, ReactRootView root, PointF point, int action,
      long downTime, JSONArray input, int pointerId) throws Exception {
    int hit = hitTag(root, point);
    MotionEvent event = pointerEvent(point, action, downTime, MotionEvent.TOOL_TYPE_MOUSE, pointerId);
    input.put(new JSONObject().put("action", MotionEvent.actionToString(action))
        .put("x", event.getX()).put("y", event.getY()).put("deviceId", event.getDeviceId())
        .put("pointerId", event.getPointerId(0)).put("buttons", event.getButtonState())
        .put("source", event.getSource()).put("downTime", event.getDownTime()));
    dispatch(window, event);
    return hit;
  }

  private static int hitTag(ReactRootView root, PointF point) {
    int[] origin = new int[2];
    root.getLocationInWindow(origin);
    return TouchTargetHelper.findTargetTagForTouch(point.x - origin[0], point.y - origin[1], root);
  }

  static void pointer(Object window, View target, int action, long downTime, int toolType) {
    dispatch(window, pointerEvent(centerInWindow(target), action, downTime, toolType, 0));
  }

  static MotionEvent pointer(Object window, PointF point, int action, long downTime, int toolType) {
    MotionEvent event = pointerEvent(point, action, downTime, toolType, 0);
    dispatch(window, event);
    return event;
  }

  private static MotionEvent pointerEvent(PointF point, int action, long downTime, int toolType,
      int pointerId) {
    return pointerEvent(point, action, downTime, toolType, pointerId, MotionEvent.BUTTON_PRIMARY);
  }

  static MotionEvent pointerEvent(PointF point, int action, long downTime, int toolType,
      int pointerId, int mouseButton) {
    var pointer = new MotionEvent.PointerProperties();
    pointer.id = pointerId;
    pointer.toolType = toolType;
    var coords = new MotionEvent.PointerCoords();
    coords.x = point.x;
    coords.y = point.y;
    boolean held = action == MotionEvent.ACTION_DOWN || action == MotionEvent.ACTION_MOVE;
    coords.pressure = held ? 1 : 0;
    boolean mouse = toolType == MotionEvent.TOOL_TYPE_MOUSE;
    int buttons = mouse && held ? mouseButton : 0;
    long time = SystemClock.uptimeMillis();
    int source = mouse ? InputDevice.SOURCE_MOUSE : InputDevice.SOURCE_TOUCHSCREEN;
    if (toolType == MotionEvent.TOOL_TYPE_STYLUS) source = InputDevice.SOURCE_STYLUS;
    return MotionEvent.obtain(downTime, time, action, 1,
        new MotionEvent.PointerProperties[]{pointer}, new MotionEvent.PointerCoords[]{coords},
        0, buttons, 1, 1, 0, 0, source, 0);
  }

  static void dispatch(Object window, InputEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }
}
