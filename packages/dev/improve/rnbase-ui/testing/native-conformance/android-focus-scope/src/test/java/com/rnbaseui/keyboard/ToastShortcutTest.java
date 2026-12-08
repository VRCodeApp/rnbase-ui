package com.rnbaseui.keyboard;

import static com.rnbaseui.keyboard.AndroidMenuTabBridgeTest.EventBridge.events;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.view.ReactViewGroup;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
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
import org.robolectric.annotation.RealObject;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;
import org.robolectric.shadows.ShadowViewRootImpl;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    AndroidMenuTabBridgeTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class ToastShortcutTest {
  public static class KeyboardActivity extends Activity {
    private final List<Integer> delegatedF6 = new ArrayList<>();

    @Override public boolean onKeyDown(int code, KeyEvent event) {
      if (code == KeyEvent.KEYCODE_F6) delegatedF6.add(KeyEvent.ACTION_DOWN);
      return super.onKeyDown(code, event);
    }

    @Override public boolean onKeyUp(int code, KeyEvent event) {
      if (code == KeyEvent.KEYCODE_F6) delegatedF6.add(KeyEvent.ACTION_UP);
      return super.onKeyUp(code, event);
    }
  }

  private ActivityController<KeyboardActivity> controller;
  private ThemedReactContext react;
  private RnbaseHardwareKeyScopeManager manager;
  private RnbaseHardwareKeyScope scope;
  private ReactViewGroup originParent, origin, viewport, toast, other;
  private long time = 100;

  @Before
  public void mount() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    controller = Robolectric.buildActivity(KeyboardActivity.class).setup().visible();
    Activity activity = controller.get();
    DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
    BridgeReactContext context = new BridgeReactContext(activity) {
      @Override public <T extends NativeModule> T getNativeModule(Class<T> module) {
        return null;
      }
    };
    react = new ThemedReactContext(context, activity, "ToastTest", 1);
    manager = new RnbaseHardwareKeyScopeManager();
    scope = (RnbaseHardwareKeyScope) manager.createViewInstance(react);
    scope.setId(View.generateViewId());
    scope.setFocusable(false);
    originParent = child(scope);
    origin = child(originParent);
    viewport = child(scope);
    toast = child(viewport);
    other = child(scope);
    LinearLayout root = new LinearLayout(activity);
    root.addView(scope, 360, 640);
    activity.setContentView(root);
    root.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    root.layout(0, 0, 360, 640);
    originParent.layout(0, 0, 200, 60);
    origin.layout(0, 0, 200, 60);
    viewport.layout(0, 80, 200, 150);
    toast.layout(0, 0, 180, 50);
    other.layout(0, 180, 200, 240);
    controller.windowFocusChanged(true);
    manager.setToastViewports(scope, JavaOnlyArray.of(
        JavaOnlyMap.of("tag", viewport.getId(), "active", true, "firstTag", toast.getId()),
        JavaOnlyMap.of("tag", other.getId(), "active", true, "firstTag", 0)));
    focus(origin);
  }

  private ReactViewGroup child(ViewGroup parent) {
    ReactViewGroup view = new ReactViewGroup(react);
    view.setId(View.generateViewId());
    view.setFocusableInTouchMode(true);
    parent.addView(view);
    return view;
  }

  @After public void unmount() {
    if (controller != null) controller.close();
    events.clear();
  }

  private void focus(View view) {
    assertTrue(view.requestFocusFromTouch());
    assertSame(view, scope.findFocus());
  }

  private boolean dispatch(int code, int action, int modifiers) {
    return scope.dispatchKeyEvent(new KeyEvent(time, time, action, code, 0, modifiers));
  }

  private void shortcut(String key, boolean backward, View expectedTarget) {
    int code = key.equals("F6") ? KeyEvent.KEYCODE_F6 : KeyEvent.KEYCODE_TAB;
    int modifiers = backward ? KeyEvent.META_SHIFT_ON : 0;
    View start = scope.findFocus();
    events.clear();
    time++;
    assertTrue(dispatch(code, KeyEvent.ACTION_DOWN, modifiers));
    assertTrue(events.isEmpty());
    assertTrue(dispatch(code, KeyEvent.ACTION_UP, 0));
    assertEquals(1, events.size());
    assertEquals("topKeyDown", events.get(0).getEventName());
    WritableMap payload = events.get(0).internal_getEventData$ReactAndroid();
    assertEquals(start.getId(), payload.getInt("target"));
    assertTrue(payload.getBoolean("rnbaseToastKey"));
    assertEquals(key, payload.getString("key"));
    assertEquals(backward, payload.getBoolean("shiftKey"));
    manager.receiveCommand(scope, "applyToastShortcut",
        JavaOnlyArray.of(start.getId(), key, backward));
    assertSame(expectedTarget, scope.findFocus());
  }

  private void expectDelegated(int code, int modifiers, View focused) {
    List<Integer> received = new ArrayList<>();
    focused.setOnKeyListener((view, key, event) -> {
      received.add(event.getAction());
      return true;
    });
    events.clear();
    time++;
    assertTrue(dispatch(code, KeyEvent.ACTION_DOWN, modifiers));
    assertTrue(dispatch(code, KeyEvent.ACTION_UP, modifiers));
    assertEquals(Arrays.asList(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP), received);
    assertTrue(events.isEmpty());
    assertSame(focused, scope.findFocus());
    focused.setOnKeyListener(null);
  }

  private View decor() {
    return controller.get().getWindow().getDecorView();
  }

  private Object viewRoot() {
    return ReflectionHelpers.callInstanceMethod(decor(), "getViewRootImpl");
  }

  private void dispatchWindow(int code, int action, int modifiers) {
    KeyEvent event = new KeyEvent(time, time, action, code, 0, modifiers, -1, 0, 0,
        InputDevice.SOURCE_KEYBOARD);
    ReflectionHelpers.callInstanceMethod(viewRoot(), "dispatchInputEvent",
        ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }

  private void startWithNoFocusedControl(boolean keepSecondProvider) {
    if (keepSecondProvider) other.setFocusableInTouchMode(false);
    else scope.removeView(other);
    viewport.setFocusable(false);
    toast.setFocusableInTouchMode(false);
    ReflectionHelpers.callInstanceMethod(viewRoot(), "ensureTouchModeLocally",
        ClassParameter.from(boolean.class, true));
    scope.removeView(originParent);
    assertTrue(decor().hasWindowFocus());
    assertNull(decor().findFocus());
    assertNull(controller.get().getCurrentFocus());
    events.clear();
  }

  private void windowShortcut(int code, View expectedSource, String key) {
    events.clear();
    controller.get().delegatedF6.clear();
    time++;
    dispatchWindow(code, KeyEvent.ACTION_DOWN, 0);
    assertTrue(events.isEmpty());
    dispatchWindow(code, KeyEvent.ACTION_UP, 0);
    assertEquals("Delivered " + key + " shortcut, Activity F6 phases "
        + controller.get().delegatedF6, 1, events.size());
    assertTrue(controller.get().delegatedF6.isEmpty());
    assertEquals("topKeyDown", events.get(0).getEventName());
    WritableMap payload = events.get(0).internal_getEventData$ReactAndroid();
    assertEquals(expectedSource.getId(), payload.getInt("target"));
    assertTrue(payload.getBoolean("rnbaseToastKey"));
    assertEquals(key, payload.getString("key"));
  }

  private void apply(View source, String key) {
    manager.receiveCommand(scope, "applyToastShortcut",
        JavaOnlyArray.of(source.getId(), key, false));
  }

  private void expectScopeFocus(View previous, View next, View focused) {
    var event = events.get(events.size() - 1);
    assertEquals(RnbaseToastKeyboard.FOCUS_EVENT, event.getEventName());
    WritableMap payload = event.internal_getEventData$ReactAndroid();
    assertEquals(previous == null ? 0 : previous.getId(), payload.getInt("previousViewport"));
    assertEquals(next == null ? 0 : next.getId(), payload.getInt("viewport"));
    assertEquals(focused == null ? 0 : focused.getId(), payload.getInt("focusedTag"));
  }

  @Test public void windowF6VisitsTheToastAndReturnsToNoFocusedControl() {
    for (int index = 0; index < 2; index++) {
      View action = child(toast);
      action.setFocusableInTouchMode(false);
      action.layout(index * 40, 0, (index + 1) * 40, 30);
    }
    startWithNoFocusedControl(false);
    windowShortcut(KeyEvent.KEYCODE_F6, scope, "F6");
    assertNull(decor().findFocus());
    apply(scope, "F6");
    assertSame(viewport, decor().findFocus());
    expectScopeFocus(null, viewport, viewport);

    windowShortcut(KeyEvent.KEYCODE_TAB, viewport, "Tab");
    apply(viewport, "Tab");
    assertSame(toast, decor().findFocus());
    assertFalse(decor().isInTouchMode());

    windowShortcut(KeyEvent.KEYCODE_F6, toast, "F6");
    apply(toast, "F6");
    assertNull(decor().findFocus());
    assertNull(controller.get().getCurrentFocus());
    assertTrue(decor().hasWindowFocus());
    expectScopeFocus(viewport, null, null);
  }

  /**
   * Robolectric changes the touch mode without Android's restore step. This runs the platform's
   * local mode change, which restores default focus when the Window leaves touch mode.
   */
  @Implements(className = "android.view.ViewRootImpl", isInAndroidSdk = false)
  public static class DeviceTouchModeExit extends ShadowViewRootImpl {
    @RealObject private Object real;

    @Implementation protected boolean ensureTouchMode(boolean inTouchMode) {
      return ReflectionHelpers.callInstanceMethod(real, "ensureTouchModeLocally",
          ClassParameter.from(boolean.class, inTouchMode));
    }
  }

  @Config(shadows = DeviceTouchModeExit.class)
  @Test public void noFocusEntryInTouchModeSkipsTheWindowsDefaultControl() {
    // A current app does not hand focus to a View as soon as it becomes focusable.
    ReflectionHelpers.setStaticField(viewRoot().getClass(), "sAlwaysAssignFocus", false);
    startWithNoFocusedControl(false);
    ReactViewGroup control = new ReactViewGroup(react);
    control.setId(View.generateViewId());
    control.setFocusable(true);
    scope.addView(control, 0);
    control.layout(0, 0, 200, 60);
    List<Boolean> controlFocus = new ArrayList<>();
    control.setOnFocusChangeListener((view, focused) -> controlFocus.add(focused));
    assertTrue(decor().isInTouchMode());
    assertNull(decor().findFocus());

    apply(scope, "F6");
    assertEquals(Arrays.asList(), controlFocus);
    assertFalse(decor().isInTouchMode());
    assertSame(viewport, decor().findFocus());
    expectScopeFocus(null, viewport, viewport);

    apply(viewport, "F6");
    assertNull(decor().findFocus());
  }

  @Test public void noFocusVisitWithTwoProvidersCanBeCanceledAndDoesNotLeakIntoManualFocus() {
    startWithNoFocusedControl(true);
    windowShortcut(KeyEvent.KEYCODE_F6, scope, "F6");
    // Withholding the command models the renderer's canceled entry.
    assertNull(decor().findFocus());
    windowShortcut(KeyEvent.KEYCODE_F6, scope, "F6");
    apply(viewport, "F6");
    assertNull(decor().findFocus());
    apply(scope, "F6");
    assertSame(viewport, decor().findFocus());
    windowShortcut(KeyEvent.KEYCODE_TAB, viewport, "Tab");
    apply(viewport, "Tab");
    assertSame(toast, decor().findFocus());

    windowShortcut(KeyEvent.KEYCODE_F6, toast, "F6");
    assertSame(toast, decor().findFocus());
    windowShortcut(KeyEvent.KEYCODE_F6, toast, "F6");
    apply(toast, "F6");
    assertNull(decor().findFocus());
    focus(toast);
    expectDelegated(KeyEvent.KEYCODE_F6, 0, toast);
  }

  @Test public void noFocusFallbackLeavesEmptyAndModifiedF6WithTheWindow() {
    startWithNoFocusedControl(false);
    manager.setToastViewports(scope, JavaOnlyArray.of(
        JavaOnlyMap.of("tag", viewport.getId(), "active", false, "firstTag", 0)));
    expectWindowDelegation(0);
    manager.setToastViewports(scope, JavaOnlyArray.of(
        JavaOnlyMap.of("tag", viewport.getId(), "active", true, "firstTag", toast.getId())));
    expectWindowDelegation(KeyEvent.META_CTRL_ON);

    controller.windowFocusChanged(false);
    assertNull(decor().findFocus());
    apply(scope, "F6");
    assertNull(decor().findFocus());
  }

  @Test public void aFocusedSiblingOutsideTheHostIsNotAnAbsentOrigin() {
    startWithNoFocusedControl(false);
    windowShortcut(KeyEvent.KEYCODE_F6, scope, "F6");
    View outside = child((ViewGroup) scope.getParent());
    outside.layout(0, 0, 200, 60);
    assertTrue(outside.requestFocus());
    assertSame(outside, decor().findFocus());
    assertNull(scope.findFocus());
    apply(scope, "F6");
    assertSame(outside, decor().findFocus());
    expectWindowDelegation(0);
    assertSame(outside, decor().findFocus());

    scope.setFocusableInTouchMode(true);
    focus(scope);
    apply(scope, "F6");
    assertSame(scope, decor().findFocus());
  }

  @Test public void windowF6StillReturnsToTheExactFocusedReactEditor() {
    ReactEditText editor = new ReactEditText(react);
    editor.setId(View.generateViewId());
    editor.setShowSoftInputOnFocus(false);
    originParent.addView(editor);
    editor.layout(0, 0, 200, 60);
    editor.requestFocusFromJS();
    assertSame(editor, decor().findFocus());
    windowShortcut(KeyEvent.KEYCODE_F6, editor, "F6");
    apply(editor, "F6");
    assertSame(viewport, decor().findFocus());
    windowShortcut(KeyEvent.KEYCODE_TAB, viewport, "Tab");
    apply(viewport, "Tab");
    assertSame(toast, decor().findFocus());
    windowShortcut(KeyEvent.KEYCODE_F6, toast, "F6");
    apply(toast, "F6");
    assertSame(editor, decor().findFocus());
  }

  private void expectWindowDelegation(int modifiers) {
    events.clear();
    controller.get().delegatedF6.clear();
    time++;
    dispatchWindow(KeyEvent.KEYCODE_F6, KeyEvent.ACTION_DOWN, modifiers);
    dispatchWindow(KeyEvent.KEYCODE_F6, KeyEvent.ACTION_UP, modifiers);
    assertTrue(events.isEmpty());
    assertEquals(Arrays.asList(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP),
        controller.get().delegatedF6);
  }

  @Test public void manuallyFocusedToastAndViewportDelegateF6EvenWithAnotherActiveProvider() {
    focus(toast);
    expectDelegated(KeyEvent.KEYCODE_F6, 0, toast);
    focus(viewport);
    expectDelegated(KeyEvent.KEYCODE_F6, 0, viewport);
  }

  @Test public void ordinaryFocusAfterAnEarlierVisitDelegatesF6AndShiftTab() {
    shortcut("F6", false, viewport);
    shortcut("Tab", true, origin);
    focus(toast);
    expectDelegated(KeyEvent.KEYCODE_F6, 0, toast);
    focus(viewport);
    expectDelegated(KeyEvent.KEYCODE_TAB, KeyEvent.META_SHIFT_ON, viewport);
  }

  @Test public void removingTheOriginLeavesBothKeyPhasesWithTheFocusedViewport() {
    shortcut("F6", false, viewport);
    originParent.removeView(origin);
    expectDelegated(KeyEvent.KEYCODE_F6, 0, viewport);
  }

  @Test public void disabledHiddenAndBlockedOriginsDoNotReserveF6() {
    shortcut("F6", false, viewport);
    origin.setEnabled(false);
    expectDelegated(KeyEvent.KEYCODE_F6, 0, viewport);
    origin.setEnabled(true);
    originParent.setVisibility(View.INVISIBLE);
    expectDelegated(KeyEvent.KEYCODE_F6, 0, viewport);
    originParent.setVisibility(View.VISIBLE);
    originParent.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
    expectDelegated(KeyEvent.KEYCODE_F6, 0, viewport);
    originParent.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
    shortcut("F6", false, origin);
  }

  @Test public void releaseRechecksOriginAndAValidVisitCanStillRestoreOnce() {
    shortcut("F6", false, viewport);
    events.clear();
    time++;
    assertTrue(dispatch(KeyEvent.KEYCODE_F6, KeyEvent.ACTION_DOWN, 0));
    origin.setEnabled(false);
    assertTrue(dispatch(KeyEvent.KEYCODE_F6, KeyEvent.ACTION_UP, 0));
    assertTrue(events.isEmpty());
    assertSame(viewport, scope.findFocus());
    origin.setEnabled(true);
    expectDelegated(KeyEvent.KEYCODE_F6, KeyEvent.META_CTRL_ON, viewport);
    shortcut("F6", false, origin);
  }
}
