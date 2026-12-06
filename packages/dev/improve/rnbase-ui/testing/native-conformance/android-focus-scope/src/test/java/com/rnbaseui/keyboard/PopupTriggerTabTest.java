package com.rnbaseui.keyboard;

import static com.rnbaseui.keyboard.AndroidMenuTabBridgeTest.EventBridge.events;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.KeyEvent;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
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
public class PopupTriggerTabTest {
  private ActivityController<Activity> controller;
  private ThemedReactContext context;
  private RnbaseHardwareKeyScopeManager manager;
  private ReactViewManager viewManager;
  private RnbaseHardwareKeyScope scope;
  private ReactViewGroup trigger;
  private ReactViewGroup popup;
  private ReactViewGroup inside;

  @Before
  public void mount() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    events.clear();
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    context = new ThemedReactContext(new BridgeReactContext(activity), activity, "PopupTabTest", 1);
    manager = new RnbaseHardwareKeyScopeManager();
    viewManager = new ReactViewManager();
    scope = (RnbaseHardwareKeyScope) manager.createViewInstance(context);
    scope.setId(View.generateViewId());
    scope.setFocusable(false);
    trigger = hostAt(scope, 60, true);
    popup = hostAt(scope, 180, false);
    inside = hostAt(popup, 0, true);
    LinearLayout root = new LinearLayout(activity);
    root.addView(scope, 300, 500);
    activity.setContentView(root);
    root.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    root.layout(0, 0, 360, 640);
    layoutHosts();
    controller.windowFocusChanged(true);
  }

  @After
  public void unmount() {
    controller.close();
  }

  @Test
  public void advertisesLegacyBoundaryAndControlledBindings() {
    var props = manager.getNativeProps();
    assertEquals("Array", props.get("popoverTabBindings"));
    assertEquals("Array", props.get("popupTabBindings"));
    assertEquals("Array", props.get("controlledPopupTabBindings"));
    assertEquals("boolean", props.get("skipKeyboardTab"));
  }

  @Test public void menuBackwardWithTabIndexZero() throws ReflectiveOperationException {
    verifyExit(true, true, true);
  }

  @Test public void menuBackwardWithTabIndexMinusOne() throws ReflectiveOperationException {
    verifyExit(true, true, false);
  }

  @Test public void popoverBackwardWithTabIndexZero() throws ReflectiveOperationException {
    verifyExit(false, true, true);
  }

  @Test public void popoverBackwardWithTabIndexMinusOne() throws ReflectiveOperationException {
    verifyExit(false, true, false);
  }

  @Test public void popoverForwardWithTabIndexZero() throws ReflectiveOperationException {
    verifyExit(false, false, true);
  }

  @Test public void popoverForwardWithTabIndexMinusOne() throws ReflectiveOperationException {
    verifyExit(false, false, false);
  }

  private void verifyExit(boolean menu, boolean backward, boolean tabStop)
      throws ReflectiveOperationException {
    // RN applies accessible independently from its focusable press prop.
    viewManager.setFocusable(trigger, tabStop);
    setBindings(binding(11, popup, trigger, menu));
    View origin = backward ? trigger : inside;
    focus(inside);
    if (backward) focus(trigger);
    assertFalse(scope.dispatchKeyEvent(KeyEvent.changeFlags(
        tab(90, KeyEvent.ACTION_DOWN, backward, 0), KeyEvent.FLAG_CANCELED)));
    assertTrue(events.isEmpty());
    assertTrue(scope.dispatchKeyEvent(tab(100, KeyEvent.ACTION_DOWN, backward, 0)));
    assertPayload(origin, 11, backward);
    assertSame(origin, scope.findFocus());
    assertTrue(scope.dispatchKeyEvent(tab(100, KeyEvent.ACTION_DOWN, backward, 1)));
    // Withhold the close and return command as when the public callback vetoes.
    assertTrue(scope.dispatchKeyEvent(tab(100, KeyEvent.ACTION_UP, backward, 0)));
    assertSame(origin, scope.findFocus());
    assertTrue(popup.isShown());

    events.clear();
    assertTrue(scope.dispatchKeyEvent(tab(110, KeyEvent.ACTION_DOWN, backward, 0)));
    assertPayload(origin, 11, backward);
    setBindings();
    if (!backward) {
      WritableMap payload = events.get(0).internal_getEventData$ReactAndroid();
      manager.receiveCommand(scope, "focusMenuTabTarget",
          JavaOnlyArray.of(payload.getInt("focusedTag"), trigger.getId()));
    }
    scope.removeView(popup);
    assertSame(trigger, scope.findFocus());
    assertTrue(scope.dispatchKeyEvent(tab(110, KeyEvent.ACTION_UP, backward, 0)));
    assertEquals(1, events.size());
  }

  @Test
  public void preservesInsideMovementAndOutsideNeighbors() throws ReflectiveOperationException {
    ReactViewGroup last = hostAt(popup, 66, true);
    layoutHosts();
    setBindings(binding(11, popup, trigger, false));
    focus(inside);
    assertTrue(scope.dispatchKeyEvent(tab(200, KeyEvent.ACTION_DOWN, false, 0)));
    assertSame(last, scope.findFocus());
    assertTrue(scope.dispatchKeyEvent(tab(200, KeyEvent.ACTION_UP, false, 0)));
    assertTrue(events.isEmpty());
    assertTrue(scope.dispatchKeyEvent(tab(210, KeyEvent.ACTION_DOWN, false, 0)));
    assertPayload(last, 11, false);
    assertTrue(scope.dispatchKeyEvent(tab(210, KeyEvent.ACTION_UP, false, 0)));
    events.clear();

    ReactViewGroup before = hostAt(scope, 0, true);
    ReactViewGroup after = hostAt(scope, 340, true);
    layoutHosts();
    focus(last);
    assertTrue(scope.dispatchKeyEvent(tab(220, KeyEvent.ACTION_DOWN, false, 0)));
    assertSame(after, scope.findFocus());
    assertTrue(scope.dispatchKeyEvent(tab(220, KeyEvent.ACTION_UP, false, 0)));
    focus(trigger);
    assertFalse(scope.dispatchKeyEvent(tab(230, KeyEvent.ACTION_DOWN, true, 0)));
    assertSame(before, trigger.focusSearch(View.FOCUS_BACKWARD));
    setBindings(binding(11, popup, trigger, true));
    assertFalse(scope.dispatchKeyEvent(tab(240, KeyEvent.ACTION_DOWN, true, 0)));
    assertSame(before, trigger.focusSearch(View.FOCUS_BACKWARD));
    assertTrue(events.isEmpty());
  }

  @Test
  public void givesTheNestedTriggersOwnBindingPriority() throws ReflectiveOperationException {
    ReactViewGroup childPopup = hostAt(scope, 360, false);
    ReactViewGroup childInside = hostAt(childPopup, 0, false);
    layoutHosts();
    focus(inside);
    setBindings(binding(12, childPopup, inside, true), binding(11, popup, trigger, false));
    if (manager.getNativeProps().containsKey("controlledPopupTabBindings")) {
      manager.updateProperties(scope, new ReactStylesDiffMap(JavaOnlyMap.of(
          "controlledPopupTabBindings", JavaOnlyArray.of(binding(11, popup, trigger, false)))));
    }
    assertFalse(scope.dispatchKeyEvent(tab(300, KeyEvent.ACTION_DOWN, false, 0)));
    assertTrue(events.isEmpty());
    viewManager.setAccessible(childInside, true);
    viewManager.setFocusable(childInside, true);
    trigger.setFocusable(false);
    assertTrue(scope.dispatchKeyEvent(tab(310, KeyEvent.ACTION_DOWN, true, 0)));
    assertPayload(inside, 12, true);
  }

  @Test
  public void controlledRegistrationUsesTheSameBoundaryWhenNoOutsideTargetExists()
      throws ReflectiveOperationException {
    JavaOnlyMap registration = binding(11, popup, trigger, false);
    setBindings(registration);
    manager.updateProperties(scope, new ReactStylesDiffMap(JavaOnlyMap.of(
        "controlledPopupTabBindings", JavaOnlyArray.of(registration))));
    for (boolean backward : new boolean[] {false, true}) {
      events.clear();
      View origin = backward ? trigger : inside;
      focus(origin);
      assertTrue(scope.dispatchKeyEvent(tab(400, KeyEvent.ACTION_DOWN, backward, 0)));
      assertPayload(origin, 11, backward);
      assertTrue(scope.dispatchKeyEvent(tab(400, KeyEvent.ACTION_DOWN, backward, 1)));
      assertTrue(scope.dispatchKeyEvent(tab(400, KeyEvent.ACTION_UP, backward, 0)));
      assertEquals(1, events.size());
    }
  }

  @Test
  public void legacyEndpointRegistrationStillEmitsTheLegacyEvent() {
    viewManager.setAccessible(popup, true);
    viewManager.setFocusable(popup, true);
    inside.setFocusable(false);
    manager.setPopoverTabBindings(scope, JavaOnlyArray.of(binding(11, popup, trigger, false)));
    for (boolean backward : new boolean[] {false, true}) {
      events.clear();
      View origin = backward ? trigger : popup;
      focus(origin);
      assertTrue(scope.dispatchKeyEvent(tab(410, KeyEvent.ACTION_DOWN, backward, 0)));
      assertEquals(1, events.size());
      WritableMap event = events.get(0).internal_getEventData$ReactAndroid();
      assertEquals(11, event.getInt("popoverTabBinding"));
      assertFalse(event.hasKey("popupTabBinding"));
      assertFalse(event.hasKey("menuTabTarget"));
      assertTrue(scope.dispatchKeyEvent(tab(410, KeyEvent.ACTION_UP, backward, 0)));
    }
  }

  private void commitTabExit(View anchor, boolean backward) {
    manager.receiveCommand(scope, "focusControlledPopupTabTarget",
        JavaOnlyArray.of(inside.getId(), anchor.getId(), popup.getId(), backward));
  }

  private ReactViewGroup prependOutside() {
    ReactViewGroup before = hostAt(scope, 0, true);
    scope.removeView(before);
    scope.addView(before, 0);
    return before;
  }

  @Test
  public void resolvesBothDirectionsAfterTheControlledTriggerIsDisabled() {
    ReactViewGroup before = prependOutside();
    ReactViewGroup after = hostAt(scope, 340, true);
    layoutHosts();
    focus(inside);
    trigger.setEnabled(false);
    commitTabExit(trigger, false);
    assertSame("Tab from a disabled anchor", after, scope.findFocus());
    focus(inside);
    commitTabExit(trigger, true);
    assertSame("Shift+Tab from a disabled anchor", before, scope.findFocus());
    commitTabExit(trigger, false);
    assertSame("A new focus owner takes precedence", before, scope.findFocus());
  }

  @Test
  public void menuResolvesForwardAfterTheControlledTriggerIsDisabled() {
    ReactViewGroup before = prependOutside();
    ReactViewGroup after = hostAt(scope, 340, true);
    scope.removeView(popup);
    scope.addView(popup);
    layoutHosts();
    manager.setInputTag(scope, trigger.getId());
    manager.setMenuTrigger(scope, true);
    focus(inside);
    trigger.setEnabled(false);
    manager.receiveCommand(scope, "focusMenuTabTarget", JavaOnlyArray.of(inside.getId(), before.getId()));
    assertSame("Re-resolve against the committed trigger", after, scope.findFocus());
  }

  @Test
  public void disabledAnchorWithNoOutsideStopLeavesFocusAlone() {
    focus(inside);
    trigger.setEnabled(false);
    commitTabExit(trigger, true);
    assertSame(inside, scope.findFocus());
    commitTabExit(trigger, false);
    assertSame(inside, scope.findFocus());
  }

  @Test
  public void detachedAnchorSuppliesNoDestinationInEitherDirection() {
    hostAt(scope, 340, true);
    layoutHosts();
    focus(inside);
    scope.removeView(trigger);
    commitTabExit(trigger, true);
    assertSame(inside, scope.findFocus());
    commitTabExit(trigger, false);
    assertSame(inside, scope.findFocus());
  }

  @Test public void disabledUncheckedRadioForward() { verifyDisabledRadio(false, false); }
  @Test public void disabledUncheckedRadioBackward() { verifyDisabledRadio(false, true); }
  @Test public void disabledCheckedRadioForward() { verifyDisabledRadio(true, false); }
  @Test public void disabledCheckedRadioBackward() { verifyDisabledRadio(true, true); }

  private void verifyDisabledRadio(boolean checked, boolean reverse) {
    scope.removeView(trigger);
    ReactViewGroup other = hostAt(scope, reverse ? 40 : 340, true);
    layoutHosts();
    RadioGroup group = new RadioGroup(context);
    RadioButton anchor = new RadioButton(context);
    RadioButton peer = new RadioButton(context);
    anchor.setId(View.generateViewId());
    peer.setId(View.generateViewId());
    anchor.setEnabled(false);
    group.setFocusable(false);
    scope.addView(group, reverse ? scope.getChildCount() : 0, new ReactViewGroup.LayoutParams(180, 120));
    group.addView(reverse ? peer : anchor);
    group.addView(reverse ? anchor : peer);
    if (checked) group.check(anchor.getId());
    group.measure(View.MeasureSpec.makeMeasureSpec(180, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(120, View.MeasureSpec.EXACTLY));
    int top = reverse ? 380 : 0;
    group.layout(0, top, 180, top + 120);
    assertEquals(checked, anchor.isChecked());
    assertFalse(peer.isChecked());
    focus(inside);
    commitTabExit(anchor, reverse);
    assertSame("Eligible radio peer", peer, scope.findFocus());
    focus(inside);
    commitTabExit(anchor, !reverse);
    assertSame("Wrap to the unrelated control", other, scope.findFocus());
  }

  private void setBindings(JavaOnlyMap... entries) throws ReflectiveOperationException {
    // Compile this same fixture against the archived manager to measure its legacy route.
    if (manager.getNativeProps().containsKey("popupTabBindings")) {
      manager.getClass().getMethod("setPopupTabBindings", ReactViewGroup.class, ReadableArray.class)
          .invoke(manager, scope, JavaOnlyArray.of((Object[]) entries));
    } else if (entries.length == 1 && !entries[0].getBoolean("backwardOnly")) {
      manager.setPopoverTabBindings(scope, JavaOnlyArray.of(entries[0]));
    }
  }

  private static JavaOnlyMap binding(int id, View popup, View trigger, boolean backwardOnly) {
    return JavaOnlyMap.of("id", id, "popupTag", popup.getId(), "triggerTag", trigger.getId(),
        "backwardOnly", backwardOnly);
  }

  private ReactViewGroup hostAt(ReactViewGroup parent, int top, boolean tabbable) {
    ReactViewGroup host = viewManager.createViewInstance(context);
    host.setId(View.generateViewId());
    host.setTag(top);
    viewManager.setAccessible(host, tabbable);
    viewManager.setFocusable(host, tabbable);
    parent.addView(host, 180, 120);
    return host;
  }

  private void layoutHosts() {
    for (int i = 0; i < scope.getChildCount(); i++) {
      ReactViewGroup host = (ReactViewGroup) scope.getChildAt(i);
      int top = (int) host.getTag();
      host.layout(0, top, 180, top + 120);
      for (int j = 0; j < host.getChildCount(); j++) {
        View child = host.getChildAt(j);
        int childTop = (int) child.getTag();
        child.layout(0, childTop, 160, childTop + 48);
      }
    }
  }

  private void focus(View view) {
    assertTrue(view.requestFocusFromTouch());
    assertTrue(view.hasWindowFocus());
    assertSame(view, scope.findFocus());
  }

  private static KeyEvent tab(long time, int action, boolean backward, int repeat) {
    return new KeyEvent(time, time, action, KeyEvent.KEYCODE_TAB, repeat,
        backward ? KeyEvent.META_SHIFT_ON : 0);
  }

  private static void assertPayload(View source, int binding, boolean backward) {
    assertEquals(1, events.size());
    assertEquals("topHardwareKey", events.get(0).getEventName());
    WritableMap event = events.get(0).internal_getEventData$ReactAndroid();
    assertEquals("Tab", event.getString("key"));
    assertEquals(source.getId(), event.getInt("focusedTag"));
    assertEquals(binding, event.getInt("popupTabBinding"));
    assertEquals(backward, event.getBoolean("shiftKey"));
  }
}
