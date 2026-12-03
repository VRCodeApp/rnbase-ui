package com.rnbaseui.keyboard;

import static com.rnbaseui.keyboard.AndroidMenuTabBridgeTest.EventBridge.events;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.FocusFinder;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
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
public class RetainedEscapeTabTest {
  private ActivityController<Activity> controller;
  private ThemedReactContext context;
  private RnbaseHardwareKeyScopeManager manager;
  private ReactViewGroup root;
  private ReactViewGroup popup;
  private ReactViewGroup before;
  private ReactViewGroup trigger;
  private ReactViewGroup after;
  private ReactViewGroup other;
  private ReactViewGroup inside;
  private ReactViewGroup laterInside;

  @Before
  public void setup() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    events.clear();
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    context = new ThemedReactContext(new BridgeReactContext(activity), activity, "RetainedEscape", 1);
    manager = new RnbaseHardwareKeyScopeManager();
    root = scope();
    before = addButton(root);
    trigger = addButton(root);
    after = addButton(root);
    other = addButton(root);
    popup = scope();
    root.addView(popup, 200, 120);
    inside = addButton(popup);
    laterInside = addButton(popup);
    activity.setContentView(root);
    root.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    root.layout(0, 0, 360, 640);
    before.layout(0, 0, 200, 48);
    trigger.layout(0, 48, 200, 96);
    after.layout(0, 96, 200, 144);
    other.layout(0, 144, 200, 192);
    popup.layout(0, 192, 200, 312);
    inside.layout(0, 0, 200, 48);
    laterInside.layout(0, 48, 200, 96);
    controller.windowFocusChanged(true);
    focus(inside);
  }

  @After
  public void teardown() {
    if (controller != null) controller.close();
  }

  @Test
  public void menuForwardTabMovesPastTriggerBeforeRemoval() {
    armMenu();
    dispatchEscape();
    manager.setMenuTabAnchor(popup, null);
    manager.setMenuBindings(popup, null);
    assertRetainedTab();
  }

  @Test
  public void popoverForwardTabMovesPastTriggerBeforeRemoval() {
    manager.setPopoverTabBindings(root, JavaOnlyArray.of(JavaOnlyMap.of(
        "id", 11, "popupTag", popup.getId(), "triggerTag", trigger.getId())));
    dispatchEscape();
    manager.setPopoverTabBindings(root, null);
    assertRetainedTab();
  }

  @Test
  public void ordinaryOpenMenuTabKeepsItsOwnRouteAfterAVeto() {
    armMenu();
    dispatchEscape();
    assertTrue(root.dispatchKeyEvent(key(200, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_TAB, 0)));
    assertSame(inside, root.findFocus());
    assertEquals(2, events.size());
    assertEquals(after.getId(), events.get(1).internal_getEventData$ReactAndroid().getInt("menuTabTarget"));
    assertTrue(root.dispatchKeyEvent(key(200, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_TAB, 0)));
  }

  @Test
  public void retainedBindingDoesNotTakeModifiedTabOrOutsideFocus() {
    dispatchEscape();
    publishExit();
    assertFalse(root.dispatchKeyEvent(key(300, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_TAB,
        KeyEvent.META_SHIFT_ON)));
    assertFalse(root.dispatchKeyEvent(key(301, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_TAB,
        KeyEvent.META_CTRL_ON)));
    assertSame(inside, root.findFocus());
    focus(other);
    assertFalse(root.dispatchKeyEvent(key(302, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_TAB, 0)));
    assertSame(other, root.findFocus());
    assertEquals(1, events.size());
  }

  private void assertRetainedTab() {
    publishExit();
    assertSame(inside, root.findFocus());
    assertSame(laterInside, FocusFinder.getInstance().findNextFocus(root, inside, View.FOCUS_FORWARD));
    assertTrue(root.dispatchKeyEvent(key(110, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_TAB, 0)));
    assertSame(after, root.findFocus());
    root.dispatchKeyEvent(key(110, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_TAB, 0));
    root.removeView(popup);
    assertSame(after, root.findFocus());
    assertEquals(1, events.size());
  }

  private void dispatchEscape() {
    manager.setKeyBindings(popup, JavaOnlyArray.of("Escape"));
    assertTrue(root.dispatchKeyEvent(key(100, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ESCAPE, 0)));
    assertTrue(events.isEmpty());
    assertTrue(root.dispatchKeyEvent(key(100, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_ESCAPE, 0)));
    assertEquals(1, events.size());
    assertEquals("Escape", events.get(0).internal_getEventData$ReactAndroid().getString("key"));
    assertEquals(inside.getId(), events.get(0).internal_getEventData$ReactAndroid().getInt("focusedTag"));
    assertSame(inside, root.findFocus());
  }

  private void publishExit() {
    manager.updateProperties(popup, new ReactStylesDiffMap(JavaOnlyMap.of(
        "keyBindings", JavaOnlyArray.of(), "retainedExitTabAnchor", trigger.getId())));
  }

  private void armMenu() {
    manager.setMenuBindings(popup, JavaOnlyArray.of(JavaOnlyMap.of(
        "tag", inside.getId(), "keys", JavaOnlyArray.of("Tab"))));
    manager.setMenuTabAnchor(popup, JavaOnlyMap.of("tag", trigger.getId(), "backwardOnly", false));
  }

  private ReactViewGroup scope() {
    ReactViewGroup host = manager.createViewInstance(context);
    host.setId(View.generateViewId());
    host.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
    host.setFocusable(false);
    return host;
  }

  private ReactViewGroup addButton(ViewGroup parent) {
    ReactViewGroup host = new ReactViewGroup(context);
    host.setId(View.generateViewId());
    host.setFocusable(true);
    parent.addView(host, 200, 48);
    return host;
  }

  private void focus(View view) {
    assertTrue(view.requestFocusFromTouch());
    assertTrue(view.hasWindowFocus());
    assertSame(view, root.findFocus());
  }

  private static KeyEvent key(long time, int action, int keyCode, int modifiers) {
    return new KeyEvent(time, time, action, keyCode, 0, modifiers);
  }
}
