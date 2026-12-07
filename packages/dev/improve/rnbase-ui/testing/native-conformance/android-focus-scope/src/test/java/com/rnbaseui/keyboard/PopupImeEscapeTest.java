package com.rnbaseui.keyboard;

import static com.rnbaseui.keyboard.AndroidMenuTabBridgeTest.EventBridge.events;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.KeyEvent;
import android.view.View;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.JSKeyDispatcher;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.view.ReactViewGroup;
import java.nio.file.Files;
import java.nio.file.Path;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    AndroidMenuTabBridgeTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class PopupImeEscapeTest {
  private ActivityController<Activity> controller;
  private RnbaseHardwareKeyScopeManager manager;
  private ThemedReactContext context;
  private ReactViewGroup popup;
  private ReactViewGroup registration;
  private ReactEditText input;
  private InputConnection connection;

  @Before
  public void mount() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    manager = new RnbaseHardwareKeyScopeManager();
    events.clear();
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
    BridgeReactContext react = new BridgeReactContext(activity) {
      @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
    };
    context = new ThemedReactContext(react, activity, "PopupIME", 1);
    popup = manager.createViewInstance(context);
    popup.setId(View.generateViewId());
    manager.setKeyBindings(popup, JavaOnlyArray.of("Escape"));
    input = new ReactEditText(context);
    input.setId(301);
    popup.addView(input, 240, 80);
    registration = manager.createViewInstance(context);
    registration.setId(View.generateViewId());
    popup.addView(registration, 0, 0);
    activity.setContentView(popup);
    popup.layout(0, 0, 320, 640);
    input.layout(0, 0, 240, 80);
    controller.windowFocusChanged(true);
    input.requestFocusFromJS();
    assertSame(input, popup.findFocus());
    assertTrue(input.hasWindowFocus());
    connection = input.onCreateInputConnection(new EditorInfo());
    assertNotNull(connection);
  }

  @After
  public void unmount() {
    if (controller != null) controller.close();
  }

  @Test public void fieldValidityPreservesEditingDelegatesAndClearsOnRetarget() {
    View.AccessibilityDelegate original = input.getAccessibilityDelegate();
    manager.setInputTag(registration, input.getId());
    manager.setTextInputMode(registration, "editable");
    manager.setEditorContentInvalid(registration, true);
    manager.onAfterUpdateTransaction(registration);
    assertTrue(input.createAccessibilityNodeInfo().isContentInvalid());
    assertTrue(input.createAccessibilityNodeInfo().isEditable());

    manager.setTextInputMode(registration, "readonly");
    manager.setReadOnlyText(registration, input.getText().toString());
    manager.onAfterUpdateTransaction(registration);
    assertTrue(input.createAccessibilityNodeInfo().isContentInvalid());
    assertFalse(input.createAccessibilityNodeInfo().isEditable());
    manager.setTextInputMode(registration, "editable");
    manager.setReadOnlyText(registration, null);
    manager.onAfterUpdateTransaction(registration);
    assertTrue(input.createAccessibilityNodeInfo().isContentInvalid());
    assertTrue(input.createAccessibilityNodeInfo().isEditable());

    manager.setInputTag(registration, View.NO_ID);
    manager.onAfterUpdateTransaction(registration);
    assertSame(original, input.getAccessibilityDelegate());
    assertFalse(input.createAccessibilityNodeInfo().isContentInvalid());
  }

  @Test public void clearingFieldValidityPreservesAReplacedApplicationDelegate() {
    var first = new View.AccessibilityDelegate() {
      @Override public void onInitializeAccessibilityNodeInfo(View host, AccessibilityNodeInfo info) {
        super.onInitializeAccessibilityNodeInfo(host, info);
        info.setContentDescription("caller label");
      }
    };
    input.setAccessibilityDelegate(first);
    registerInput();
    manager.setEditorContentInvalid(registration, true);
    manager.onAfterUpdateTransaction(registration);
    var invalid = input.createAccessibilityNodeInfo();
    assertEquals("caller label", invalid.getContentDescription());
    assertTrue(invalid.isContentInvalid());
    assertTrue(input.hasFocus());
    var replacement = new View.AccessibilityDelegate();
    input.setAccessibilityDelegate(replacement);
    manager.setEditorContentInvalid(registration, false);
    manager.onAfterUpdateTransaction(registration);
    assertSame(replacement, input.getAccessibilityDelegate());
    assertFalse(input.createAccessibilityNodeInfo().isContentInvalid());
  }

  private void registerInput() {
    manager.setInputTag(registration, input.getId());
    manager.setKeyBindings(registration, JavaOnlyArray.of("Escape"));
    manager.onAfterUpdateTransaction(registration);
  }

  private void compose() {
    assertTrue(connection.setComposingText("a", 1));
    assertEquals(0, BaseInputConnection.getComposingSpanStart(input.getText()));
    assertEquals(1, BaseInputConnection.getComposingSpanEnd(input.getText()));
  }

  private void dropMark() {
    BaseInputConnection.removeComposingSpans(input.getText());
    assertEquals(-1, BaseInputConnection.getComposingSpanStart(input.getText()));
    assertEquals("a", input.getText().toString());
  }

  private KeyEvent escape(long time, int action, int repeat) {
    return new KeyEvent(time, time + repeat, action, KeyEvent.KEYCODE_ESCAPE, repeat);
  }

  private void ordinaryEscape(ReactViewGroup owner) {
    assertSame("editor before fresh Escape", input, popup.findFocus());
    assertTrue("editor window focus before fresh Escape", input.hasWindowFocus());
    assertTrue("fresh Escape down delegated", popup.dispatchKeyEventPreIme(escape(200, KeyEvent.ACTION_DOWN, 0)));
    assertTrue("before release: " + events.stream().map(e -> e.getEventName()).toList(), events.isEmpty());
    assertTrue(popup.dispatchKeyEventPreIme(escape(200, KeyEvent.ACTION_UP, 0)));
    assertEquals(1, events.size());
    assertEquals("topHardwareKey", events.get(0).getEventName());
    assertEquals(owner.getId(), events.get(0).getViewTag());
    assertEquals("Escape", events.get(0).internal_getEventData$ReactAndroid().getString("key"));
    assertEquals(input.getId(), events.get(0).internal_getEventData$ReactAndroid().getInt("focusedTag"));
    assertSame(input, popup.findFocus());
  }

  @Test
  public void ancestorPopupDelegatesBothPhasesWhileTheEditorIsComposing() {
    compose();
    KeyEvent down = escape(100, KeyEvent.ACTION_DOWN, 0);
    KeyEvent up = escape(100, KeyEvent.ACTION_UP, 0);
    boolean consumedDown = popup.dispatchKeyEventPreIme(down);
    if (!consumedDown) assertTrue(popup.dispatchKeyEvent(down));
    boolean consumedUp = popup.dispatchKeyEventPreIme(up);
    if (!consumedUp) assertTrue(popup.dispatchKeyEvent(up));
    assertTrue("A marked Escape reached the popup bridge", events.isEmpty());
    assertFalse(consumedDown);
    assertFalse(consumedUp);
    assertEquals(1, BaseInputConnection.getComposingSpanEnd(input.getText()));
    dropMark();
    ordinaryEscape(popup);
  }

  @Test
  public void registeredEditorAndAncestorLeaveTheImePressAloneAfterTheMarkDrops() {
    registerInput();
    compose();
    assertFalse(popup.dispatchKeyEventPreIme(escape(100, KeyEvent.ACTION_DOWN, 0)));
    dropMark();
    // Android may deliver this same down again after the IME has changed the editor.
    assertTrue(popup.dispatchKeyEvent(escape(100, KeyEvent.ACTION_DOWN, 0)));
    assertFalse(popup.dispatchKeyEventPreIme(escape(100, KeyEvent.ACTION_DOWN, 1)));
    assertFalse(popup.dispatchKeyEventPreIme(escape(100, KeyEvent.ACTION_UP, 0)));
    ordinaryEscape(registration);
  }

  @Test
  public void markStartingBeforeReleaseCancelsThePendingDismissal() {
    registerInput();
    assertTrue(popup.dispatchKeyEventPreIme(escape(100, KeyEvent.ACTION_DOWN, 0)));
    compose();
    assertFalse(popup.dispatchKeyEventPreIme(escape(100, KeyEvent.ACTION_UP, 0)));
    dropMark();
    ordinaryEscape(registration);
  }

  @Test
  public void unboundPopupLeavesTheStockEditorEscapeActionAlone() {
    manager.setKeyBindings(popup, JavaOnlyArray.of());
    compose();
    KeyEvent down = escape(100, KeyEvent.ACTION_DOWN, 0);
    assertFalse(popup.dispatchKeyEventPreIme(down));
    popup.dispatchKeyEvent(down);
    assertFalse(input.isFocused());
    assertTrue(events.isEmpty());
  }

  @Test
  public void firstEscapeAfterADroppedMarkUsesTheCurrentEditorRegistration() throws Exception {
    registerInput();
    compose();
    dropMark();
    ordinaryEscape(registration);
    checkCapturedKey();
  }

  @Test
  public void firstEscapeAfterADroppedMarkUsesTheAncestorPopup() throws Exception {
    compose();
    dropMark();
    assertTrue(events.isEmpty());
    ordinaryEscape(popup);
    checkCapturedKey();
  }

  @Test
  public void stockGenericKeysDoNotSerializeTheBrowserProcessKey() throws Exception {
    var dispatcher = new JSKeyDispatcher();
    dispatcher.setFocusedView(input.getId());
    assertEquals(229, KeyEvent.KEYCODE_LAST_CHANNEL);
    compose();
    JSONObject composing = captureStockDown(dispatcher, KeyEvent.KEYCODE_ESCAPE);
    assertTrue(connection.finishComposingText());
    assertEquals(-1, BaseInputConnection.getComposingSpanStart(input.getText()));
    assertEquals("a", input.getText().toString());
    JSONObject ordinary = captureStockDown(dispatcher, KeyEvent.KEYCODE_ESCAPE);
    JSONObject lastChannel = captureStockDown(dispatcher, KeyEvent.KEYCODE_LAST_CHANNEL);

    assertEquals("Escape", composing.getString("key"));
    assertSameKeys(ordinary, composing);
    assertEquals("Unidentified", lastChannel.getString("key"));
    assertEquals("Unidentified", lastChannel.getString("code"));
    var capture = new JSONObject()
        .put("escapeWhileMarked", composing)
        .put("escapeAfterFinish", ordinary)
        .put("lastChannel", lastChannel);
    String output = System.getenv("RNBASE_POPUP_STOCK_KEYS_CAPTURE");
    if (output != null) {
      Files.writeString(Path.of(output), capture.toString(2) + "\n");
    } else {
      var recorded = new JSONObject(Files.readString(Path.of("popup-stock-ime-keys.json")));
      for (var names = capture.keys(); names.hasNext();) {
        String name = names.next();
        assertSameKeys(recorded.getJSONObject(name), capture.getJSONObject(name));
      }
    }
  }

  private JSONObject captureStockDown(JSKeyDispatcher dispatcher, int keyCode) throws Exception {
    assertSame(input, popup.findFocus());
    events.clear();
    dispatcher.handleKeyEvent(new KeyEvent(100, 100, KeyEvent.ACTION_DOWN, keyCode, 0),
        UIManagerHelper.getEventDispatcherForReactTag(context, input.getId()), 1);
    assertEquals(1, events.size());
    var event = events.get(0);
    assertEquals("topKeyDown", event.getEventName());
    assertEquals(input.getId(), event.getViewTag());
    var key = new JSONObject(event.internal_getEventData$ReactAndroid().toHashMap());
    assertFalse(key.has("keyCode"));
    assertFalse(key.has("which"));
    assertFalse(key.has("isComposing"));
    // Dispatch time is assigned by RN, independently of the Android KeyEvent time.
    assertTrue(key.remove("timestamp") instanceof Number);
    return key;
  }

  private void checkCapturedKey() throws Exception {
    JSONObject key = new JSONObject(events.get(0).internal_getEventData$ReactAndroid().toHashMap());
    String capture = System.getenv("RNBASE_POPUP_IME_CAPTURE");
    if (capture != null) {
      Files.writeString(Path.of(capture), key.toString(2) + "\n");
    } else {
      JSONObject replay = new JSONObject(Files.readString(Path.of("popup-dropped-mark-key.json")));
      assertSameKeys(replay, key);
    }
  }

  private static void assertSameKeys(JSONObject expected, JSONObject received) throws Exception {
    assertEquals(expected.length(), received.length());
    for (var names = expected.keys(); names.hasNext();) {
      String name = names.next();
      if (expected.get(name) instanceof Number) {
        assertEquals(name, expected.getDouble(name), received.getDouble(name), 0);
      } else {
        assertEquals(name, expected.get(name), received.get(name));
      }
    }
  }
}
