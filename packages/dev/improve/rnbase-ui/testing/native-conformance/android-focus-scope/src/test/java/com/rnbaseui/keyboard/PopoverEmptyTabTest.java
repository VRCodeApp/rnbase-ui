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
import android.widget.EditText;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewGroup;
import java.util.concurrent.atomic.AtomicInteger;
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
public class PopoverEmptyTabTest {
  private ActivityController<Activity> controller;
  private ThemedReactContext context;
  private RnbaseHardwareKeyScopeManager manager;
  private RnbaseHardwareKeyScope scope;
  private ReactViewGroup popup;
  private ReactViewGroup trigger;

  @Before
  public void mount() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    events.clear();
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    context = new ThemedReactContext(new BridgeReactContext(activity), activity, "PopoverTest", 1);
    manager = new RnbaseHardwareKeyScopeManager();
    assertTrue(manager.getNativeProps().containsKey("popoverTabBindings"));
    scope = (RnbaseHardwareKeyScope) manager.createViewInstance(context);
    scope.setId(View.generateViewId());
    scope.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
    scope.setFocusable(false);
    popup = addFocusableHost();
    trigger = addFocusableHost();
    LinearLayout root = new LinearLayout(activity);
    root.addView(scope, 300, 300);
    activity.setContentView(root);
    root.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    root.layout(0, 0, 360, 640);
    popup.layout(0, 80, 200, 140);
    trigger.layout(0, 0, 200, 60);
    controller.windowFocusChanged(true);
    manager.setPopoverTabBindings(scope, JavaOnlyArray.of(JavaOnlyMap.of(
        "id", 11, "popupTag", popup.getId(), "triggerTag", trigger.getId())));
    focus(popup);
  }

  @After
  public void unmount() {
    if (controller != null) controller.close();
  }

  @Test
  public void popupTabReturnsFocusOnceAndConsumesReleaseAfterClose() {
    AtomicInteger returns = new AtomicInteger();
    trigger.setOnFocusChangeListener((view, focused) -> {
      if (focused) returns.incrementAndGet();
    });
    assertTrue(scope.dispatchKeyEvent(tab(100, KeyEvent.ACTION_DOWN, 0, 0)));
    assertPayload(popup, false);
    assertTrue(scope.dispatchKeyEvent(tab(100, KeyEvent.ACTION_DOWN, 0, 1)));
    assertSame(popup, scope.findFocus());
    manager.setPopoverTabBindings(scope, null);
    manager.receiveCommand(scope, "focusMenuTabTarget", JavaOnlyArray.of(popup.getId(), trigger.getId()));
    scope.removeView(popup);
    assertSame(trigger, scope.findFocus());
    assertTrue(scope.dispatchKeyEvent(tab(100, KeyEvent.ACTION_UP, 0, 0)));
    assertEquals(1, events.size());
    assertEquals(1, returns.get());
  }

  @Test
  public void shiftTabKeepsTheAlreadyFocusedTriggerAndRespectsARejectedClose() {
    focus(trigger);
    assertTrue(scope.dispatchKeyEvent(tab(200, KeyEvent.ACTION_DOWN, KeyEvent.META_SHIFT_ON, 0)));
    assertPayload(trigger, true);
    // React's veto sends no command and leaves registration in place.
    assertTrue(scope.dispatchKeyEvent(tab(200, KeyEvent.ACTION_UP, KeyEvent.META_SHIFT_ON, 0)));
    assertSame(trigger, scope.findFocus());
    assertTrue(popup.isShown());
    events.clear();
    assertTrue(scope.dispatchKeyEvent(tab(210, KeyEvent.ACTION_DOWN, KeyEvent.META_SHIFT_ON, 0)));
    assertPayload(trigger, true);
    manager.setPopoverTabBindings(scope, null);
    scope.removeView(popup);
    assertTrue(scope.dispatchKeyEvent(tab(210, KeyEvent.ACTION_UP, KeyEvent.META_SHIFT_ON, 0)));
    assertSame(trigger, scope.findFocus());
  }

  @Test
  public void leavesBothDirectionsAndExplicitExternalFocusToThePlatformWhenPopulated() {
    EditText outside = new EditText(controller.get());
    outside.setId(View.generateViewId());
    scope.addView(outside, 200, 60);
    outside.layout(0, 150, 200, 210);
    assertSame(outside, FocusFinder.getInstance().findNextFocus(scope, popup, View.FOCUS_FORWARD));
    assertFalse(scope.dispatchKeyEvent(tab(300, KeyEvent.ACTION_DOWN, 0, 0)));
    focus(trigger);
    assertFalse(scope.dispatchKeyEvent(tab(310, KeyEvent.ACTION_DOWN, KeyEvent.META_SHIFT_ON, 0)));
    focus(outside);
    manager.receiveCommand(scope, "focusMenuTabTarget", JavaOnlyArray.of(popup.getId(), trigger.getId()));
    assertSame(outside, scope.findFocus());
    assertTrue(events.isEmpty());
  }

  @Test
  public void leavesWrongDirectionAndModifiedTabUnconsumed() {
    assertFalse(scope.dispatchKeyEvent(tab(400, KeyEvent.ACTION_DOWN, KeyEvent.META_SHIFT_ON, 0)));
    assertFalse(scope.dispatchKeyEvent(tab(410, KeyEvent.ACTION_DOWN, KeyEvent.META_CTRL_ON, 0)));
    focus(trigger);
    assertFalse(scope.dispatchKeyEvent(tab(420, KeyEvent.ACTION_DOWN, 0, 0)));
    assertTrue(events.isEmpty());
  }

  private ReactViewGroup addFocusableHost() {
    ReactViewGroup host = new ReactViewGroup(context);
    host.setId(View.generateViewId());
    host.setFocusable(true);
    scope.addView(host, 200, 60);
    return host;
  }

  private void focus(View view) {
    assertTrue(view.requestFocusFromTouch());
    assertTrue(view.hasWindowFocus());
    assertSame(view, scope.findFocus());
  }

  private void assertPayload(View source, boolean backward) {
    assertEquals(1, events.size());
    assertEquals("topHardwareKey", events.get(0).getEventName());
    WritableMap payload = events.get(0).internal_getEventData$ReactAndroid();
    assertEquals("Tab", payload.getString("key"));
    assertEquals(11, payload.getInt("popoverTabBinding"));
    assertEquals(source.getId(), payload.getInt("focusedTag"));
    assertEquals(backward, payload.getBoolean("shiftKey"));
  }

  private static KeyEvent tab(long time, int action, int modifiers, int repeat) {
    return new KeyEvent(time, time, action, KeyEvent.KEYCODE_TAB, repeat, modifiers);
  }
}
