package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Choreographer;
import android.view.FocusFinder;
import android.view.KeyEvent;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewGroup;
import java.time.Duration;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.LooperMode;
import org.robolectric.shadows.ShadowChoreographer;
import org.robolectric.shadows.ShadowLooper;
import org.robolectric.util.ReflectionHelpers;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE)
@LooperMode(LooperMode.Mode.PAUSED)
public class SameFrameFocusTest {
  private final ShadowLooper main = shadowOf(Looper.getMainLooper());
  private ActivityController<Activity> controller;
  private LinearLayout root;
  private RnbaseHardwareKeyScope scope;
  private ReactViewGroup one;
  private ReactViewGroup two;
  private ReactViewGroup three;
  private Button outside;

  @Before
  public void mountControls() {
    // Use the installed React Android implementation with its Java feature flags.
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    ShadowChoreographer.setFrameDelay(Duration.ofMillis(100));
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    root = new LinearLayout(activity);
    root.setOrientation(LinearLayout.VERTICAL);
    root.addView(button(activity, "Reference"));
    ThemedReactContext context = new ThemedReactContext(
        new BridgeReactContext(activity), activity, "Focus fixture", 1);
    scope = new RnbaseHardwareKeyScope(context);
    root.addView(scope, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 300));
    one = pressable(context, "One");
    two = pressable(context, "Two");
    three = pressable(context, "Three");
    scope.addView(one);
    scope.addView(two);
    scope.addView(three);
    outside = button(activity, "Outside");
    root.addView(outside);
    activity.setContentView(root);
    root.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    root.layout(0, 0, 360, 640);
    one.layout(0, 0, 300, 80);
    two.layout(0, 80, 300, 160);
    three.layout(0, 160, 300, 240);
    controller.windowFocusChanged(true);
    main.idleFor(Duration.ofMillis(500));
    assertTrue(scope.isAttachedToWindow());
    assertTrue(three.requestFocus());
    assertTrue(three.hasWindowFocus());
    assertSame(three, root.findFocus());
    main.idleFor(Duration.ofMillis(500));
    ShadowChoreographer.setPaused(true);
  }

  @After
  public void unmountControls() {
    if (controller != null) controller.close();
  }

  @Test
  public void wrapsBothWaysBeforeTheNextFrame() {
    scope.dialogKeyboard.setMode("trap");
    assertEquals(Duration.ZERO, main.getNextScheduledTaskTime());
    long frameTime = SystemClock.uptimeMillis();
    assertTab(10, 0, one);
    assertTab(20, KeyEvent.META_SHIFT_ON, three);
    assertTab(30, KeyEvent.META_SHIFT_ON, two);
    assertTab(40, 0, three);
    assertEquals(frameTime, SystemClock.uptimeMillis());
  }

  @Test
  public void nonModalScopeDoesNotConsumeTabTraversal() {
    scope.dialogKeyboard.setMode(null);
    assertSame(outside, FocusFinder.getInstance().findNextFocus(root, three, View.FOCUS_FORWARD));
    assertFalse(scope.dispatchKeyEvent(tab(10, KeyEvent.ACTION_DOWN, 0)));
    assertFalse(scope.dispatchKeyEvent(tab(10, KeyEvent.ACTION_UP, 0)));
    assertSame(three, root.findFocus());
    assertFalse(hasPendingAnimation());
    assertEquals(Duration.ZERO, main.getNextScheduledTaskTime());
  }

  @Test
  public void modalScopeWrapsBeforeEscapingToOutsideControls() {
    scope.dialogKeyboard.setMode("modal");
    assertEquals(Duration.ZERO, main.getNextScheduledTaskTime());
    long frameTime = SystemClock.uptimeMillis();
    assertSame(outside, FocusFinder.getInstance().findNextFocus(root, three, View.FOCUS_FORWARD));
    assertTab(10, 0, one);
    assertTab(20, KeyEvent.META_SHIFT_ON, three);
    assertFalse(outside.isFocused());
    assertEquals(frameTime, SystemClock.uptimeMillis());
  }

  @Test
  public void detectsAndCancelsARealPendingFocusFrame() {
    scope.dialogKeyboard.setMode("trap");
    assertEquals(Duration.ZERO, main.getNextScheduledTaskTime());
    scope.dialogKeyboard.focusInitial(one.getId(), true);
    assertSame(one, root.findFocus());
    main.idleFor(Duration.ofMillis(500));
    assertFalse(hasPendingAnimation());
    scope.dialogKeyboard.focusInitial(View.generateViewId(), false);
    assertTrue(hasPendingAnimation());
    assertSame(one, root.findFocus());
    scope.dialogKeyboard.setMode(null);
    assertFalse(hasPendingAnimation());
    main.idleFor(Duration.ofMillis(500));
    assertEquals(Duration.ZERO, main.getNextScheduledTaskTime());
    assertSame(one, root.findFocus());
  }

  private void assertTab(long down, int modifiers, View expected) {
    assertTrue(scope.dispatchKeyEvent(tab(down, KeyEvent.ACTION_DOWN, modifiers)));
    assertSame(expected, root.findFocus());
    assertTrue(expected.isFocused());
    assertFalse(hasPendingAnimation());
    assertTrue(scope.dispatchKeyEvent(tab(down, KeyEvent.ACTION_UP, modifiers)));
    assertSame(expected, root.findFocus());
    assertFalse(hasPendingAnimation());
  }

  private static boolean hasPendingAnimation() {
    // View.postOnAnimation uses this queue. Focus changes can legitimately
    // schedule framework drawing work in separate Choreographer queues.
    Object[] queues = ReflectionHelpers.getField(Choreographer.getInstance(), "mCallbackQueues");
    int animation = ReflectionHelpers.getStaticField(Choreographer.class, "CALLBACK_ANIMATION");
    return ReflectionHelpers.callInstanceMethod(queues[animation], "hasDueCallbacksLocked",
        ReflectionHelpers.ClassParameter.from(long.class, Long.MAX_VALUE));
  }

  private static Button button(Activity activity, String label) {
    Button button = new Button(activity);
    button.setId(View.generateViewId());
    button.setText(label);
    return button;
  }

  private static ReactViewGroup pressable(ThemedReactContext context, String label) {
    ReactViewGroup host = new ReactViewGroup(context);
    host.setId(View.generateViewId());
    host.setContentDescription(label);
    host.setFocusable(true);
    host.setClickable(true);
    return host;
  }

  private static KeyEvent tab(long down, int action, int modifiers) {
    return new KeyEvent(down, down, action, KeyEvent.KEYCODE_TAB, 0, modifiers);
  }
}
