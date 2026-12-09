package com.rnbaseui.keyboard;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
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
import org.robolectric.annotation.LooperMode;

/** The popup focus command on a popup View that stays out of Tab traversal. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE)
@LooperMode(LooperMode.Mode.PAUSED)
public class PopupMouseFocusTest {
  private ActivityController<Activity> controller;
  private LinearLayout root;
  private RnbaseHardwareKeyScope scope;
  private ReactViewGroup trigger;
  private ReactViewGroup popup;

  @Before
  public void mount() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
    BridgeReactContext bridge = new BridgeReactContext(activity) {
      @Override public <T extends NativeModule> T getNativeModule(Class<T> module) {
        return null;
      }
    };
    ThemedReactContext context = new ThemedReactContext(bridge, activity, "Drawer", 1);
    root = new LinearLayout(activity);
    root.setOrientation(LinearLayout.VERTICAL);
    trigger = new ReactViewGroup(context);
    trigger.setId(10);
    trigger.setFocusable(true);
    trigger.setFocusableInTouchMode(true);
    scope = new RnbaseHardwareKeyScope(context);
    scope.setPopupViewFocus(true);
    popup = new ReactViewGroup(context);
    popup.setId(50);
    scope.addView(popup);
    root.addView(trigger, 300, 60);
    root.addView(scope, 300, 120);
    activity.setContentView(root);
    root.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    root.layout(0, 0, 360, 640);
    popup.layout(0, 0, 300, 120);
    controller.windowFocusChanged(true);
    assertTrue(trigger.requestFocus());
  }

  @After
  public void unmount() {
    if (controller != null) controller.close();
  }

  private void command(Object... args) {
    new RnbaseHardwareKeyScopeManager().receiveCommand(scope, "focusPopupView", JavaOnlyArray.of(args));
  }

  @Test
  public void focusesTheRequestedPopupAndRestoresItsFocusabilityOnBlur() {
    command(popup.getId(), false, true);
    assertSame(popup, root.findFocus());

    assertTrue(trigger.requestFocus());
    assertSame(trigger, root.findFocus());
    assertFalse(popup.isFocusable());
    assertFalse(popup.isFocusableInTouchMode());
  }

  /** A popup that stayed mounted while closed is shown later in the batch that requests focus. */
  @Test
  public void focusesAMountedViewThatIsShownAfterTheRequest() {
    popup.setFocusable(true);
    popup.setVisibility(View.GONE);
    command(popup.getId());
    assertSame(trigger, root.findFocus());

    popup.setVisibility(View.VISIBLE);
    popup.getViewTreeObserver().dispatchOnPreDraw();
    assertSame(popup, root.findFocus());
  }

  /** On a busy device a frame can run between the focus command and the insert that follows it. */
  @Test
  public void focusesAViewInsertedAfterTheNextFrame() {
    command(60);
    scope.getViewTreeObserver().dispatchOnPreDraw();

    ReactViewGroup late = new ReactViewGroup((ThemedReactContext) popup.getContext());
    late.setId(60);
    late.setFocusable(true);
    late.setFocusableInTouchMode(true);
    popup.addView(late);
    late.layout(0, 0, 300, 60);
    scope.getViewTreeObserver().dispatchOnPreDraw();
    assertSame(late, root.findFocus());
  }

  /** A Popover action can open a Dialog: the Popover leaves before the Dialog's View arrives. */
  @Test
  public void focusesTheRequestedViewAfterTheFocusedViewIsRemoved() {
    ReactViewGroup closing = new ReactViewGroup((ThemedReactContext) popup.getContext());
    closing.setId(70);
    closing.setFocusable(true);
    closing.setFocusableInTouchMode(true);
    popup.addView(closing);
    closing.layout(0, 0, 300, 60);
    assertTrue(closing.requestFocus());
    command(60);

    popup.removeView(closing);
    // Android gives the removed View's focus to the first focusable View.
    assertSame(trigger, root.findFocus());
    ReactViewGroup late = new ReactViewGroup((ThemedReactContext) popup.getContext());
    late.setId(60);
    late.setFocusable(true);
    late.setFocusableInTouchMode(true);
    popup.addView(late);
    late.layout(0, 0, 300, 60);
    scope.getViewTreeObserver().dispatchOnPreDraw();
    assertSame(late, root.findFocus());
  }

  @Test
  public void stopsWaitingForAViewThatNeverArrives() {
    command(60);
    for (int i = 0; i < 10; i++) scope.getViewTreeObserver().dispatchOnPreDraw();

    ReactViewGroup late = new ReactViewGroup((ThemedReactContext) popup.getContext());
    late.setId(60);
    late.setFocusable(true);
    popup.addView(late);
    scope.getViewTreeObserver().dispatchOnPreDraw();
    assertSame(trigger, root.findFocus());
  }

  @Test
  public void leavesTheTriggerFocusedForARequestWithoutTheOption() {
    command(popup.getId());
    assertSame(trigger, root.findFocus());
    assertFalse(popup.isFocusable());
  }
}
