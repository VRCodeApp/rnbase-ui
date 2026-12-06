package com.rnbaseui.keyboard;

import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.content.res.Resources;
import android.graphics.PointF;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyCharacterMap;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import com.facebook.react.R;
import com.facebook.react.ReactRootView;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
import com.facebook.react.uimanager.util.ReactFindViewUtil;
import com.facebook.react.views.textinput.ReactEditText;
import java.nio.file.Path;
import java.time.Duration;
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
import org.robolectric.shadow.api.Shadow;
import org.robolectric.shadows.ShadowKeyCharacterMap;
import org.robolectric.shadows.ShadowResources;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp", shadows = {
    ToolbarFocusTest.EventBoundary.class, PopupFinalFocusTest.MapFactory.class,
    PopupFinalFocusTest.MouseCursor.class, TextPopupFieldWindowTest.ReactStrings.class,
    TextPopupFieldWindowTest.LockingKeyCharacterMap.class,
})
public class TextPopupFieldWindowTest {
  @Implements(KeyCharacterMap.class)
  public static class LockingKeyCharacterMap extends ShadowKeyCharacterMap {
    @Implementation
    protected static char nativeGetCharacter(long map, int code, int modifiers) {
      // Robolectric's virtual map handles Shift but omits the Latin CapsLock mapping.
      if ((modifiers & KeyEvent.META_CAPS_LOCK_ON) != 0
          && code >= KeyEvent.KEYCODE_A && code <= KeyEvent.KEYCODE_Z) {
        modifiers ^= KeyEvent.META_SHIFT_ON;
      }
      return ShadowKeyCharacterMap.nativeGetCharacter(map, code, modifiers);
    }
  }

  @Implements(Resources.class)
  public static class ReactStrings extends ShadowResources {
    @RealObject private Resources resources;

    @Implementation protected String getString(int id) {
      // The packed fixture uses React Native's classes without its Android resource bundle.
      if (id == R.string.combobox_description) return "Combo Box";
      if (id == R.string.menu_description) return "Menu";
      if (id == R.string.menuitem_description) return "Menu Item";
      if (id == R.string.toolbar_description) return "Tool Bar";
      return Shadow.directlyOn(resources, Resources.class, "getString", ClassParameter.from(int.class, id));
    }
  }

  @Test public void dispatchFieldInputInTheActivity() throws Exception {
    String directory = System.getProperty("rnbase.textPopupFieldExchange");
    Assume.assumeNotNull(directory);
    Path exchange = Path.of(directory);
    boolean defaultGenericKeys = Boolean.parseBoolean(System.getProperty("rnbase.textPopupFieldGenericKeys", "true"));
    var manifest = ToolbarFocusTest.read(exchange.resolve("scenarios.json"), 150);
    JSONArray scenarios = manifest.getJSONArray("ids");
    var keyProfiles = manifest.optJSONObject("genericKeys");
    boolean imperativeFocus = manifest.optBoolean("imperativeFocus", true);
    boolean pointerEvents = manifest.optBoolean("pointerEvents", true);
    boolean waitForWindow = manifest.optBoolean("waitForWindow");
    boolean observeMouse = manifest.optBoolean("observeMousePress");
    ReactFeatureFlags.dispatchPointerEvents = pointerEvents;
    try {
      for (int index = 0; index < scenarios.length(); index++) {
        String id = scenarios.getString(index);
        boolean genericKeys = keyProfiles == null ? defaultGenericKeys : keyProfiles.optBoolean(id, defaultGenericKeys);
        ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
        ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
          @Override public boolean enableKeyEvents() { return genericKeys; }
          @Override public boolean enableImperativeFocus() { return imperativeFocus; }
          @Override public boolean enableImperativeEvents() { return imperativeFocus; }
        });
        replay(exchange, id, genericKeys, pointerEvents, waitForWindow, observeMouse);
      }
    } finally {
      ReactFeatureFlags.dispatchPointerEvents = false;
    }
  }

  private static void replay(Path exchange, String id, boolean genericKeys, boolean pointerEvents,
      boolean waitForWindow, boolean observeMouse) throws Exception {
    RnbaseMouseModifiers mouseObserver = null;
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      var activity = controller.get();
      activity.setTheme(android.R.style.Theme_Material_Light_NoActionBar);
      controller.setup().visible();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var react = observeMouse ? new ContextMenuReleaseTest.ReleaseContext(activity) {
        // The projection owns tag lookup. Android and RN perform the actual release hit test.
        @Override public UIManager getFabricUIManager() {
          return (UIManager) java.lang.reflect.Proxy.newProxyInstance(UIManager.class.getClassLoader(),
              new Class<?>[]{UIManager.class}, (proxy, method, args) -> {
                if (method.getName().equals("resolveView")) return activity.findViewById((int) args[0]);
                if (method.getReturnType() == boolean.class) return false;
                return null;
              });
        }
      } : new BridgeReactContext(activity) {
        @Override public boolean hasActiveReactInstance() { return true; }
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
        // Stock ScrollView can query Fabric during editor focus search. There is no JNI tree here.
        @Override public UIManager getFabricUIManager() { return null; }
      };
      var context = new ThemedReactContext(react, activity, "TextPopupField", 1);
      var pressProbe = observeMouse ? ContextMenuReleaseTest.mousePressProbe("getPrimaryPressRoute") : null;
      if (observeMouse) {
        mouseObserver = new RnbaseMouseModifiers(react);
        mouseObserver.initialize();
      }
      var root = PopupFinalFocusTest.inputRoot(context, genericKeys, pointerEvents);
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
      var projection = new ToolbarFocusTest.Projection(context, root, true);
      PopupFinalFocusTest.collectEvents(true);
      KeyEvent pressed = null;
      var typeaheadKeys = new TypeaheadKeys();
      View mouseTarget = null;
      long mouseDown = 0;
      int heldTool = MotionEvent.TOOL_TYPE_MOUSE;
      long tapDown = 0;
      ReactEditText composingEditor = null;
      InputConnection composition = null;
      if (waitForWindow) {
        ToolbarFocusTest.write(exchange.resolve(id + "-ready.json"),
            new JSONObject().put("windowFocused", decor.hasWindowFocus()));
      }
      for (int index = 0; ; index++) {
        String packet = id + "-" + index;
        var request = ToolbarFocusTest.read(exchange.resolve(packet + "-send.json"), index == 0 ? 150 : 45);
        String action = request.optString("action");
        if (action.equals("done")) return;
        boolean layoutWithYoga = request.has("frames");
        projection.reconcileChildOrder = layoutWithYoga;
        projection.mount(request.getJSONObject("tree"));
        for (var entry : projection.previous.entrySet()) {
          View view = projection.mounted.get(entry.getKey());
          if (view.isAttachedToWindow()) {
            view.setVisibility(entry.getValue().optString("display").equals("none") ? View.GONE : View.VISIBLE);
          }
        }
        var absoluteDismissControls = new HashSet<Integer>();
        var projectedDismissControls = request.optJSONArray("absoluteDismissControls");
        if (projectedDismissControls != null) {
          for (int i = 0; i < projectedDismissControls.length(); i++) {
            absoluteDismissControls.add(projectedDismissControls.getInt(i));
          }
        }
        if (layoutWithYoga) {
          var size = request.getJSONArray("window");
          NavigationMenuSizingWindowTest.measureAndLayout(decor, 0, 0, size.getInt(0), size.getInt(1));
          NavigationMenuSizingWindowTest.measureAndLayout(root, 0, 0, size.getInt(0), size.getInt(1));
          NavigationMenuSizingWindowTest.mountFrames(root, projection, request.getJSONObject("frames"));
        } else {
          layout(root, 0, projection, absoluteDismissControls);
        }
        shadowOf(Looper.getMainLooper()).idle();
        var mountEvents = PopupFinalFocusTest.collectEvents(true);
        int beforeCommands = tag(decor.findFocus());
        projection.applyCommands(request.getJSONArray("commands"));
        int beforeInput = tag(decor.findFocus());
        View target = root.findViewById(request.optInt("target", View.NO_ID));
        int hit = View.NO_ID;
        KeyEvent inputKey = null;
        JSONObject tapInput = null;
        JSONObject hoverInput = null;
        switch (action) {
          case "accessibility-click" -> PopupFinalFocusTest.dispatchAccessibilityClick(id, target);
          case "focus" -> {
            assertNotNull(packet + " focus target", target);
            target.requestFocus();
          }
          case "focus-from-touch" -> {
            assertNotNull(packet + " focus target", target);
            assertTrue(packet + " focus target accepts request", target.requestFocusFromTouch());
          }
          case "mouse-hover" -> {
            assertNotNull(packet + " hover target", target);
            assertTrue(packet + " hover target visible", target.isShown());
            assertTrue(packet + " no pending mouse press", mouseTarget == null);
            hit = hit(root, target);
            PopupFinalFocusTest.pointer(window, target, MotionEvent.ACTION_HOVER_MOVE,
                SystemClock.uptimeMillis(), MotionEvent.TOOL_TYPE_MOUSE);
          }
          case "mouse-hover-point" -> {
            assertTrue(packet + " no pending mouse press", mouseTarget == null);
            var point = point(request.getJSONArray("point"));
            hit = hit(root, point.x, point.y);
            var event = PopupFinalFocusTest.pointer(window, point, MotionEvent.ACTION_HOVER_MOVE,
                SystemClock.uptimeMillis(), MotionEvent.TOOL_TYPE_MOUSE);
            hoverInput = new JSONObject().put("point", new JSONArray().put(event.getX()).put(event.getY()))
                .put("source", event.getSource()).put("tool", event.getToolType(0))
                .put("action", event.getActionMasked()).put("buttons", event.getButtonState());
          }
          case "mouse-down" -> {
            assertNotNull(packet + " pointer target", target);
            assertTrue(packet + " pointer target visible", target.isShown());
            assertTrue(packet + " no pending mouse press", mouseTarget == null);
            mouseTarget = target;
            heldTool = request.optBoolean("finger") ? MotionEvent.TOOL_TYPE_FINGER : MotionEvent.TOOL_TYPE_MOUSE;
            mouseDown = SystemClock.uptimeMillis();
            hit = hit(root, mouseTarget);
            PopupFinalFocusTest.pointer(window, target, MotionEvent.ACTION_DOWN, mouseDown, heldTool);
          }
          case "mouse-move", "mouse-up", "mouse-cancel" -> {
            assertNotNull(packet + " preceding mouse press", mouseTarget);
            int phase = switch (action) {
              case "mouse-move" -> MotionEvent.ACTION_MOVE;
              case "mouse-up" -> MotionEvent.ACTION_UP;
              default -> MotionEvent.ACTION_CANCEL;
            };
            hit = hit(root, mouseTarget);
            PopupFinalFocusTest.pointer(window, mouseTarget, phase, mouseDown, heldTool);
            if (phase != MotionEvent.ACTION_MOVE) mouseTarget = null;
          }
          case "tap-down", "tap-move", "tap-up", "tap-cancel" -> {
            boolean down = action.equals("tap-down");
            assertTrue(packet + " matched tap phase", down == (tapDown == 0));
            if (down) tapDown = SystemClock.uptimeMillis();
            if (request.has("elapsed")) {
              long remaining = tapDown + request.getLong("elapsed") - SystemClock.uptimeMillis();
              assertTrue(packet + " monotonic contact clock", remaining >= 0);
              shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(remaining));
            }
            var point = point(request.getJSONArray("point"));
            hit = hit(root, point.x, point.y);
            int tool = request.optBoolean("mouse") ? MotionEvent.TOOL_TYPE_MOUSE : MotionEvent.TOOL_TYPE_FINGER;
            int phase = switch (action) {
              case "tap-down" -> MotionEvent.ACTION_DOWN;
              case "tap-move" -> MotionEvent.ACTION_MOVE;
              case "tap-cancel" -> MotionEvent.ACTION_CANCEL;
              default -> MotionEvent.ACTION_UP;
            };
            var event = PopupFinalFocusTest.pointer(window, point, phase, tapDown, tool);
            tapInput = new JSONObject().put("point", new JSONArray().put(event.getX()).put(event.getY()))
                .put("source", event.getSource()).put("tool", event.getToolType(0))
                .put("action", event.getActionMasked()).put("downTime", event.getDownTime())
                .put("eventTime", event.getEventTime()).put("buttons", event.getButtonState());
            if (phase == MotionEvent.ACTION_UP || phase == MotionEvent.ACTION_CANCEL) tapDown = 0;
          }
          case "key-down" -> {
            if (request.optBoolean("freshKeyClock")) {
              shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(20));
            }
            long time = SystemClock.uptimeMillis();
            pressed = new KeyEvent(time, time, KeyEvent.ACTION_DOWN, keyCode(request.getString("key")),
                0, request.optInt("keyModifiers"), KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD);
            dispatch(window, pressed);
            if (request.optBoolean("traceInputKey")) inputKey = pressed;
          }
          case "key-up" -> {
            assertNotNull(packet + " preceding key press", pressed);
            var release = KeyEvent.changeAction(pressed, KeyEvent.ACTION_UP);
            dispatch(window, release);
            if (request.optBoolean("traceInputKey")) inputKey = release;
            pressed = null;
          }
          case "typeahead-key-down", "typeahead-key-up" -> {
            inputKey = typeaheadKeys.event(request.getString("key"), action.endsWith("down"));
            dispatch(window, inputKey);
          }
          case "text", "replace-text", "select-text" -> {
            assertTrue(packet + " focused editor", decor.findFocus() instanceof ReactEditText);
            var editor = (ReactEditText) decor.findFocus();
            var connection = editor.onCreateInputConnection(new EditorInfo());
            assertNotNull(packet + " input connection", connection);
            if (action.equals("replace-text")) {
              assertTrue(connection.setSelection(0, editor.length()));
            }
            if (action.equals("select-text")) {
              ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
              assertSame(packet + " editor retains keyboard-mode focus", editor, decor.findFocus());
              int caret = request.getInt("caret");
              assertTrue(connection.setSelection(caret, request.optInt("selectionEnd", caret)));
            } else {
              assertTrue(connection.commitText(request.getString("text"), 1));
            }
          }
          case "compose-region", "compose-text", "finish-composition" -> {
            assertTrue(packet + " focused editor", decor.findFocus() instanceof ReactEditText);
            var editor = (ReactEditText) decor.findFocus();
            if (composingEditor != editor) {
              composingEditor = editor;
              composition = editor.onCreateInputConnection(new EditorInfo());
            }
            assertNotNull(packet + " input connection", composition);
            if (action.equals("compose-region")) {
              assertTrue(composition.setComposingRegion(0, editor.length()));
            } else if (action.equals("compose-text")) {
              assertTrue(composition.setComposingText(request.getString("text"), 1));
            } else {
              assertTrue(composition.finishComposingText());
            }
          }
          case "" -> {}
          default -> throw new AssertionError(packet + " unknown action " + action);
        }
        shadowOf(Looper.getMainLooper()).idle();
        assertTrue(packet + " window currently focused", decor.hasWindowFocus());
        assertSame(packet + " focus queried through the window", activity.getWindow().getCurrentFocus(), decor.findFocus());
        var events = new JSONArray();
        for (int eventIndex = 0; eventIndex < mountEvents.length(); eventIndex++) {
          var event = mountEvents.getJSONObject(eventIndex);
          // Projection initializes ReactEditText with setText. Fabric applies initial text as state
          // and suppresses the TextWatcher for that update.
          if (event.getString("type").equals("topChange")) event.put("projectedInitialText", true);
          events.put(event);
        }
        boolean traceComposition = request.optBoolean("traceComposition");
        // Keep the newest coalescible edit per input transaction, as Fabric does.
        var delivered = PopupFinalFocusTest.collectEvents(true,
            id.startsWith("autocomplete-348") || request.optBoolean("coalesceTextChanges"));
        for (int eventIndex = 0; eventIndex < delivered.length(); eventIndex++) {
          events.put(delivered.getJSONObject(eventIndex));
        }
        var result = ToolbarFocusTest.result(decor)
            .put("beforeCommands", beforeCommands).put("beforeInput", beforeInput).put("events", events)
            .put("genericKeys", ReactNativeFeatureFlags.enableKeyEvents());
        if (pressProbe != null) {
          ContextMenuReleaseTest.recordPressOwnership(result, mouseObserver, pressProbe, "primaryPressRoute", 0.0);
          if (request.optBoolean("probeMenuDrag")) {
            var begin = ContextMenuReleaseTest.mousePressProbe("beginMenuMouseDrag");
            if (begin != null) {
              ContextMenuReleaseTest.recordPressOwnership(result, mouseObserver, begin, "menuDrag", false);
              var release = ContextMenuReleaseTest.mousePressProbe("getMenuMouseReleasePath");
              for (int i = 0; i < events.length(); i++) {
                var event = events.getJSONObject(i);
                if (!event.getString("type").equals("topTouchEnd")) continue;
                var payload = event.getJSONObject("payload");
                var path = (com.facebook.react.bridge.ReadableArray) release.invoke(mouseObserver,
                    payload.getDouble("targetSurface"), payload.getDouble("target"),
                    payload.getDouble("identifier"), payload.getDouble("timestamp"));
                event.put("menuReleasePath", new JSONArray(path.toArrayList()));
              }
            }
          }
        }
        if (request.has("radioTabGroup")) {
          View group = root.findViewById(request.getInt("radioTabGroup"));
          assertNotNull(packet + " radio group", group);
          result.put("forwardCandidates", RadioArrowKeyTest.sequentialRadios(group, View.FOCUS_FORWARD))
              .put("backwardCandidates", RadioArrowKeyTest.sequentialRadios(group, View.FOCUS_BACKWARD));
        }
        if (layoutWithYoga) result.put("layoutEvents", mountEvents);
        if (hoverInput != null) result.put("hoverInput", hoverInput);
        if (request.has("probePoint")) {
          var point = point(request.getJSONArray("probePoint"));
          result.put("probeHit", hit(root, point.x, point.y));
        }
        if ((request.optBoolean("traceFocusIdentity") || request.optBoolean("traceChipFocus") || request.optBoolean("traceTypeahead")
            || request.optBoolean("traceInputKey"))
            && decor.findFocus() != null) {
          View focused = decor.findFocus();
          assertSame(packet + " focused object is the projected host", projection.mounted.get(focused.getId()), focused);
          result.put("focusIdentity", System.identityHashCode(focused));
        }
        if (inputKey != null) {
          var keyInput = new JSONObject().put("keyCode", inputKey.getKeyCode())
              .put("action", inputKey.getAction()).put("metaState", inputKey.getMetaState())
              .put("source", inputKey.getSource())
              .put("capsLock", inputKey.isCapsLockOn()).put("shift", inputKey.isShiftPressed())
              .put("ctrl", inputKey.isCtrlPressed()).put("unicode", inputKey.getUnicodeChar());
          if (request.optBoolean("freshKeyClock")) keyInput.put("downTime", inputKey.getDownTime());
          result.put("inputKey", keyInput);
        }
        if (tapInput != null) result.put("tapInput", tapInput);
        View editor = root.findViewById(request.optInt("input", View.NO_ID));
        if (editor instanceof ReactEditText input) {
          result.put("text", input.getText().toString());
          if (request.optBoolean("probeInputConnection")) {
            var info = new EditorInfo();
            boolean accepted = decor.findFocus() == input && input.onCreateInputConnection(info) != null;
            result.put("editorConnection", new JSONObject().put("accepted", accepted)
                .put("selection", new JSONArray().put(info.initialSelStart).put(info.initialSelEnd)));
          }
          if (traceComposition) {
            result.put("composingSpan", new JSONArray()
                .put(BaseInputConnection.getComposingSpanStart(input.getText()))
                .put(BaseInputConnection.getComposingSpanEnd(input.getText())));
          }
          if (request.has("inspect")) {
            result.put("selection", new JSONArray().put(input.getSelectionStart()).put(input.getSelectionEnd()));
            result.put("lineCount", input.getLayout() == null ? 0 : input.getLayout().getLineCount());
          }
        }
        if (request.has("inspect")) result.put("nodes", inspectNodes(root, request.getJSONArray("inspect"),
            request.optBoolean("traceFocusIdentity") || request.optBoolean("traceChipRemove") || layoutWithYoga));
        View list = root.findViewById(request.optInt("list", View.NO_ID));
        result.put("listVisible", list != null && list.isAttachedToWindow() && list.isShown());
        if (request.has("observeVisible")) {
          var ids = request.getJSONArray("observeVisible");
          var visible = new JSONArray();
          for (int viewIndex = 0; viewIndex < ids.length(); viewIndex++) {
            View view = root.findViewById(ids.getInt(viewIndex));
            if (view != null && view.isAttachedToWindow() && view.isShown()) visible.put(view.getId());
          }
          result.put("visible", visible);
        }
        if (request.has("inspectContainment")) {
          var pair = request.getJSONObject("inspectContainment");
          View container = root.findViewById(pair.getInt("container"));
          View child = root.findViewById(pair.getInt("child"));
          assertNotNull(packet + " container mounted", container);
          assertNotNull(packet + " child mounted", child);
          result.put("insideContainer", container.findViewById(child.getId()) == child);
        }
        if (request.has("observeHosts")) {
          var tags = request.getJSONArray("observeHosts");
          var hosts = new JSONObject();
          for (int hostIndex = 0; hostIndex < tags.length(); hostIndex++) {
            int tag = tags.getInt(hostIndex);
            View view = root.findViewById(tag);
            if (view != null && view.isAttachedToWindow()) {
              assertSame(packet + " observed object is the projected host", projection.mounted.get(tag), view);
              hosts.put(String.valueOf(tag), new JSONObject().put("identity", System.identityHashCode(view))
                  .put("shown", view.isShown()).put("alpha", view.getAlpha()));
            }
          }
          result.put("observedHosts", hosts);
        }
        if (request.has("observe")) {
          int tag = request.getInt("observe");
          View observed = root.findViewById(tag);
          assertNotNull(packet + " observed view", observed);
          assertTrue(packet + " observed view is mounted in the window", observed.isAttachedToWindow());
          var props = projection.previous.get(tag);
          String nativeID = props.getString("nativeID");
          assertSame(packet + " observed native identity", observed, ReactFindViewUtil.findView(root, nativeID));
          result.put("observed", new JSONObject().put("tag", tag).put("className", observed.getClass().getSimpleName())
              .put("focused", observed.isFocused()).put("focusable", observed.isFocusable()).put("nativeID", nativeID)
              .put("genericKeys", ReactNativeFeatureFlags.enableKeyEvents()));
          if (traceComposition) {
            result.getJSONObject("observed").put("visible", observed.isShown())
                .put("accessibilityLabel", observed.createAccessibilityNodeInfo().getContentDescription());
          }
        }
        View popup = root.findViewById(request.optInt("popup", View.NO_ID));
        result.put("popupVisible", popup != null && popup.isAttachedToWindow() && popup.isShown());
        result.put("touchMode", decor.isInTouchMode());
        result.put("hit", hit).put("heldTarget", tag(mouseTarget));
        if (request.optBoolean("traceMouse")) {
          var bounds = new JSONObject();
          var layouts = new JSONObject();
          for (var entry : projection.mounted.entrySet()) {
            View view = entry.getValue();
            if (!view.isAttachedToWindow()) continue;
            int[] location = new int[2];
            view.getLocationInWindow(location);
            bounds.put(String.valueOf(entry.getKey()), new JSONArray()
                .put(location[0]).put(location[1]).put(view.getWidth()).put(view.getHeight()));
            if (layoutWithYoga) {
              layouts.put(String.valueOf(entry.getKey()), new JSONArray()
                  .put(view.getLeft()).put(view.getTop()).put(view.getWidth()).put(view.getHeight()));
            }
          }
          result.put("bounds", bounds);
          if (layoutWithYoga) result.put("layouts", layouts);
        }
        ToolbarFocusTest.write(exchange.resolve(packet + "-receive.json"), result);
      }
    } finally {
      if (mouseObserver != null) mouseObserver.invalidate();
    }
  }

  private static int tag(View view) {
    return view == null ? View.NO_ID : view.getId();
  }

  private static JSONArray inspectNodes(ReactRootView root, JSONArray tags, boolean traceIdentity) throws Exception {
    var result = new JSONArray();
    for (int i = 0; i < tags.length(); i++) {
      View view = root.findViewById(tags.getInt(i));
      if (view == null || !view.isAttachedToWindow()) continue;
      var info = view.createAccessibilityNodeInfo();
      int[] location = new int[2];
      int[] rootLocation = new int[2];
      view.getLocationInWindow(location);
      root.getLocationInWindow(rootLocation);
      var ignoredAncestor = false;
      for (var parent = view.getParent(); parent instanceof View ancestor; parent = ancestor.getParent()) {
        if (ancestor.getImportantForAccessibility() == View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS) {
          ignoredAncestor = true;
          break;
        }
      }
      var actions = new JSONArray();
      for (var action : info.getActionList()) actions.put(action.getId());
      long labeledBy = ReflectionHelpers.getField(info, "mLabeledById");
      long source = ReflectionHelpers.getField(info, "mSourceNodeId");
      var node = new JSONObject().put("tag", view.getId())
          .put("role", String.valueOf(view.getTag(R.id.role)))
          .put("roleDescription", info.getExtras().getCharSequence("AccessibilityNodeInfo.roleDescription"))
          .put("sourceNodeId", Long.toString(source)).put("labeledByNodeId", Long.toString(labeledBy))
          .put("bounds", new JSONArray().put(location[0] - rootLocation[0])
              .put(location[1] - rootLocation[1]).put(view.getWidth()).put(view.getHeight()))
          .put("className", info.getClassName())
          .put("viewClass", view.getClass().getSimpleName())
          .put("contentDescription", info.getContentDescription())
          .put("text", info.getText()).put("stateDescription", info.getStateDescription())
          .put("focusable", view.isFocusable()).put("focused", view.isFocused())
          .put("editable", info.isEditable()).put("clickable", info.isClickable())
          .put("selected", info.isSelected()).put("multiLine", info.isMultiLine())
          .put("visible", info.isVisibleToUser()).put("shown", view.isShown())
          .put("important", view.getImportantForAccessibility())
          .put("ignoredAncestor", ignoredAncestor).put("actions", actions);
      if (traceIdentity) node.put("identity", System.identityHashCode(view)).put("enabled", info.isEnabled()).put("checked", info.isChecked());
      result.put(node);
    }
    return result;
  }

  private static int keyCode(String key) {
    return switch (key) {
      case "ArrowDown" -> KeyEvent.KEYCODE_DPAD_DOWN;
      case "ArrowUp" -> KeyEvent.KEYCODE_DPAD_UP;
      case "ArrowLeft" -> KeyEvent.KEYCODE_DPAD_LEFT;
      case "ArrowRight" -> KeyEvent.KEYCODE_DPAD_RIGHT;
      case "Enter" -> KeyEvent.KEYCODE_ENTER;
      case "Escape" -> KeyEvent.KEYCODE_ESCAPE;
      case "Tab" -> KeyEvent.KEYCODE_TAB;
      case "Delete" -> KeyEvent.KEYCODE_FORWARD_DEL;
      case "Backspace" -> KeyEvent.KEYCODE_DEL;
      case " " -> KeyEvent.KEYCODE_SPACE;
      case "a" -> KeyEvent.KEYCODE_A;
      case "m" -> KeyEvent.KEYCODE_M;
      case "l" -> KeyEvent.KEYCODE_L;
      case "o" -> KeyEvent.KEYCODE_O;
      case "p" -> KeyEvent.KEYCODE_P;
      default -> throw new IllegalArgumentException(key);
    };
  }

  private static final class TypeaheadKeys {
    private final Map<Integer, Long> downTimes = new HashMap<>();
    private int modifiers;

    KeyEvent event(String key, boolean down) {
      int code = switch (key) {
        case "CapsLock" -> KeyEvent.KEYCODE_CAPS_LOCK;
        case "ControlLeft" -> KeyEvent.KEYCODE_CTRL_LEFT;
        case "ShiftLeft" -> KeyEvent.KEYCODE_SHIFT_LEFT;
        case "t" -> KeyEvent.KEYCODE_T;
        case "h" -> KeyEvent.KEYCODE_H;
        case "i" -> KeyEvent.KEYCODE_I;
        default -> throw new IllegalArgumentException(key);
      };
      int held = switch (code) {
        case KeyEvent.KEYCODE_SHIFT_LEFT -> KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON;
        case KeyEvent.KEYCODE_CTRL_LEFT -> KeyEvent.META_CTRL_ON | KeyEvent.META_CTRL_LEFT_ON;
        default -> 0;
      };
      // The input reader supplies the lock state before events reach the window.
      if (code == KeyEvent.KEYCODE_CAPS_LOCK && down) modifiers ^= KeyEvent.META_CAPS_LOCK_ON;
      modifiers = down ? modifiers | held : modifiers & ~held;
      long now = SystemClock.uptimeMillis();
      Long started = down ? downTimes.put(code, now) : downTimes.remove(code);
      assertTrue("one down and up for " + key, down == (started == null));
      return new KeyEvent(down ? now : started, now, down ? KeyEvent.ACTION_DOWN : KeyEvent.ACTION_UP,
          code, 0, modifiers, KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD);
    }
  }

  private static int layout(View view, int top, ToolbarFocusTest.Projection projection,
      Set<Integer> absoluteDismissControls) {
    if (view.getVisibility() == View.GONE) return 0;
    if (view instanceof ViewGroup group && group.getChildCount() == 0
        && view instanceof RnbaseHardwareKeyScope) return 0;
    if (absoluteDismissControls.contains(view.getId())) {
      view.measure(View.MeasureSpec.makeMeasureSpec(1, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(1, View.MeasureSpec.EXACTLY));
      view.layout(0, top, 1, top + 1);
      return 0;
    }
    int height = 0;
    if (view instanceof ViewGroup group && !(view instanceof ReactEditText)) {
      for (int index = 0; index < group.getChildCount(); index++) {
        height += layout(group.getChildAt(index), height, projection, absoluteDismissControls);
      }
    }
    height = Math.max(view instanceof ReactEditText editor && editor.getMaxLines() > 1 ? 100 : 48, height);
    var props = projection.previous.get(view.getId());
    if (props != null) height += props.optInt("paddingBottom");
    if (!(view instanceof ReactRootView)) {
      view.measure(View.MeasureSpec.makeMeasureSpec(240, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
      view.layout(0, top, 240, top + height);
    }
    return height;
  }

  private static int hit(ReactRootView root, View target) {
    int[] location = new int[2];
    target.getLocationInWindow(location);
    return hit(root, location[0] + target.getWidth() / 2f, location[1] + target.getHeight() / 2f);
  }

  private static PointF point(JSONArray coordinates) throws Exception {
    return new PointF((float) coordinates.getDouble(0), (float) coordinates.getDouble(1));
  }

  private static int hit(ReactRootView root, float x, float y) {
    int[] origin = new int[2];
    root.getLocationInWindow(origin);
    return TouchTargetHelper.findTargetTagForTouch(x - origin[0], y - origin[1], root);
  }

  private static void dispatch(Object window, KeyEvent event) {
    ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }
}
