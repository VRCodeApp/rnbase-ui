package com.rnbaseui.keyboard;

import static com.rnbaseui.keyboard.AndroidMenuTabBridgeTest.EventBridge.events;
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
import android.view.View;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.JSKeyDispatcher;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewManager;
import com.facebook.react.views.view.ReactViewGroup;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Set;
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
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    AndroidMenuTabBridgeTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class RadioArrowKeyTest {
  @Test public void clickThenArrow() throws Exception { replay("click"); }
  @Test public void shiftedLtrArrows() throws Exception { replay("ltr"); }
  @Test public void shiftedRtlArrows() throws Exception { replay("rtl"); }

  @Test public void tabAndArrowsLtr() throws Exception { replay("tab-ltr"); }
  @Test public void tabAndArrowsRtl() throws Exception { replay("tab-rtl"); }
  @Test public void tabAndArrowsWithoutSelection() throws Exception { replay("tab-readonly"); }
  @Test public void removedHighlightedRadio() throws Exception { replay("removal"); }

  @Test public void ignoredMetaArrow() throws Exception { replay("ignored-metaKey"); }
  @Test public void ignoredControlArrow() throws Exception { replay("ignored-ctrlKey"); }
  @Test public void ignoredAltArrow() throws Exception { replay("ignored-altKey"); }
  @Test public void onlyEnabledRadio() throws Exception { replay("ignored-single"); }

  @Test public void genericArrows() throws Exception { replay("generic"); }

  @Test public void acceptedSelection() throws Exception { replay("selection-accepted"); }
  @Test public void canceledSelection() throws Exception { replay("selection-canceled"); }
  @Test public void readOnlySelection() throws Exception { replay("selection-readOnly"); }
  @Test public void disabledSelection() throws Exception { replay("selection-disabled"); }

  private static void dispatch(View decor, KeyEvent key) {
    Object root = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
    ReflectionHelpers.callInstanceMethod(root, "dispatchInputEvent", ClassParameter.from(InputEvent.class, key));
    shadowOf(Looper.getMainLooper()).idle();
  }

  private static KeyEvent down(int code, int modifiers) {
    long time = SystemClock.uptimeMillis();
    return new KeyEvent(time, time, KeyEvent.ACTION_DOWN, code, 0, modifiers, 1, 0, 0, InputDevice.SOURCE_KEYBOARD);
  }

  private static void pressTab(View decor, boolean backward) {
    KeyEvent tab = down(KeyEvent.KEYCODE_TAB, backward ? KeyEvent.META_SHIFT_ON : 0);
    dispatch(decor, tab);
    dispatch(decor, KeyEvent.changeAction(tab, KeyEvent.ACTION_UP));
  }

  private static void applyExclusions(ReactViewGroup group, RnbaseHardwareKeyScopeManager manager,
      JSONArray radios, JSONArray excluded) throws Exception {
    Set<Integer> tags = new HashSet<>();
    for (int i = 0; i < excluded.length(); i++) tags.add(excluded.getInt(i));
    for (int i = 0; i < radios.length(); i++) {
      JSONObject radio = radios.getJSONObject(i);
      if (!radio.has("scope")) continue;
      manager.updateProperties(group.findViewById(radio.getInt("scope")),
          new ReactStylesDiffMap(JavaOnlyMap.of("skipKeyboardTab", tags.contains(radio.getInt("tag")))));
    }
  }

  private static JSONObject radioByTag(JSONArray radios, int tag) throws Exception {
    for (int i = 0; i < radios.length(); i++) {
      JSONObject radio = radios.getJSONObject(i);
      if (radio.getInt("tag") == tag) return radio;
    }
    throw new AssertionError("Missing radio " + tag);
  }

  private static JSONObject ignoredArrow(String route, View decor, View first, View outside,
      ReactViewGroup group, JSONArray radios) throws Exception {
    int modifier;
    switch (route) {
      case "ignored-metaKey": modifier = KeyEvent.META_META_ON; break;
      case "ignored-ctrlKey": modifier = KeyEvent.META_CTRL_ON; break;
      case "ignored-altKey": modifier = KeyEvent.META_ALT_ON; break;
      case "ignored-single": modifier = 0; break;
      default: throw new AssertionError(route);
    }
    var result = new JSONObject();
    var checked = new JSONArray().put(readSelection(group, radios));
    events.clear();
    var arrow = down(KeyEvent.KEYCODE_DPAD_DOWN, modifier);
    dispatch(decor, arrow);
    assertSame("ArrowDown destination", first, decor.findFocus());
    dispatch(decor, KeyEvent.changeAction(arrow, KeyEvent.ACTION_UP));
    assertSame("ArrowDown release destination", first, decor.findFocus());
    assertEquals("scoped deliveries", modifier == 0 ? 1 : 0, events.size());
    if (modifier == 0) {
      var event = events.get(0);
      assertEquals("topHardwareKey", event.getEventName());
      assertEquals(radios.getJSONObject(0).getInt("scope"), event.getViewTag());
      var payload = event.internal_getEventData$ReactAndroid();
      assertEquals("ArrowDown", payload.getString("key"));
      assertEquals(first.getId(), payload.getInt("focusedTag"));
      result.put("eventTag", event.getViewTag()).put("payload", new JSONObject(payload.toHashMap()));
    }
    checked.put(readSelection(group, radios));
    var focused = new JSONArray().put(decor.findFocus().getId());
    for (boolean backward : new boolean[] {false, true}) {
      var tab = down(KeyEvent.KEYCODE_TAB, backward ? KeyEvent.META_SHIFT_ON : 0);
      dispatch(decor, tab);
      View expected = backward ? first : outside;
      assertSame("Tab direction backward=" + backward, expected, decor.findFocus());
      dispatch(decor, KeyEvent.changeAction(tab, KeyEvent.ACTION_UP));
      assertSame(expected, decor.findFocus());
      focused.put(decor.findFocus().getId());
      checked.put(readSelection(group, radios));
    }
    return result.put("focused", focused).put("checked", checked).put("modifier", modifier);
  }

  private static JSONArray readSelection(ReactViewGroup group, JSONArray radios) throws Exception {
    var checked = new JSONArray();
    for (int i = 0; i < radios.length(); i++) {
      ReactViewGroup radio = group.findViewById(radios.getJSONObject(i).getInt("tag"));
      var node = radio.createAccessibilityNodeInfo();
      assertTrue("native radio is checkable", node.isCheckable());
      checked.put(node.isChecked());
    }
    return checked;
  }

  private static JSONArray sequentialRadios(ReactViewGroup group, int direction) {
    var views = new ArrayList<View>();
    group.addFocusables(views, direction, View.FOCUSABLES_ALL);
    var tags = new JSONArray();
    for (var view : views) tags.put(view.getId());
    return tags;
  }

  private static JSONObject removeHighlighted(Activity activity, ReactViewGroup group,
      RnbaseHardwareKeyScopeManager manager, JSONArray radios, JSONObject tree, View before,
      View after) throws Exception {
    View decor = activity.getWindow().getDecorView();
    JSONObject removal = tree.getJSONObject("removal");
    int removedTag = removal.getInt("removed");
    JSONObject registration = radioByTag(radios, removedTag);
    View removed = group.findViewById(removedTag);
    assertSame("the original c has window focus before detaching", removed, decor.findFocus());
    var retained = new JSONArray();
    var retainedViews = new ArrayList<View>();
    JSONArray retainedTags = removal.getJSONArray("retained");
    for (int i = 0; i < retainedTags.length(); i++) {
      int tag = retainedTags.getInt(i);
      retained.put(radioByTag(radios, tag));
      retainedViews.add(group.findViewById(tag));
    }
    group.removeView(removed);
    group.removeView(group.findViewById(registration.getInt("scope")));
    applyExclusions(group, manager, retained, removal.getJSONArray("excluded"));
    shadowOf(Looper.getMainLooper()).idle();
    assertFalse(removed.isAttachedToWindow());
    for (var view : retainedViews) assertSame(view, group.findViewById(view.getId()));
    View immediate = decor.findFocus();
    var observation = new JSONObject().put("detached", removedTag)
        .put("focusAfterRemoval", immediate == null ? View.NO_ID : immediate.getId())
        .put("checked", readSelection(group, retained))
        .put("forwardCandidates", sequentialRadios(group, View.FOCUS_FORWARD))
        .put("backwardCandidates", sequentialRadios(group, View.FOCUS_BACKWARD));
    assertTrue(before.requestFocusFromTouch());
    pressTab(decor, false);
    View forward = decor.findFocus();
    assertSame(forward, activity.getWindow().getCurrentFocus());
    observation.put("checkedAfterForward", readSelection(group, retained));
    assertTrue(after.requestFocusFromTouch());
    pressTab(decor, true);
    View backward = decor.findFocus();
    assertSame(backward, activity.getWindow().getCurrentFocus());
    return observation.put("checkedAfterBackward", readSelection(group, retained))
        .put("fromBefore", forward == null ? View.NO_ID : forward.getId())
        .put("fromAfter", backward == null ? View.NO_ID : backward.getId());
  }

  private static void replay(String route) throws Exception {
    String path = System.getProperty("rnbase.radioArrowExchange");
    Assume.assumeTrue("Supply the packed Fabric radio tree", path != null);
    Path directory = Path.of(path);
    JSONObject tree = new JSONObject(Files.readString(directory.resolve(route + "-tree.json")));
    JSONArray radios = tree.getJSONArray("initial");
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    boolean generic = route.equals("generic");
    boolean ignored = route.startsWith("ignored-");
    boolean selection = tree.optBoolean("selection");
    if (generic) ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return true; }
    });
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
      var appContext = new BridgeReactContext(activity) {
        @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
      };
      var context = new ThemedReactContext(appContext, activity, "RadioArrows", 1);
      var root = new LinearLayout(activity);
      root.setOrientation(LinearLayout.VERTICAL);
      var views = new ReactViewManager();
      var before = views.createViewInstance(context);
      before.setId(tree.has("before") ? tree.getJSONObject("before").getInt("tag") : View.generateViewId());
      views.setFocusable(before, !tree.has("before") || tree.getJSONObject("before").getBoolean("focusable"));
      if (!ignored) root.addView(before, 100, 40);
      // Resolve the manager used by the packed JS; the pristine archive has only the stock View.
      ReactViewManager groupManager = tree.getString("groupHost").equals("RnbaseRadioGroup")
          ? (ReactViewManager) new RnbaseHardwareKeyboardPackage().createViewManagers(appContext).stream()
              .filter(manager -> manager.getName().equals("RnbaseRadioGroup")).findFirst().orElseThrow()
          : views;
      ReactViewGroup group = groupManager.createViewInstance(context);
      JSONObject groupProps = tree.getJSONObject("groupProps");
      JavaOnlyMap nativeProps = JavaOnlyMap.of("role", groupProps.getString("role"));
      for (String prop : new String[] { "focusable", "accessible" }) {
        if (groupProps.has(prop)) nativeProps.putBoolean(prop, groupProps.getBoolean(prop));
      }
      groupManager.updateProperties(group, new ReactStylesDiffMap(nativeProps));
      root.addView(group, 100, radios.length() * 40);
      var manager = new RnbaseHardwareKeyScopeManager();
      for (int i = 0; i < radios.length(); i++) {
        JSONObject row = radios.getJSONObject(i);
        var radio = views.createViewInstance(context);
        radio.setId(row.getInt("tag"));
        views.updateProperties(radio, new ReactStylesDiffMap(JavaOnlyMap.of(
            "accessible", row.getBoolean("accessible"), "focusable", row.getBoolean("focusable"),
            "role", row.getString("role"), "accessibilityState", JavaOnlyMap.of(
                "checked", row.getBoolean("checked"), "disabled", row.optBoolean("disabled")))));
        group.addView(radio);
        if (!row.has("scope")) continue;
        var scope = manager.createViewInstance(context);
        scope.setId(row.getInt("scope"));
        var bindings = new JavaOnlyArray();
        for (int j = 0; j < row.getJSONArray("keys").length(); j++) bindings.pushString(row.getJSONArray("keys").getString(j));
        manager.updateProperties(scope, new ReactStylesDiffMap(JavaOnlyMap.of(
            "inputTag", radio.getId(), "menuTrigger", true, "keyBindings", bindings)));
        group.addView(scope);
      }
      if (tree.has("after")) {
        var after = views.createViewInstance(context);
        after.setId(tree.getJSONObject("after").getInt("tag"));
        views.setFocusable(after, tree.getJSONObject("after").getBoolean("focusable"));
        root.addView(after, 100, 40);
      }
      activity.setContentView(root);
      controller.windowFocusChanged(true);
      int width = View.MeasureSpec.makeMeasureSpec(320, View.MeasureSpec.EXACTLY);
      root.measure(width, width);
      root.layout(0, 0, 320, 320);
      for (int i = 0; i < radios.length(); i++) {
        group.<View>findViewById(radios.getJSONObject(i).getInt("tag")).layout(0, i * 40, 100, (i + 1) * 40);
      }
      applyExclusions(group, manager, radios, tree.getJSONArray("initialExcluded"));
      View decor = activity.getWindow().getDecorView();
      View first = root.findViewById(radios.getJSONObject(0).getInt("tag"));
      View entryTarget = tree.has("removal")
          ? root.findViewById(tree.getJSONArray("steps").getJSONObject(0).getInt("from")) : first;
      JSONArray[] transitions = {new JSONArray()};
      JSONArray entry = null;
      if (selection) {
        assertTrue(before.requestFocusFromTouch());
        decor.getViewTreeObserver().addOnGlobalFocusChangeListener((old, next) -> {
          try {
            transitions[0].put(new JSONObject().put("from", old == null ? View.NO_ID : old.getId())
                .put("to", next == null ? View.NO_ID : next.getId()));
          } catch (org.json.JSONException error) {
            throw new AssertionError(error);
          }
        });
        assertTrue(first.requestFocusFromTouch());
        assertSame(first, activity.getWindow().getCurrentFocus());
        entry = transitions[0];
      } else if (route.equals("click") || ignored || route.startsWith("tab-")) {
        // The original ignored and directional-loop cases explicitly focus a before the arrow.
        assertTrue(entryTarget.requestFocusFromTouch());
      } else {
        assertTrue(before.requestFocusFromTouch());
        pressTab(decor, false);
      }
      assertSame(entryTarget, decor.findFocus());
      assertSame(entryTarget, activity.getWindow().getCurrentFocus());
      JSONArray initialChecked = readSelection(group, radios);
      if (ignored) {
        var result = ignoredArrow(route, decor, first,
            root.findViewById(tree.getJSONObject("after").getInt("tag")), group, radios);
        Files.writeString(directory.resolve(route + "-events.json"), result.toString());
        return;
      }
      // A registration only opts in to Shift. Other modifiers and unbound keys remain available.
      for (int modifiers : new int[] {KeyEvent.META_ALT_ON, KeyEvent.META_CTRL_ON,
          KeyEvent.META_SHIFT_ON | KeyEvent.META_CTRL_ON, KeyEvent.META_META_ON}) {
        events.clear();
        first.dispatchKeyEvent(down(KeyEvent.KEYCODE_DPAD_DOWN, modifiers));
        assertTrue(events.isEmpty());
      }
      var stock = new JSKeyDispatcher();
      JSONArray returned = new JSONArray();
      JSONArray steps = tree.getJSONArray("steps");
      for (int i = 0; i < steps.length(); i++) {
        JSONObject step = steps.getJSONObject(i);
        int fromTag = step.getInt("from");
        int toTag = step.getInt("to");
        assertEquals(fromTag, decor.findFocus().getId());
        String name = step.getString("key");
        if (name.equals("Tab") || name.equals("Shift+Tab")) {
          pressTab(decor, name.equals("Shift+Tab"));
          View expected = root.findViewById(toTag);
          assertSame(name + " from " + fromTag, expected, decor.findFocus());
          assertSame(expected, activity.getWindow().getCurrentFocus());
          returned.put(new JSONObject().put("focusedAfter", expected.getId())
              .put("checked", readSelection(group, radios)));
          applyExclusions(group, manager, radios, step.getJSONArray("excluded"));
          continue;
        }
        JSONObject from = radioByTag(radios, fromTag);
        JSONObject to = radioByTag(radios, toTag);
        int code = KeyEvent.keyCodeFromString("KEYCODE_DPAD_" + name.substring("Arrow".length()).toUpperCase(java.util.Locale.ROOT));
        boolean shift = step.getBoolean("shiftKey");
        KeyEvent key = down(code, shift ? KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON : 0);
        events.clear();
        transitions[0] = new JSONArray();
        if (generic) {
          stock.setFocusedView(decor.findFocus().getId());
          stock.handleKeyEvent(key, UIManagerHelper.getEventDispatcherForReactTag(context, from.getInt("tag")), 1);
        }
        dispatch(decor, key);
        assertEquals("one scoped " + name + " down", 1, events.size());
        var event = events.get(0);
        assertEquals(generic ? "topKeyDown" : "topHardwareKey", event.getEventName());
        assertEquals(from.getInt(generic ? "tag" : "scope"), event.getViewTag());
        var data = event.internal_getEventData$ReactAndroid();
        assertEquals(name, data.getString("key"));
        assertEquals(from.getInt("tag"), data.getInt(generic ? "target" : "focusedTag"));
        assertEquals(shift, data.getBoolean("shiftKey"));
        assertEquals(from.getInt("tag"), decor.findFocus().getId());
        assertEquals("key does not move focus before its JS command", 0, transitions[0].length());
        JSONArray commands = step.getJSONArray("commands");
        assertEquals(fromTag == toTag ? 0 : 1, commands.length());
        int target = to.getInt("tag");
        if (commands.length() == 1) {
          JSONObject command = commands.getJSONObject(0);
          assertEquals(target, command.getJSONArray("args").getInt(0));
          manager.receiveCommand(root.findViewById(command.getInt("scope")), command.getString("name"), JavaOnlyArray.of(target));
        }
        View expected = root.findViewById(target);
        assertSame("command focus destination", expected, decor.findFocus());
        assertSame("focused Window view identity", expected, activity.getWindow().getCurrentFocus());
        applyExclusions(group, manager, radios, step.getJSONArray("excluded"));
        KeyEvent up = KeyEvent.changeAction(key, KeyEvent.ACTION_UP);
        if (generic) {
          stock.setFocusedView(decor.findFocus().getId());
          stock.handleKeyEvent(up, UIManagerHelper.getEventDispatcherForReactTag(context, target), 1);
        }
        dispatch(decor, up);
        assertSame(expected, decor.findFocus());
        assertEquals(generic ? 2 : 1, events.size());
        var result = new JSONObject().put("eventTag", event.getViewTag())
            .put("payload", new JSONObject(data.toHashMap())).put("focusedAfter", decor.findFocus().getId());
        if (generic) {
          assertEquals("topKeyUp", events.get(1).getEventName());
          assertEquals(target, events.get(1).getViewTag());
          result.put("up", new JSONObject(events.get(1).internal_getEventData$ReactAndroid().toHashMap()));
        }
        if (selection) result.put("focus", transitions[0]);
        if (step.has("checked")) {
          JSONArray projected = step.getJSONArray("checked");
          for (int j = 0; j < radios.length(); j++) {
            var row = radios.getJSONObject(j);
            ReactViewGroup radio = group.findViewById(row.getInt("tag"));
            views.updateProperties(radio, new ReactStylesDiffMap(JavaOnlyMap.of("accessibilityState",
                JavaOnlyMap.of("checked", projected.getBoolean(j), "disabled", row.optBoolean("disabled")))));
          }
          result.put("checked", readSelection(group, radios));
        }
        if (tree.has("removal")) {
          result.put("forwardCandidates", sequentialRadios(group, View.FOCUS_FORWARD))
              .put("backwardCandidates", sequentialRadios(group, View.FOCUS_BACKWARD));
        }
        returned.put(result);
      }
      JSONObject removal = null;
      if (tree.has("removal")) {
        removal = removeHighlighted(activity, group, manager, radios, tree, before,
            root.findViewById(tree.getJSONObject("after").getInt("tag")));
      } else if (tree.has("after")) {
        var extra = views.createViewInstance(context);
        views.setFocusable(extra, true);
        group.addView(extra);
        extra.layout(0, 0, 20, 20);
        for (int direction : new int[] { View.FOCUS_FORWARD, View.FOCUS_BACKWARD, View.FOCUS_DOWN }) {
          ArrayList<View> candidates = new ArrayList<>();
          candidates.add(before);
          group.addFocusables(candidates, direction, View.FOCUSABLES_ALL);
          assertTrue(candidates.contains(before));
          assertTrue(candidates.contains(extra));
          for (int i = 0; i < radios.length(); i++) {
            View radio = group.findViewById(radios.getJSONObject(i).getInt("tag"));
            assertTrue(radio.isClickable());
            assertTrue(radio.isFocusable());
            assertEquals(direction == View.FOCUS_DOWN || radio == decor.findFocus(), candidates.contains(radio));
          }
        }
      }
      var receipt = new JSONObject().put("entry", selection ? entry : entryTarget.getId())
          .put("initialChecked", initialChecked).put("steps", returned);
      if (removal != null) receipt.put("removal", removal);
      Files.writeString(directory.resolve(route + "-events.json"), receipt.toString());
    }
  }
}
