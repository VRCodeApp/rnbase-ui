package com.rnbaseui.keyboard;

import static com.rnbaseui.keyboard.AndroidMenuTabBridgeTest.EventBridge.events;
import static org.junit.Assert.*;

import android.app.Activity;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.view.ReactViewGroup;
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
public class ComboboxSpaceTest {
  private ActivityController<Activity> controller;
  private RnbaseHardwareKeyScopeManager manager;
  private ReactViewGroup root;
  private ReactViewGroup registration;
  private ReactEditText input;

  @Before public void mount() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    manager = new RnbaseHardwareKeyScopeManager();
    events.clear();
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
    BridgeReactContext react = new BridgeReactContext(activity) {
      @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }
    };
    ThemedReactContext context = new ThemedReactContext(react, activity, "Combobox", 1);
    root = manager.createViewInstance(context);
    input = new ReactEditText(context);
    input.setId(View.generateViewId());
    root.addView(input, 240, 80);
    registration = manager.createViewInstance(context);
    registration.setId(View.generateViewId());
    root.addView(registration, 0, 0);
    activity.setContentView(root);
    root.layout(0, 0, 320, 640);
    input.layout(0, 0, 240, 80);
    controller.windowFocusChanged(true);
    input.requestFocusFromJS();
    assertSame(input, root.findFocus());
    assertTrue(input.hasWindowFocus());
    manager.setInputTag(registration, input.getId());
    manager.setKeyBindings(registration, JavaOnlyArray.of("EmptyEditor+Space"));
    manager.onAfterUpdateTransaction(registration);
  }

  @After public void unmount() {
    if (controller != null) controller.close();
  }

  private static KeyEvent space(int action, int repeat, int modifiers, int flags) {
    return new KeyEvent(100, 100 + repeat, action, KeyEvent.KEYCODE_SPACE, repeat, modifiers,
        1, 0, flags, InputDevice.SOURCE_KEYBOARD);
  }

  @Test public void emitsOneSpaceForTheEmptyFocusedEditorAndConsumesItsRelease() {
    assertTrue(root.dispatchKeyEventPreIme(space(KeyEvent.ACTION_DOWN, 0, 0, 0)));
    manager.setKeyBindings(registration, JavaOnlyArray.of("ArrowUp", "ArrowDown"));
    assertTrue(root.dispatchKeyEventPreIme(space(KeyEvent.ACTION_DOWN, 1, 0, 0)));
    assertTrue(root.dispatchKeyEventPreIme(space(KeyEvent.ACTION_UP, 0, 0, 0)));
    assertEquals(1, events.size());
    assertEquals("topHardwareKey", events.get(0).getEventName());
    WritableMap payload = events.get(0).internal_getEventData$ReactAndroid();
    assertEquals(input.getId(), payload.getInt("focusedTag"));
    assertEquals(" ", payload.getString("key"));
    assertFalse(payload.getBoolean("repeat"));
    assertEquals("", input.getText().toString());
    assertSame(input, root.findFocus());
    assertFalse(root.dispatchKeyEventPreIme(space(KeyEvent.ACTION_DOWN, 0, 0, 0)));
  }

  @Test public void preservesEditsWhenTheRegistrationIsStaleOrTheImeOwnsText() {
    input.setText("New");
    input.setSelection(input.length());
    assertFalse(root.dispatchKeyEventPreIme(space(KeyEvent.ACTION_DOWN, 0, 0, 0)));
    root.dispatchKeyEvent(space(KeyEvent.ACTION_DOWN, 0, 0, 0));
    root.dispatchKeyEvent(space(KeyEvent.ACTION_UP, 0, 0, 0));
    assertEquals("New ", input.getText().toString());
    input.setText("");
    InputConnection connection = input.onCreateInputConnection(new EditorInfo());
    assertNotNull(connection);
    assertTrue(connection.setComposingText("a", 1));
    assertFalse(root.dispatchKeyEventPreIme(space(KeyEvent.ACTION_DOWN, 0, 0, 0)));
    assertEquals("a", input.getText().toString());
    assertTrue(events.isEmpty());
  }

  @Test public void delegatesModifiedSoftAndUnmatchedSpaceEvents() {
    assertFalse(root.dispatchKeyEventPreIme(space(KeyEvent.ACTION_DOWN, 0, KeyEvent.META_CTRL_ON, 0)));
    assertFalse(root.dispatchKeyEventPreIme(space(KeyEvent.ACTION_DOWN, 0, 0, KeyEvent.FLAG_SOFT_KEYBOARD)));
    assertFalse(root.dispatchKeyEventPreIme(space(KeyEvent.ACTION_DOWN, 1, 0, 0)));
    assertFalse(root.dispatchKeyEventPreIme(space(KeyEvent.ACTION_UP, 0, 0, 0)));
    assertTrue(events.isEmpty());
  }
}
