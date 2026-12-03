package com.rnbaseui.keyboard;

import static com.rnbaseui.keyboard.AndroidMenuTabBridgeTest.EventBridge.events;
import static org.junit.Assert.*;

import android.app.Activity;
import android.text.InputFilter;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.textinput.ReactTextInputManager;
import com.facebook.react.views.textinput.ReactTextInputTextWatcher;
import com.facebook.react.views.view.ReactViewGroup;
import java.nio.file.Files;
import java.nio.file.Paths;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    FilterTriggerKeyTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class FilterTriggerKeyTest {
  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class EventBridge extends AndroidMenuTabBridgeTest.EventBridge {
    @Implementation protected static EventDispatcher getEventDispatcher(ReactContext context) {
      return getEventDispatcherForReactTag(context, 0);
    }
  }
  private ActivityController<Activity> controller;
  private RnbaseHardwareKeyScopeManager manager;
  private ReactViewGroup root, trigger, registration, outside;
  private ReactEditText editor;
  private JSONObject exchange;

  @Before public void resetFlags() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
  }

  private void mount() throws Exception {
    manager = new RnbaseHardwareKeyScopeManager();
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
    BridgeReactContext react = new BridgeReactContext(activity) {
      @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
    };
    ThemedReactContext context = new ThemedReactContext(react, activity, "Filter", 1);
    root = manager.createViewInstance(context);
    trigger = new ReactViewGroup(context);
    outside = new ReactViewGroup(context);
    editor = new ReactTextInputManager().createViewInstance(context);
    editor.setText("");
    registration = manager.createViewInstance(context);
    View[] views = {trigger, editor, outside, registration};
    for (View view : views) {
      view.setId(View.generateViewId());
      root.addView(view, 200, 48);
    }
    trigger.setFocusableInTouchMode(true);
    outside.setFocusableInTouchMode(true);
    activity.setContentView(root);
    root.layout(0, 0, 320, 640);
    for (int i = 0; i < views.length; i++) views[i].layout(0, 48 * i, 200, 48 * (i + 1));
    controller.windowFocusChanged(true);
    assertTrue(trigger.requestFocus());
    manager.setInputTag(registration, trigger.getId());
    manager.setMenuTrigger(registration, true);
    if (manager.getNativeProps().containsKey("filterTrigger")) {
      manager.getClass().getMethod("setFilterTrigger", ReactViewGroup.class, boolean.class)
          .invoke(manager, registration, true);
    }
    manager.onAfterUpdateTransaction(registration);
    events.clear();
    exchange = new JSONObject(new String(Files.readAllBytes(Paths.get("filter-trigger-keys.json")),
        java.nio.charset.StandardCharsets.UTF_8));
  }

  @After public void unmount() { if (controller != null) controller.close(); }

  private KeyEvent down(int code, int modifiers) {
    return new KeyEvent(100, 100, KeyEvent.ACTION_DOWN, code, 0, modifiers, -1, 0, 0, InputDevice.SOURCE_KEYBOARD);
  }

  private void commit(int source, String key) throws Exception {
    manager.receiveCommand(registration, exchange.getString("command"), JavaOnlyArray.of(source, editor.getId(), key));
  }

  @Test public void refocusedTriggerDeliversOneLetterAndPreservesTheStockEditStream() throws Exception {
    mount();
    KeyEvent key = down(KeyEvent.KEYCODE_B, 0);
    assertFalse(root.dispatchKeyEventPreIme(key));
    assertTrue(events.isEmpty());
    assertTrue(root.dispatchKeyEvent(key));
    assertEquals(1, events.size());
    WritableMap payload = events.get(0).internal_getEventData$ReactAndroid();
    assertEquals("topHardwareKey", events.get(0).getEventName());
    assertEquals(trigger.getId(), payload.getInt("focusedTag"));
    assertEquals(exchange.getString("triggerKey"), payload.getString("key"));
    assertSame(trigger, root.findFocus());
    assertEquals(exchange.getString("initialText"), editor.getText().toString());
    editor.addTextChangedListener(new ReactTextInputTextWatcher((ThemedReactContext) editor.getContext(), editor));
    commit(payload.getInt("focusedTag"), payload.getString("key"));
    root.dispatchKeyEvent(KeyEvent.changeAction(key, KeyEvent.ACTION_UP));
    assertSame(editor, root.findFocus());
    assertEquals(1, editor.getSelectionStart());
    assertEquals("b", editor.getText().toString());
    assertStockChanges(1);
  }

  private void assertStockChanges(int offset) throws Exception {
    JSONArray expected = exchange.getJSONArray("changes");
    assertEquals(offset + expected.length(), events.size());
    for (int i = 0; i < expected.length(); i++) {
      JSONObject row = expected.getJSONObject(i);
      assertEquals("topChange", events.get(offset + i).getEventName());
      WritableMap data = events.get(offset + i).internal_getEventData$ReactAndroid();
      assertEquals(editor.getId(), data.getInt("target"));
      assertEquals(row.getString("text"), data.getString("text"));
      assertEquals(row.getInt("eventCount"), data.getInt("eventCount"));
      for (String endpoint : new String[]{"start", "end"}) {
        assertEquals(row.getJSONObject("selection").getInt(endpoint), data.getMap("selection").getInt(endpoint));
      }
    }
  }

  @Test public void preservesSelectionReplacementAndNativeLengthLimit() throws Exception {
    mount();
    editor.setText("abc");
    editor.setSelection(1, 2);
    commit(trigger.getId(), "X");
    assertEquals("aXc", editor.getText().toString());
    assertEquals(2, editor.getSelectionStart());
    editor.setFilters(new InputFilter[]{new InputFilter.LengthFilter(3)});
    commit(trigger.getId(), "Z");
    assertEquals("aXc", editor.getText().toString());
  }

  @Test public void ordinaryEditorTypingProducesTheSameChanges() throws Exception {
    mount();
    editor.requestFocusFromJS();
    editor.addTextChangedListener(new ReactTextInputTextWatcher((ThemedReactContext) editor.getContext(), editor));
    KeyEvent key = down(KeyEvent.KEYCODE_B, 0);
    root.dispatchKeyEvent(key);
    root.dispatchKeyEvent(KeyEvent.changeAction(key, KeyEvent.ACTION_UP));
    assertEquals("b", editor.getText().toString());
    assertStockChanges(0);
  }

  @Test public void ignoresStaleFocusWrongTriggerAndComposingText() throws Exception {
    mount();
    commit(outside.getId(), "b");
    assertEquals("", editor.getText().toString());
    assertTrue(outside.requestFocus());
    commit(trigger.getId(), "b");
    assertSame(outside, root.findFocus());
    assertEquals("", editor.getText().toString());
    editor.requestFocusFromJS();
    assertTrue(editor.onCreateInputConnection(new EditorInfo()).setComposingText("a", 1));
    commit(trigger.getId(), "b");
    assertEquals("a", editor.getText().toString());
  }

  @Test public void verticalArrowsReachTheTriggerAndShortcutsAreDelegated() throws Exception {
    mount();
    for (int code : new int[]{KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_DPAD_UP}) {
      KeyEvent key = down(code, 0);
      assertTrue(root.dispatchKeyEvent(key));
      root.dispatchKeyEvent(KeyEvent.changeAction(key, KeyEvent.ACTION_UP));
    }
    assertEquals(2, events.size());
    assertEquals("ArrowDown", events.get(0).internal_getEventData$ReactAndroid().getString("key"));
    assertEquals("ArrowUp", events.get(1).internal_getEventData$ReactAndroid().getString("key"));
    root.dispatchKeyEvent(down(KeyEvent.KEYCODE_B, KeyEvent.META_CTRL_ON));
    assertEquals(2, events.size());
    assertEquals("", editor.getText().toString());
  }

  @Test public void genericReactNativeKeysKeepTheirSingleDeliveryRoute() throws Exception {
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return true; }
    });
    mount();
    KeyEvent key = down(KeyEvent.KEYCODE_B, 0);
    assertFalse(root.dispatchKeyEventPreIme(key));
    // ReactRootView first delivers its generic keydown. The child consumes the default action.
    assertTrue(root.dispatchKeyEvent(key));
    assertTrue(events.isEmpty());
    commit(trigger.getId(), "b");
    assertSame(editor, root.findFocus());
    assertEquals("b", editor.getText().toString());
  }
}
