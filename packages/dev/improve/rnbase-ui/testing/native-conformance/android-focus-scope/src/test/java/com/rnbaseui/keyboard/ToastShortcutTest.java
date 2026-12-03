package com.rnbaseui.keyboard;

import static com.rnbaseui.keyboard.AndroidMenuTabBridgeTest.EventBridge.events;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.ThemedReactContext;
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

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    AndroidMenuTabBridgeTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class ToastShortcutTest {
  private ActivityController<Activity> controller;
  private ThemedReactContext react;
  private RnbaseHardwareKeyScopeManager manager;
  private RnbaseHardwareKeyScope scope;
  private ReactViewGroup originParent, origin, viewport, toast, other;
  private long time = 100;

  @Before
  public void mount() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    react = new ThemedReactContext(new BridgeReactContext(activity), activity, "ToastTest", 1);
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
